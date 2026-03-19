import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI, Type } from "@google/genai";
import { createClient } from "@supabase/supabase-js";
import { API_KEYS, SERVER_CONFIG, validateRequiredKeys } from "./secrets.mjs";

const { PORT, MODEL, ALLOWED_ORIGINS } = SERVER_CONFIG;

try {
  validateRequiredKeys(["SUPABASE_URL", "SUPABASE_ANON_KEY"]);
} catch (error) {
  const message = error instanceof Error ? error.message : "Missing server keys";
  console.error(message);
  process.exit(1);
}

const ai = API_KEYS.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: API_KEYS.GEMINI_API_KEY }) : null;
const supabaseAnon = createClient(API_KEYS.SUPABASE_URL, API_KEYS.SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const supabaseAdmin = API_KEYS.SUPABASE_SERVICE_ROLE_KEY
  ? createClient(API_KEYS.SUPABASE_URL, API_KEYS.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;
const WORKSPACE_CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000;
const WORKSPACE_CLEANUP_START_DELAY_MS = 2 * 60 * 1000;
const WORKSPACE_CLEANUP_BATCH_SIZE = 200;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DOWNLOAD_STATS_PATH = path.join(__dirname, "download-stats.json");

async function readDownloadStats() {
  try {
    const raw = await fs.readFile(DOWNLOAD_STATS_PATH, "utf8");
    const parsed = JSON.parse(raw);
    const appDownloads = Number(parsed?.appDownloads);
    return {
      appDownloads: Number.isFinite(appDownloads) ? appDownloads : 0,
      lastDownloadAt: typeof parsed?.lastDownloadAt === "string" ? parsed.lastDownloadAt : null,
    };
  } catch {
    return {
      appDownloads: 0,
      lastDownloadAt: null,
    };
  }
}

async function writeDownloadStats(stats) {
  await fs.writeFile(DOWNLOAD_STATS_PATH, `${JSON.stringify(stats, null, 2)}\n`, "utf8");
}

async function incrementAppDownloads() {
  const current = await readDownloadStats();
  const next = {
    appDownloads: current.appDownloads + 1,
    lastDownloadAt: new Date().toISOString(),
  };
  await writeDownloadStats(next);
  return next;
}

function getUserClient(token) {
  return createClient(API_KEYS.SUPABASE_URL, API_KEYS.SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  });
}

function setCors(res, origin) {
  const allowOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  res.setHeader("Access-Control-Allow-Origin", allowOrigin);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
}

function sendJson(res, status, payload, origin = "") {
  setCors(res, origin);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

async function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    const maxSize = 15 * 1024 * 1024;

    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxSize) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function ensureString(input, name) {
  if (typeof input !== "string" || !input.trim()) {
    throw new Error(`Invalid ${name}`);
  }
  return input;
}

function getBearerToken(req) {
  const raw = req.headers.authorization || "";
  const token = raw.startsWith("Bearer ") ? raw.slice("Bearer ".length).trim() : "";
  return token;
}

function dedupeById(items) {
  const list = Array.isArray(items) ? items : [];
  const map = new Map();
  list.forEach((item) => {
    if (!item || typeof item !== "object") return;
    const id = typeof item.id === "string" ? item.id : "";
    if (!id) return;
    map.set(id, item);
  });
  return Array.from(map.values());
}

function extractBlockIdsFromContent(content) {
  if (typeof content !== "string" || !content) return new Set();
  const ids = new Set();
  const regex = /\sid="([^"]+)"/g;
  let match = regex.exec(content);
  while (match) {
    const id = match[1];
    if (id) ids.add(id);
    match = regex.exec(content);
  }
  return ids;
}

function sanitizeWorkspace(rawWorkspace) {
  const base = rawWorkspace && typeof rawWorkspace === "object" ? rawWorkspace : {};
  const notebooks = dedupeById(base.notebooks);
  const notebookIds = new Set(notebooks.map((nb) => nb.id));

  const candidateFolders = dedupeById(base.folders).filter(
    (folder) => typeof folder.notebookId === "string" && notebookIds.has(folder.notebookId)
  );
  const folderMap = new Map(candidateFolders.map((folder) => [folder.id, folder]));
  const validFolderIds = new Set();
  let changed = true;
  while (changed) {
    changed = false;
    candidateFolders.forEach((folder) => {
      const parentId = typeof folder.parentId === "string" ? folder.parentId : null;
      if (parentId && !folderMap.has(parentId)) return;
      if (parentId && !validFolderIds.has(parentId)) return;
      if (!validFolderIds.has(folder.id)) {
        validFolderIds.add(folder.id);
        changed = true;
      }
    });
  }
  const folders = candidateFolders.filter((folder) => validFolderIds.has(folder.id));

  const notes = dedupeById(base.notes)
    .filter((note) => typeof note.parentId === "string" && validFolderIds.has(note.parentId))
    .map((note) => {
      const content = typeof note.content === "string" ? note.content : "<div></div>";
      const referencedBlockIds = extractBlockIdsFromContent(content);
      const blocks = (Array.isArray(note.blocks) ? note.blocks : []).filter((block) => {
        if (!block || typeof block !== "object") return false;
        if (typeof block.id !== "string" || !block.id) return false;
        if (!referencedBlockIds.size) return true;
        return referencedBlockIds.has(block.id);
      });
      const normalizedType =
        note.type === "handwriting" || note.type === "mindmap" || note.type === "text"
          ? note.type
          : "text";
      return {
        ...note,
        type: normalizedType,
        content,
        blocks,
        mindMapData: normalizedType === "mindmap" ? note.mindMapData : undefined,
      };
    });

  const noteIds = new Set(notes.map((note) => note.id));
  const activeNoteId = typeof base.activeNoteId === "string" && noteIds.has(base.activeNoteId)
    ? base.activeNoteId
    : notes[0]?.id ?? null;

  const viewMode = ["notes", "graph", "timeline", "settings"].includes(base.viewMode)
    ? base.viewMode
    : "notes";

  return {
    ...base,
    notebooks,
    folders,
    notes,
    tasks: Array.isArray(base.tasks) ? base.tasks : [],
    activeNoteId,
    viewMode,
    lang: typeof base.lang === "string" ? base.lang : "en",
  };
}

async function compactAllWorkspaces() {
  if (!supabaseAdmin) return;
  let from = 0;
  let updated = 0;
  while (true) {
    const to = from + WORKSPACE_CLEANUP_BATCH_SIZE - 1;
    const { data, error } = await supabaseAdmin
      .from("workspaces")
      .select("user_id,data")
      .range(from, to);
    if (error) throw new Error(`Workspace cleanup read failed: ${error.message}`);
    const rows = Array.isArray(data) ? data : [];
    if (!rows.length) break;

    for (const row of rows) {
      const sanitized = sanitizeWorkspace(row.data);
      const nextJson = JSON.stringify(sanitized);
      const prevJson = row.data ? JSON.stringify(row.data) : "";
      if (nextJson === prevJson) continue;
      const { error: updateError } = await supabaseAdmin
        .from("workspaces")
        .update({
          data: sanitized,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", row.user_id);
      if (updateError) throw new Error(`Workspace cleanup write failed: ${updateError.message}`);
      updated += 1;
    }

    if (rows.length < WORKSPACE_CLEANUP_BATCH_SIZE) break;
    from += WORKSPACE_CLEANUP_BATCH_SIZE;
  }
  if (updated > 0) {
    console.log(`[workspace-cleanup] compacted ${updated} workspace record(s)`);
  }
}

async function requireUser(req) {
  const token = getBearerToken(req);
  if (!token) {
    const error = new Error("Unauthorized");
    error.statusCode = 401;
    throw error;
  }

  const { data, error } = await supabaseAnon.auth.getUser(token);
  if (error || !data?.user?.id) {
    const authError = new Error("Unauthorized");
    authError.statusCode = 401;
    throw authError;
  }
  return { user: data.user, accessToken: token };
}

async function refineMarkdown(text) {
  if (!ai) throw new Error("AI service is not configured. Missing GEMINI_API_KEY.");
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Improve and format the following text into professional, clean Markdown. Ensure headers, lists, and emphasis are used correctly to make it readable. Keep the original meaning but fix structural issues. Text: "${text}"`,
  });
  return response.text || text;
}

async function convertToLatex(text) {
  if (!ai) throw new Error("AI service is not configured. Missing GEMINI_API_KEY.");
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Convert the following text into professional Markdown format, ensuring all mathematical formulas are wrapped in LaTeX ($ for inline, $$ for blocks). Text: "${text}"`,
  });
  return response.text || text;
}

async function generateTimeline(content) {
  if (!ai) throw new Error("AI service is not configured. Missing GEMINI_API_KEY.");
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Extract tasks and dates from this note content and return them as a JSON array of objects with fields: title, start (YYYY-MM-DD), end (YYYY-MM-DD), and status ('todo', 'in-progress' or 'done'). Content: ${content}`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            start: { type: Type.STRING },
            end: { type: Type.STRING },
            status: { type: Type.STRING },
          },
          required: ["title", "start", "end", "status"],
        },
      },
    },
  });

  try {
    const items = JSON.parse(response.text || "[]");
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

async function ocrHandwriting(base64Image) {
  if (!ai) throw new Error("AI service is not configured. Missing GEMINI_API_KEY.");
  const match = base64Image.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    return "Could not transcribe handwriting: unsupported image format.";
  }

  const mimeType = match[1] || "image/png";
  const data = match[2] || "";
  if (!mimeType.startsWith("image/")) {
    return "Could not transcribe handwriting: unsupported image format.";
  }

  if (!data) {
    return "Could not transcribe handwriting.";
  }

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: {
      parts: [
        { inlineData: { data, mimeType } },
        {
          text: [
            "OCR transcription only.",
            "Return only the text that appears in the image.",
            "Do not explain, summarize, analyze, translate, or add comments.",
            "Do not use markdown or bullet points.",
            "Keep original line breaks when possible.",
            "If no text is visible, return an empty string.",
          ].join(" "),
        },
      ],
    },
  });
  return response.text || "Could not transcribe handwriting.";
}

async function transcribeAudio(base64Audio) {
  if (!ai) throw new Error("AI service is not configured. Missing GEMINI_API_KEY.");
  const match = base64Audio.match(/^data:([^,]+),(.+)$/);
  if (!match) {
    return "Could not transcribe audio: unsupported audio format.";
  }

  const meta = match[1] || "";
  const data = match[2] || "";
  const [mimeTypeRaw] = meta.split(";");
  const mimeType = mimeTypeRaw || "audio/mpeg";
  const isBase64 = /;base64(?:;|$)/.test(meta);
  if (!isBase64) {
    return "Could not transcribe audio: unsupported audio format.";
  }
  if (!data) {
    return "Could not transcribe audio: empty audio data.";
  }

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: {
      parts: [
        { inlineData: { data, mimeType } },
        { text: "Transcribe this audio into clear notes with paragraph breaks. Keep the original language and avoid adding content not present in the audio." },
      ],
    },
  });
  return response.text || "Could not transcribe audio.";
}

const aiRoutes = {
  "/api/ai/refine-markdown": async (body) => ({ text: await refineMarkdown(ensureString(body.text, "text")) }),
  "/api/ai/convert-to-latex": async (body) => ({ text: await convertToLatex(ensureString(body.text, "text")) }),
  "/api/ai/generate-timeline": async (body) => ({ items: await generateTimeline(ensureString(body.content, "content")) }),
  "/api/ai/ocr-handwriting": async (body) => ({ text: await ocrHandwriting(ensureString(body.base64Image, "base64Image")) }),
  "/api/ai/transcribe-audio": async (body) => ({ text: await transcribeAudio(ensureString(body.base64Audio, "base64Audio")) }),
};

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin || "";
  setCors(res, origin);
  const url = new URL(req.url || "/", `http://localhost:${PORT}`);
  const path = url.pathname;

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  try {
    if (req.method === "POST" && aiRoutes[path]) {
      const body = await readBody(req);
      const payload = await aiRoutes[path](body);
      sendJson(res, 200, payload, origin);
      return;
    }

    if (path === "/api/auth/signup" && req.method === "POST") {
      const body = await readBody(req);
      const email = ensureString(body.email, "email");
      const password = ensureString(body.password, "password");
      const { data, error } = await supabaseAnon.auth.signUp({ email, password });
      if (error) throw new Error(error.message);

      const accessToken = data.session?.access_token || "";
      sendJson(
        res,
        200,
        {
          accessToken,
          refreshToken: data.session?.refresh_token || "",
          user: data.user
            ? {
                id: data.user.id,
                email: data.user.email || undefined,
                phone: data.user.phone || undefined,
                user_metadata: data.user.user_metadata || {},
              }
            : null,
          message: data.session ? undefined : "Sign-up success. Check your email for verification, then sign in.",
        },
        origin
      );
      return;
    }

    if (path === "/api/auth/signin" && req.method === "POST") {
      const body = await readBody(req);
      const email = ensureString(body.email, "email");
      const password = ensureString(body.password, "password");
      const { data, error } = await supabaseAnon.auth.signInWithPassword({ email, password });
      if (error || !data?.session?.access_token || !data?.user?.id) {
        throw new Error(error?.message || "Invalid email or password");
      }
      sendJson(
        res,
        200,
        {
          accessToken: data.session.access_token,
          refreshToken: data.session.refresh_token || "",
          user: {
            id: data.user.id,
            email: data.user.email || undefined,
            phone: data.user.phone || undefined,
            user_metadata: data.user.user_metadata || {},
          },
        },
        origin
      );
      return;
    }

    if (path === "/api/auth/session" && req.method === "GET") {
      const { user, accessToken } = await requireUser(req);
      sendJson(
        res,
        200,
        {
          accessToken,
          refreshToken: "",
          user: {
            id: user.id,
            email: user.email || undefined,
            phone: user.phone || undefined,
            user_metadata: user.user_metadata || {},
          },
        },
        origin
      );
      return;
    }

    if (path === "/api/auth/refresh" && req.method === "POST") {
      const body = await readBody(req);
      const refreshToken = ensureString(body.refreshToken, "refreshToken");
      const { data, error } = await supabaseAnon.auth.refreshSession({ refresh_token: refreshToken });
      if (error || !data?.session?.access_token || !data?.session?.refresh_token || !data?.user?.id) {
        const refreshError = new Error(error?.message || "Invalid refresh token");
        refreshError.statusCode = 401;
        throw refreshError;
      }
      sendJson(
        res,
        200,
        {
          accessToken: data.session.access_token,
          refreshToken: data.session.refresh_token,
          user: {
            id: data.user.id,
            email: data.user.email || undefined,
            phone: data.user.phone || undefined,
            user_metadata: data.user.user_metadata || {},
          },
        },
        origin
      );
      return;
    }

    if (path === "/api/auth/resend" && req.method === "POST") {
      const body = await readBody(req);
      const email = ensureString(body.email, "email");
      const { error } = await supabaseAnon.auth.resend({
        type: "signup",
        email,
      });
      if (error) throw new Error(error.message);
      sendJson(res, 200, { ok: true, message: "Verification email sent. Please check your inbox." }, origin);
      return;
    }

    if (path === "/api/auth/signout" && req.method === "POST") {
      sendJson(res, 200, { ok: true }, origin);
      return;
    }

    if (path === "/api/downloads/app" && req.method === "GET") {
      const stats = await readDownloadStats();
      sendJson(res, 200, stats, origin);
      return;
    }

    if (path === "/api/downloads/app" && req.method === "POST") {
      const stats = await incrementAppDownloads();
      sendJson(res, 200, { ok: true, ...stats }, origin);
      return;
    }

    if (path === "/api/workspace" && req.method === "GET") {
      const { user, accessToken } = await requireUser(req);
      const db = supabaseAdmin ?? getUserClient(accessToken);
      const { data, error } = await db
        .from("workspaces")
        .select("data,updated_at")
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      sendJson(res, 200, { workspace: data?.data ?? null, updatedAt: data?.updated_at ?? null }, origin);
      return;
    }

    if (path === "/api/workspace" && req.method === "POST") {
      const { user, accessToken } = await requireUser(req);
      const body = await readBody(req);
      if (!body?.workspace || typeof body.workspace !== "object") {
        throw new Error("Invalid workspace");
      }
      const baseUpdatedAt =
        typeof body.baseUpdatedAt === "string" && body.baseUpdatedAt.trim()
          ? body.baseUpdatedAt.trim()
          : null;

      const db = supabaseAdmin ?? getUserClient(accessToken);
      const sanitizedWorkspace = sanitizeWorkspace(body.workspace);
      const { data: existingData, error: existingError } = await db
        .from("workspaces")
        .select("data,updated_at")
        .eq("user_id", user.id)
        .maybeSingle();
      if (existingError) throw new Error(existingError.message);
      const existingUpdatedAt = existingData?.updated_at ?? null;
      if (existingData && baseUpdatedAt && existingUpdatedAt && baseUpdatedAt !== existingUpdatedAt) {
        sendJson(
          res,
          409,
          {
            error: "Workspace conflict",
            workspace: existingData.data ?? null,
            updatedAt: existingUpdatedAt,
          },
          origin
        );
        return;
      }
      const incomingJson = JSON.stringify(sanitizedWorkspace);
      const existingJson = existingData?.data ? JSON.stringify(existingData.data) : "";
      if (incomingJson === existingJson) {
        sendJson(res, 200, { ok: true, skipped: true, updatedAt: existingUpdatedAt }, origin);
        return;
      }
      const now = new Date().toISOString();
      const { error } = await db.from("workspaces").upsert(
        {
          user_id: user.id,
          data: sanitizedWorkspace,
          updated_at: now,
        },
        { onConflict: "user_id" }
      );
      if (error) throw new Error(error.message);
      sendJson(res, 200, { ok: true, updatedAt: now }, origin);
      return;
    }

    sendJson(res, 404, { error: "Not found" }, origin);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown server error";
    const statusCode = error && typeof error === "object" && "statusCode" in error ? error.statusCode : 400;
    sendJson(res, statusCode, { error: message }, origin);
  }
});

server.listen(PORT, () => {
  console.log(`AI backend listening on http://localhost:${PORT}`);
  if (supabaseAdmin) {
    setTimeout(() => {
      compactAllWorkspaces().catch((error) => {
        console.error("[workspace-cleanup] initial run failed:", error);
      });
    }, WORKSPACE_CLEANUP_START_DELAY_MS);
    setInterval(() => {
      compactAllWorkspaces().catch((error) => {
        console.error("[workspace-cleanup] scheduled run failed:", error);
      });
    }, WORKSPACE_CLEANUP_INTERVAL_MS);
  }
});
