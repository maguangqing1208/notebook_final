import { GoogleGenAI } from "@google/genai";
import { createClient } from "@supabase/supabase-js";
import { handleBilling, quotaError } from "./billing.mjs";
import { handleRegistry } from "./registry.mjs";
import { configuredModel, recognitionStatus, limitedJson, runRecognition } from "./recognition.mjs";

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
  if (origin && (origin === new URL(request.url).origin || allow.includes(origin))) h.set("Access-Control-Allow-Origin", origin);
  h.set("Vary", "Origin");
  if (new URL(request.url).pathname.startsWith("/api/")) h.set("Cache-Control","no-store");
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
  return configuredModel(env);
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

async function handleApi(request, env) {
  const path = new URL(request.url).pathname;
  const method = request.method.toUpperCase();

  try {
    if (path === "/api/health" && method === "GET") return json(200,{service:"mydesktop",backend:"cloudflare-worker",status:"ready"});
    if (path.startsWith("/api/billing/")) return await handleBilling(request, env, {json,requireUser,getAnon,getUserClient,getAdmin});
    if (path.startsWith("/api/registry/")) return await handleRegistry(request, env, { json, requireUser, getAnon, getUserClient, ai, model });
    if (path === "/api/_env" && method === "GET") {
      await requireUser(request,getAnon(env));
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

    if (path === "/api/ai/status" && method === "GET") {
      await requireUser(request,anon);
      return json(200,recognitionStatus({key:!!env.GEMINI_API_KEY,model:model(env),backend:"cloudflare-worker"}));
    }
    if (path.startsWith("/api/ai/") && method === "POST") {
      await requireUser(request,anon);
      return json(200,await runRecognition(path,await limitedJson(request),{genai:ai(env),model:model(env)}));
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
      if (error) { if(quotaError(error)) return json(413,{error:"Storage quota exceeded",code:"storage_quota"}); throw new Error(error.message); }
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
