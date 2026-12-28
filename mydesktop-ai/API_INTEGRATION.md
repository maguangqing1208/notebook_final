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


## V2 unified model and quota monitor

- `GET /api/registry/model-probe` (authenticated) declares supported account API probes.
- `POST /api/registry/model-probe` (authenticated, explicit consent) accepts provider ID, a temporary API key and consent. It performs only a fixed HTTPS GET; no completions are generated. OpenAI, Anthropic, Gemini and xAI return accessible model lists; DeepSeek returns the official API balance when available. No provider key is stored or returned. Configure production logging to exclude request bodies. The static private demo disables the endpoint, so do not enter live keys there.
- API connectivity is **not** ChatGPT/Claude/Gemini/Grok membership authentication and cannot be converted to the personal remaining allotment. Do not capture sessions/cookies or call undocumented subscription endpoints.
- Membership records are local to the signed-in user and browser. They show the observation time and reset time; old snapshots are marked stale even when the window has elapsed, rather than reset to zero. Load a validated usage-only JSON snapshot or enter values from the official member usage panel. No credentials are included.
- `public/athelenena-codex-quota.mjs` uses a locally installed, signed-in Codex CLI's official app-server read-only `account/rateLimits/read` RPC and writes a strictly limited metric-only JSON file (exclusive create). Run `node athelenena-codex-quota.mjs [new-output-file.json]` on your own computer, then import it in 模型与额度. No sign-in, account token extraction, reset, payment or network upload is performed by the script. Tested parsing and mocked responses; live account validation requires the user’s authorized local CLI.
- Official references: https://learn.chatgpt.com/docs/app-server ; https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform ; https://api-docs.deepseek.com/api/get-user-balance/ ; https://developers.openai.com/api/reference/resources/models/methods/list ; https://platform.claude.com/docs/en/api/models/list .
- Future: optional authorized desktop companion for automatic membership refresh, provider-by-provider official access, and a server-side scoped sync mechanism. Do not store provider credentials in client storage. This revision does not provide cross-provider inference from recorded API checks.

## V2 navigation and catalog

Knowledge notes, compressed archives and summary tools live under one Knowledge Library. My Desktop is the editor toolset; its original file manager is shown only when editing. Asset catalog uses existing notebook/folder IDs and existing manifest collection/tags, preserving version and share APIs; notes and assets have separate presentations but share classification. Asset references navigate bidirectionally and private reference links resolve only within the user's owned asset list. The ZIP of the filtered asset catalog contains the inventory, selected configs and reference IDs, not unrelated notes or attachments. Public version shares do not contain linked notes.
