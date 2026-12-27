import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, "..");

function loadEnvFile(filename) {
  const filePath = path.isAbsolute(filename) ? filename : path.resolve(PROJECT_ROOT, filename);
  if (!fs.existsSync(filePath)) return;

  const content = fs.readFileSync(filePath, "utf8");
  content.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) return;
    const key = trimmed.slice(0, eqIndex).trim();
    const value = trimmed.slice(eqIndex + 1).trim();
    if (!key) return;
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  });
}

// Single entry for backend secret loading.
loadEnvFile(".env.server");
loadEnvFile(".env");

export const SERVER_CONFIG = Object.freeze({
  PORT: Number(process.env.PORT || 8787),
  HOST: process.env.HOST || "127.0.0.1",
  MODEL: String(process.env.GEMINI_MODEL || "").trim(),
  ALLOWED_ORIGINS: (process.env.ALLOWED_ORIGIN || "http://localhost:3000,http://127.0.0.1:3000,http://localhost:3002,http://127.0.0.1:3002")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
});

export const API_KEYS = Object.freeze({
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || "",
  SUPABASE_URL: process.env.SUPABASE_URL || "",
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY || "",
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY || "",
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET || "",
});

export function validateRequiredKeys(requiredKeys) {
  const missing = requiredKeys.filter((key) => !API_KEYS[key]);
  if (missing.length) {
    throw new Error(`Missing required server keys: ${missing.join(", ")}`);
  }
}
