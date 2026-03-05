<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/drive/1A6KImftrDMGwTbjwT3K1pjntaW-IaC37

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Configure [.env.local](.env.local):
   - `VITE_AI_API_BASE_URL` (for local dev, use `http://localhost:8787`)
   - Optional: `VITE_STRIPE_CHECKOUT_URL` (frontend only calls backend checkout endpoint)
3. Create `.env.server` from `.env.server.example` and set:
   - `GEMINI_API_KEY` (server-only, never expose to frontend)
   - `SUPABASE_URL` (server-only)
   - `SUPABASE_ANON_KEY` (server-only)
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only, never expose to frontend)
   - `STRIPE_SECRET_KEY` (server-only, never expose to frontend)
   - `STRIPE_PRICE_ID`
   - `STRIPE_WEBHOOK_SECRET`
   - `STRIPE_SUCCESS_URL`
   - `STRIPE_CANCEL_URL`
   - Optional: `PORT`, `ALLOWED_ORIGIN`, `GEMINI_MODEL`
   - Backend key loading is centralized in `server/secrets.mjs`
4. Security rule:
   - Do not put any Stripe secret key in `.env.local`.
   - Do not put any Supabase key in `.env.local`.
   - `.env.local` is frontend-visible; keep only non-secret `VITE_*` config there.
   - Keep Supabase/Stripe/Gemini secrets only in `.env.server`.
5. In your Supabase project, open SQL Editor and run:
   - `supabase/schema.sql`
6. In Supabase Auth settings, ensure Email auth is enabled.
7. Run backend AI service (terminal 1):
   `npm run dev:server`
8. Run frontend (terminal 2):
   `npm run dev`

## What was added

- Supabase auth gate (sign in / sign up)
- User workspace persistence to `public.workspaces`
- RLS policies so each user can only access their own data
