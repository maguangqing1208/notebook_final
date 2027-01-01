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
| AI Workspace → AI Chat | approved note, excerpt or workspace context, /api/registry/dialog | answer with references, optional review and save |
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


## V2 connected models and remaining quota

Only fresh, successful readings are visible in the model overview and sidebar. The browser keeps old manual entries, JSON imports and historical API checks under history, never as active connections. Each bar represents the displayed **remaining** percentage. A monetary balance or model count has no derived percentage. Time-expired windows disappear until a service returns fresh data. The sample is opt-in, labeled, isolated and temporary in the static demo.

### Local monitor (desktop browser with read-only File System Access support)
- Download the standalone `athelenena-connect.mjs` from the connection panel. The Vite plugin assembles the same provider probes and Codex RPC methods used in tests. Run `node athelenena-connect.mjs` (Node 18+, Codex CLI in PATH and already signed in) in a writable private directory. Pick the generated `athelenena-live.json` once in the page. Keep the process running. Default queries use only Codex `account/rateLimits/read` and `model/list`. The catalog default is labeled as a default, not the model used by any particular conversation.
- Optional `--apis` also uses the defined OPENAI_API_KEY, ANTHROPIC_API_KEY, GEMINI_API_KEY, XAI_API_KEY and DEEPSEEK_API_KEY environment variables for read-only calls to their respective fixed official HTTPS origins. Use `--api-only` to skip Codex. Do not enter keys in the static demo. No login files, cookies or note bodies are collected. The helper writes only allowlisted model/usage information to disk, without credentials. Do not publish your personal status file.
- The monitor checks about once per minute and writes a stopped state on graceful shutdown (Ctrl+C). Use `--file=new-name.json` when a file is busy. The browser reads the chosen file roughly every 10 seconds when visible. Each new result replaces the previous set. Expire local feed entries after 150 seconds, including after crashes. Only a separately opted-in, owner-scoped file handle can persist in IndexedDB on the full site. The private demo keeps the handle only for the current page session. Disconnect to clear the handle and stop reading. Stop the local process separately to end the provider checks.
- `node athelenena-codex-quota.mjs [new-output-file.json]` is still available for one-off snapshots (history only). No cross-device sync.
- Test the built standalone file with a mock CLI and fixture API responses. A live check requires a user-authorized local installation and accounts. The tool cannot infer membership from a browser sign-in or an API key.

### Authenticated web API (disabled in the static demo)
- `GET /api/registry/model-probe` declares supported account API probes. `POST` takes a provider ID, temporary credential and explicit consent. An active tab holds opted-in API keys only in memory for checks about every 5 minutes while visible and on request. Closing, refreshing, disconnecting or signing out ends the tab session. Exclude request bodies from production logs. This route uses fixed read-only GET endpoints; no completions or payments. OpenAI, Anthropic, Gemini and xAI supply model lists. DeepSeek supplies its balance and an optional model list. Never convert API balances to membership usage.
- Sources: https://developers.openai.com/codex/app-server/ , https://api-docs.deepseek.com/api/list-models/ , https://api-docs.deepseek.com/api/get-user-balance/ , https://developer.chrome.com/docs/capabilities/web-apis/file-system-access .

## V2 navigation and catalog

Knowledge notes and compressed archives live under one Knowledge Library. Its question and summary shortcuts open AI Chat. My Desktop is the editor toolset; its original file manager is shown only when editing. Asset catalog uses existing notebook/folder IDs and existing manifest collection/tags, preserving version and share APIs; notes and assets have separate presentations but share classification. Asset references navigate bidirectionally and private reference links resolve only within the user's owned asset list. The ZIP of the filtered asset catalog contains the inventory, selected configs and reference IDs, not unrelated notes or attachments. Public version shares do not contain linked notes.

## Scoped AI Chat

- Start an ordinary chat with no reference material. Ask from an editor selection, a note, an archive, a Bot / Agent, the timeline or a filtered note set. Choose more sources in the picker. Picking a Bot or Agent supplies descriptive configuration as untrusted reference text. No tools run, and linked notes require their own selection. The local file picker adds temporary sources only.
- Whole workspace searches the current owner's saved workspace text and registered resources. Temporary selections and uploads are excluded in this mode. The browser extracts plain text, visible spreadsheet values, mind map nodes and existing OCR or transcripts. Explicitly selected non-text files may require separate consent for the configured recognizer. In bulk mode they provide metadata only. Plain text archives decompress in the browser with a 10 MB ceiling.
- Context is capped at 32 references, 18,000 characters per reference and 24,000 overall. Local keyword matching orders sources and selects excerpts. The preview shows omissions, reference text and up to four prior turns for unchanged scope, matching excerpts and the same models. No conversation table is needed. Refresh clears the in-memory chat. Saving a result explicitly creates a new note under the existing storage policy.
- GET /api/registry/dialog requires login and exposes the configured workspace model if available. Authenticated POST accepts consent, provider, model, question, sources, history and role. An optional second model receives the first draft with the same question and sources. Review failure leaves the first draft visible. Stopping a request does not guarantee cancellation of provider billing.
- The static preview has local extractive and citation-checking demonstrations. It does not accept web API keys. Read-only quota files never authorize chat. For live calls, run the downloaded connector with the separate flag `node athelenena-connect.mjs --chat=https://your-site.example` using the exact trusted page origin, with API environment variables set as described above. Pair using the temporary terminal code in Models. Allow local network access in a compatible desktop browser. Site policy or browser settings may block loopback.
- This separate mode binds a random port on 127.0.0.1, restricts origin and Host, and checks a random session secret and catalog membership. It writes no files. Only the local process holds the provider keys. Close it with Ctrl+C to revoke the code. Pair only a trusted origin. Confirming sends the previewed context to the selected providers, potentially incurring one or two API charges. Authentication grants access to the selected provider catalog but individual models can still reject generation.

### Sliding sidebar and independent chats

- Drag the right edge to adjust the side panel. Drag left to collapse it to a narrow rail or use the header switch. On phones the drawer floats above the editor. Only the preferred desktop width is saved locally.
- In AI Chat, the Files tab uses the same owner-scoped resource list as the composer. Check files to add them to the current chat or start a separate chat. Each file also has a direct new-chat action. No selection sends a prompt. Summaries and task shortcuts respect the selected references.
- A new conversation has a separate React key, model selection, question, source IDs, temporary attachments and history. Only explicitly selected files travel with a new conversation. The Conversations tab switches between drafts and replies without canceling work on another thread. Refresh or sign-out clears these in-memory conversations. Save important replies to notes first.

## 项目仓库和文件标头

工作台的项目仓库直接读取现有书柜中的根目录。新仓库包含 agents、bots、skills、src 和 docs，已有目录保持原样。Agent、Bot 的清单，SKILL.md、代码、文档、手写、导图与归档使用不同图形。识别优先使用资产类型与明确文件名，再参考最近的已知父目录。图标不会授权执行文件。对话上传的文本可保存到原目录并引用。

私有是默认状态。正式环境需先在测试库审核并执行 supabase/v2_projects.sql。已登录成员通过 POST /api/registry/projects 操作 list、read、publish 或 private。确认公开只发送勾选的文本快照及项目名，最多 100 份、总计 420 KB，发布前请人工检查隐私。原资料、后续编辑、对话和模型密钥不会自动同步。撤回仅移除平台副本。访问成员可能已下载内容。

私有测试站采用 Site 身份与 D1，使用 site-files 下的两份迁移和服务。推送工具 push_project_file 仅接收经用户授权的相对路径和文本，最多 12 万字符。打开测试站时合并进原工作区，同名保留，按回执去重。本地保存成功后清除服务器上的投递正文。project_file_status 只能查询本人回执。未接收的文件 7 天后不可读取，后续投递或确认时清理。测试站的普通工作区由浏览器保存，请使用自己的浏览器配置文件。公开快照仅对有站点权限的登录用户可读。使用 node --test tests/*.test.mjs 测试，使用 Node 22.13+ 或 24。

## 公开目录、榜单与私有副本

Supabase 在 v2_projects.sql 后执行 v2_project_community.sql。公开项目查询通过 ath_project_directory 返回项目名、作者公开昵称和独立编号、文件路径、类型、点星与收藏总数、调用者本人标记。不返回其他用户的私有清单或文件正文。标记由登录用户执行 mark，重复请求设置相同状态。撤回项目会级联清除标记。平台搜索基于已授权的目录，支持项目、用户、文件名和类型。榜单按总数降序，同分按最近更新时间排序。

复制需要确认名称与目标书柜，读取仍公开的快照，检查版本和配额后以独立私有文件树写入现有工作区。文件仅作转义文本处理，下载代码前请自行审阅。私有测试站另保留账户初始副本，最多 500 份且合计不超过 30 MB，可恢复或移除。后续编辑仅保存在本地。演示模板仅用于私有测试站，通过 DEMO_TEMPLATES 开启，不包含用户内容。

## 简化工作区

主导航只保留 AI 对话、资料库和发现。资料库内使用笔记、我的项目、Bot / Agent 和压缩归档四种视图，继续读写相同的工作区。My Desktop 收纳思维导图、手写、进度和图谱。模型设置与用量在侧栏底部。个人项目与公开发现使用同一组件，公开项目只在确认复制后写入个人工作区。

Ctrl 或 ⌘ 加 K 打开本地快速查找，支持标题、路径、正文、#标签和以 > 开头的操作。按方向键选择，回车打开。编辑器内通过关联查看 [[标题]] 的链接和反向链接，通过 Aa 展开格式、公式及符号。不自动发送资料给模型。
