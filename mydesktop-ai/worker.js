import { GoogleGenAI, Type } from "@google/genai";
import { createClient } from "@supabase/supabase-js";
import { handleRegistry } from "./registry.mjs";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return withCors(new Response(null, { status: 204 }), request, env);
    }

    if (url.pathname.startsWith("/api/")) {
      const res = await handleApi(request, env);
      return withCors(res, request, env);
    }

    return env.ASSETS.fetch(request);
  },
};

function allowedOrigins(env) {
  return String(env.ALLOWED_ORIGIN || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}

function withCors(response, request, env) {
  const h = new Headers(response.headers);
  const origin = request.headers.get("origin") || "";
  const allow = allowedOrigins(env);
  h.set("Access-Control-Allow-Origin", allow.length ? (allow.includes(origin) ? origin : allow[0]) : "*");
  h.set("Vary", "Origin");
  if (new URL(request.url).pathname.startsWith("/api/registry/")) h.set("Cache-Control","no-store");
  if (new URL(request.url).pathname.startsWith("/api/registry/public/")) h.set("Access-Control-Allow-Origin","*");
  h.set("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  h.set("Access-Control-Allow-Headers", "Content-Type,Authorization");
  return new Response(response.body, { status: response.status, headers: h });
}

function json(status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function envValue(env, keys) {
  for (const key of keys) {
    const value = env[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function requiredEnv(env, key, aliases = []) {
  const v = envValue(env, [key, ...aliases]);
  if (!v) {
    throw new Error(
      `Missing required env: ${key}. ` +
      `Set Worker runtime variables in Cloudflare (Production). ` +
      `If deploying with Wrangler, use 'npx wrangler deploy --keep-vars'.`
    );
  }
  return v;
}

function getAnon(env) {
  return createClient(
    requiredEnv(env, "SUPABASE_URL", ["VITE_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL"]),
    requiredEnv(env, "SUPABASE_ANON_KEY", ["VITE_SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY"]),
    {
    auth: { persistSession: false, autoRefreshToken: false },
    }
  );
}

function getAdmin(env) {
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return null;
  return createClient(
    requiredEnv(env, "SUPABASE_URL", ["VITE_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL"]),
    env.SUPABASE_SERVICE_ROLE_KEY,
    {
    auth: { persistSession: false, autoRefreshToken: false },
    }
  );
}

function getUserClient(env, token) {
  return createClient(
    requiredEnv(env, "SUPABASE_URL", ["VITE_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL"]),
    requiredEnv(env, "SUPABASE_ANON_KEY", ["VITE_SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY"]),
    {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
    }
  );
}

function model(env) {
  return env.GEMINI_MODEL || "gemini-2.5-flash";
}

function ai(env) {
  if (!env.GEMINI_API_KEY) return null;
  return new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
}

function bearer(request) {
  const raw = request.headers.get("authorization") || "";
  return raw.startsWith("Bearer ") ? raw.slice(7).trim() : "";
}

async function body(request) {
  try {
    return await request.json();
  } catch {
    const e = new Error("Invalid JSON body");
    e.statusCode = 400;
    throw e;
  }
}

function mustString(v, name) {
  if (typeof v !== "string" || !v.trim()) {
    const e = new Error(`Invalid ${name}`);
    e.statusCode = 400;
    throw e;
  }
  return v;
}

function userShape(u) {
  return {
    id: u.id,
    email: u.email || undefined,
    phone: u.phone || undefined,
    user_metadata: u.user_metadata || {},
  };
}

async function requireUser(request, anon) {
  const token = bearer(request);
  if (!token) {
    const e = new Error("Unauthorized");
    e.statusCode = 401;
    throw e;
  }
  const { data, error } = await anon.auth.getUser(token);
  if (error || !data?.user?.id) {
    const e = new Error("Unauthorized");
    e.statusCode = 401;
    throw e;
  }
  return { token, user: data.user };
}

async function handleAiRoute(path, request, env) {
  const genai = ai(env);
  if (!genai) throw new Error("AI service is not configured. Missing GEMINI_API_KEY.");
  const m = model(env);
  const b = await body(request);

  if (path === "/api/ai/refine-markdown") {
    const text = mustString(b.text, "text");
    const res = await genai.models.generateContent({
      model: m,
      contents: `Improve and format the following text into professional, clean Markdown. Text: "${text}"`,
    });
    return json(200, { text: res.text || text });
  }

  if (path === "/api/ai/convert-to-latex") {
    const text = mustString(b.text, "text");
    const res = await genai.models.generateContent({
      model: m,
      contents: `Convert this text to Markdown and wrap formulas in LaTeX: "${text}"`,
    });
    return json(200, { text: res.text || text });
  }

  if (path === "/api/ai/generate-timeline") {
    const content = mustString(b.content, "content");
    const res = await genai.models.generateContent({
      model: m,
      contents: `Extract timeline tasks from content and return JSON array with title,start,end,status: ${content}`,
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
      return json(200, { items: JSON.parse(res.text || "[]") });
    } catch {
      return json(200, { items: [] });
    }
  }

  if (path === "/api/ai/ocr-handwriting") {
    const base64Image = mustString(b.base64Image, "base64Image");
    const m0 = base64Image.match(/^data:([^;]+);base64,(.+)$/);
    if (!m0) return json(200, { text: "Could not transcribe handwriting: unsupported image format." });
    const [, mimeType, data] = m0;
    const res = await genai.models.generateContent({
      model: m,
      contents: {
        parts: [
          { inlineData: { data, mimeType } },
          { text: "OCR only. Return exact text from image." },
        ],
      },
    });
    return json(200, { text: res.text || "" });
  }

  if (path === "/api/ai/transcribe-audio") {
    const base64Audio = mustString(b.base64Audio, "base64Audio");
    const m0 = base64Audio.match(/^data:([^,]+),(.+)$/);
    if (!m0) return json(200, { text: "Could not transcribe audio: unsupported audio format." });
    const meta = m0[1] || "";
    const data = m0[2] || "";
    const [mimeTypeRaw] = meta.split(";");
    const mimeType = mimeTypeRaw || "audio/mpeg";
    const res = await genai.models.generateContent({
      model: m,
      contents: {
        parts: [
          { inlineData: { data, mimeType } },
          { text: "Transcribe this audio into clear notes." },
        ],
      },
    });
    return json(200, { text: res.text || "" });
  }

  return json(404, { error: "Not found" });
}

async function handleApi(request, env) {
  const path = new URL(request.url).pathname;
  const method = request.method.toUpperCase();

  try {
    if (path.startsWith("/api/registry/")) return await handleRegistry(request, env, { json, requireUser, getAnon, getUserClient, ai, model });
    if (path === "/api/_env" && method === "GET") {
      return json(200, {
        has_SUPABASE_URL: !!envValue(env, ["SUPABASE_URL", "VITE_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL"]),
        has_SUPABASE_ANON_KEY: !!envValue(env, [
          "SUPABASE_ANON_KEY",
          "VITE_SUPABASE_ANON_KEY",
          "NEXT_PUBLIC_SUPABASE_ANON_KEY",
        ]),
        has_SUPABASE_SERVICE_ROLE_KEY: !!env.SUPABASE_SERVICE_ROLE_KEY,
        has_GEMINI_API_KEY: !!env.GEMINI_API_KEY,
      });
    }

    const anon = getAnon(env);
    const admin = getAdmin(env);

    if (path.startsWith("/api/ai/") && method === "POST") {
      return await handleAiRoute(path, request, env);
    }

    if (path === "/api/auth/signup" && method === "POST") {
      const b = await body(request);
      const email = mustString(b.email, "email");
      const password = mustString(b.password, "password");
      const { data, error } = await anon.auth.signUp({ email, password });
      if (error) throw new Error(error.message);
      return json(200, {
        accessToken: data.session?.access_token || "",
        refreshToken: data.session?.refresh_token || "",
        user: data.user ? userShape(data.user) : null,
        message: data.session ? undefined : "Sign-up success. Check your email for verification, then sign in.",
      });
    }

    if (path === "/api/auth/signin" && method === "POST") {
      const b = await body(request);
      const email = mustString(b.email, "email");
      const password = mustString(b.password, "password");
      const { data, error } = await anon.auth.signInWithPassword({ email, password });
      if (error || !data?.session?.access_token || !data?.user?.id) {
        throw new Error(error?.message || "Invalid email or password");
      }
      return json(200, {
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token || "",
        user: userShape(data.user),
      });
    }

    if (path === "/api/auth/session" && method === "GET") {
      const { user, token } = await requireUser(request, anon);
      return json(200, { accessToken: token, refreshToken: "", user: userShape(user) });
    }

    if (path === "/api/auth/refresh" && method === "POST") {
      const b = await body(request);
      const refreshToken = mustString(b.refreshToken, "refreshToken");
      const { data, error } = await anon.auth.refreshSession({ refresh_token: refreshToken });
      if (error || !data?.session?.access_token || !data?.session?.refresh_token || !data?.user?.id) {
        const e = new Error(error?.message || "Invalid refresh token");
        e.statusCode = 401;
        throw e;
      }
      return json(200, {
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        user: userShape(data.user),
      });
    }

    if (path === "/api/auth/resend" && method === "POST") {
      const b = await body(request);
      const email = mustString(b.email, "email");
      const { error } = await anon.auth.resend({ type: "signup", email });
      if (error) throw new Error(error.message);
      return json(200, { ok: true, message: "Verification email sent. Please check your inbox." });
    }

    if (path === "/api/auth/signout" && method === "POST") {
      return json(200, { ok: true });
    }

    if (path === "/api/workspace" && method === "GET") {
      const { user, token } = await requireUser(request, anon);
      const db = admin ?? getUserClient(env, token);
      const { data, error } = await db.from("workspaces").select("data").eq("user_id", user.id).maybeSingle();
      if (error) throw new Error(error.message);
      return json(200, { workspace: data?.data ?? null });
    }

    if (path === "/api/workspace" && method === "POST") {
      const { user, token } = await requireUser(request, anon);
      const b = await body(request);
      if (!b?.workspace || typeof b.workspace !== "object") throw new Error("Invalid workspace");
      const db = admin ?? getUserClient(env, token);
      const { error } = await db
        .from("workspaces")
        .upsert({ user_id: user.id, data: b.workspace, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
      if (error) throw new Error(error.message);
      return json(200, { ok: true });
    }

    if (path.startsWith("/api/")) {
      return json(405, { error: `Method ${method} not allowed or route not implemented` });
    }

    return json(404, { error: "Not found" });
  } catch (error) {
    const statusCode = error && typeof error === "object" && "statusCode" in error ? error.statusCode : 400;
    const message = error instanceof Error ? error.message : "Unknown server error";
    return json(statusCode, { error: message });
  }
}
