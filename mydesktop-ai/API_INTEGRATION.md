# MyDesktop V2 · recognition and API integration (staging)

No production settings changed. The demo website uses only browser data and does not call these actual endpoints. This document is the test-branch contract.

## Environment and network ports

| Environment | Frontend | API |
|---|---|---|
| Local web | Vite http://localhost:3000 | same-origin /api proxy → http://127.0.0.1:8787 |
| Staging / production Worker | configured HTTPS host:443 | same-origin /api |
| Existing Android Capacitor WebView | configured HTTPS website | same-origin /api; do not use localhost on device |
| OCR in browser | Tesseract.js Web Worker | no HTTP recognition endpoint or model key; static worker/core/language assets may require network |

Change local backend port once using PORT in .env.server; npm run dev propagates the setting to Vite. An explicit VITE_AI_API_BASE_URL overrides the proxy. The dev launcher verifies /api/health instead of assuming any listening port is MyDesktop. For separately launched dev:client set MYDESKTOP_API_PORT to the chosen backend port. If the port is occupied by a different service, stop it or select a different port.

Cloudflare: keep the current site/Worker architecture and set runtime secrets in staging, not in Vite or Git. Set SUPABASE_URL, SUPABASE_ANON_KEY, GEMINI_API_KEY, GEMINI_MODEL explicitly; SUPABASE_SERVICE_ROLE_KEY remains a server-side key for existing routes only. Set ALLOWED_ORIGIN to approved origins only for cross-origin clients; same-origin needs no added CORS configuration. Public token-scoped Agent manifest GET intentionally allows CORS.

Gemini model availability changes. Configure a model accessible in the actual test project (e.g. check Gemini API documentation and model list); do not silently fall back to a retired/preview model. The service reports unconfigured until both key and model are set. A configured flag is not proof the model is reachable.

## Recognition endpoints

All real AI requests and status/probe are authenticated using current Supabase user access token. Routes shared by Node and Cloudflare Worker:

| Method/path | Body | Output |
|---|---|---|
| GET /api/health | none | process / backend identity, no secrets or model calls |
| GET /api/ai/status | none | configured model, contract, limits, not_tested |
| POST /api/ai/probe | {"confirm":true} | small provider request, latency, actual result; consumes quota |
| POST /api/ai/ocr-handwriting | {"base64Image":"data:image/png;base64,..."} | {"text":"..."} |
| POST /api/ai/transcribe-audio | {"base64Audio":"data:audio/webm;codecs=opus;base64,..."} | {"text":"..."} |
| POST /api/ai/ocr-document | {"base64Document":"data:application/pdf;base64,...","consent":true} | {"text":"..."} |
| POST /api/ai/convert-to-latex | {"text":"..."} | {"text":"..."} |
| POST /api/ai/refine-markdown | {"text":"..."} | {"text":"..."} |
| POST /api/ai/generate-timeline | {"content":"..."} | {"items":[...]} |

Max media 8 MB, text 180,000 characters. Validate type/base64 and size before provider invocation. Errors distinguish 400 bad requests, 401 missing account auth, 413 oversized input, 415 unsupported media, 429 provider quota, 502 provider processing, 503 unavailable model/config. No raw secret or provider error payload returned.

The OCR Worker path, WASM core path and language resource path are configurable public asset URLs via VITE_OCR_WORKER_PATH, VITE_OCR_CORE_PATH, VITE_OCR_LANG_PATH. Keep versions compatible; the initial worker creation failure is retryable. Default Tesseract resource loading is retained if these values are empty. Browser OCR is not guaranteed to succeed on handwriting or mathematical notation.

## Existing UI → service mapping (not a separate recognition screen)

| Original interaction | Actual integration | Output |
|---|---|---|
| Handwriting canvas wand; editor handwriting overlay | shared recognizeImage local Tesseract, fallback to authenticated /api/ai/ocr-handwriting | existing onOCR callback |
| Photo/camera OCR button | same recognizeImage | existing photo transcription panel; confidence only for local OCR, no invented AI accuracy |
| Audio widget transcribe; recorded voice memo | /api/ai/transcribe-audio | existing editable transcript |
| Handwritten formula | shared OCR then /api/ai/convert-to-latex | existing math input field |
| Markdown preview | existing deterministic local conversion; optional AI refine action /api/ai/refine-markdown with confirmation | existing preview, no original-note mutation |
| LaTeX note preview | existing deterministic local conversion | existing downloadable preview |
| Timeline (existing module) | optional note selection, /api/ai/generate-timeline, date-validated preview, confirm | existing calendar records, no automatic task creation |
| PDF attachment in text editor | optional Extract text on a freshly attached PDF, consent, /api/ai/ocr-document | adds editable extracted text beside original attachment; existing temporary blob URLs require reattachment after reload |
| AI Workspace → Personal Knowledge Base | note associations, capture, search /api/registry/* | existing folders, notes and graph |
| AI Workspace → Magic Summary Assistant | selected synced note, consent, /api/registry/search summary mode | summary and link to original note |
| AI Workspace → Bot / Agent | /api/registry/assets and public manifest routes | versioned configuration, share/install links |
| AI Workspace → Compressed archives | /api/registry/archives | GZIP storage and retrieval |

Local OCR model fallback is invoked only by the original OCR interaction. If cloud fallback fails and local text exists, preserve the local text; AI output does not carry a calibrated confidence. PDF and summary AI extraction is review-required. AI probe remains an authenticated explicit diagnostic endpoint for administrators/testers, not a separate user-facing list. The AI workspace is now free; billing is storage-only and the server-side entitlement migration must be applied and tested in staging before production.

## V2 parity and testing

Node dev now bridges the same registry handler as Worker, including Agent assets, shares, notes associations, compressed files and keyword RAG. Apply additive Supabase migration to test DB only. Verify accounts A/B cannot access one another's data, frontend Vite build, mobile recognition with real input, health/port, provider quota handling and browser UI. For deployed APIs enforce rate limits/abuse protection (Cloudflare or application layer) and validate model quota before production.

```sh
node --test tests/registry.test.mjs tests/recognition.test.mjs
npm run build
```

Current tests use mock provider responses; no real provider call or live database migration is performed. Exercise each original UI button in the staging environment; use the authenticated probe endpoint only for explicit provider diagnostics. Secrets are never required for the stand-alone demo.

## athelenena V2: storage and platform connection status

- Local text/Markdown/CSV/JSON import is parsed on device; PDF/image/audio extraction requires consent to the configured AI service. Knowledge files become reviewable note drafts. Summary files are text-only requests, not persisted automatically. Existing attachment, timeline and handwriting paths stay available.
- Standard manifest protocol remains `mydesktop.agent/v1` for backwards compatibility. Test our own share link or public standard JSON endpoint; external platform source URLs may be registered with manually provided permitted configuration. ChatGPT, Grok, Claude, Gemini, Coze, Dify, OpenClaw native APIs/OAuth are NOT connected by this change. A link is not an authorization or proof of native installation. Implement platform-specific permitted adapters after receiving credentials, official API access and a test asset.
- Apply `supabase/v2_agent_vault.sql` then `supabase/v2_storage_billing.sql` on staging only. Free 30,000,000 bytes; existing data preserved; server counts workspace JSON, agent versions and stored GZIP object sizes. Verify concurrent writes, storage metadata, deletion, and over-quota existing accounts in live staging. Feature access does not depend on Stripe status. Configure Stripe test-mode keys and subscription price/capacity, customer portal, service role and signed webhook. No price chosen; demo illustrates 1 GB with no transaction. Never expose keys in frontend. Confirm subscription event, quota rise/fall, duplicate events and no payment URL tampering before production.
