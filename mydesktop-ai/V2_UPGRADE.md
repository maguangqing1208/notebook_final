# MyDesktop V2 · additive upgrade

The existing notebook app remains the canonical product. This change connects new modules inside the existing AI Workspace entry without replacing current accounts, workspaces, notebooks, graph, handwriting, timeline, Android wrapper, domain, or billing. No personal categories or user content are seeded by this upgrade.

## Staging deployment

1. Create a staging Supabase project or backup the existing database and inspect the migration. Run only `supabase/v2_agent_vault.sql` in Supabase SQL Editor. It adds new tables, owner-scoped RLS, a token-scoped public manifest RPC, and a private Storage bucket; no old table is modified. Review RLS by signing in as two test users.
2. Build frontend (`npm ci && npm run build` in mydesktop-ai). The V2 APIs live in the existing Cloudflare Worker, not the older standalone Node dev API; test with Wrangler and the staging Supabase secrets. Use the existing Cloudflare runtime variable setup, never commit secrets.
3. Deploy to a preview/staging Worker hostname first. The production domain and Android wrapper remain unchanged until an authorized deployment. A Worker API request must have the user's Supabase JWT; no new master key.
4. Sign in, open the original AI Workspace from the sidebar. Open Personal Knowledge Base, Magic Summary Assistant, Bot / Agent, and Compressed archives. The original upgrade lock is preserved; use an isolated test environment and approved entitlement setup rather than modifying the production payment flag. Create assets, classify by existing user folders, add an immutable version, publish a random share link, revoke it, link an existing note, save a capture, upload and restore a compressed attachment, export a ZIP. Test cross-user access denial and public manifest only.
5. Reuse the existing Cloudflare Worker / Supabase project after staging and explicit approval; run migration before promoting code. Rollback: redeploy previous Worker/frontend (new tables are additive; don't drop them if they contain user data).

## Browser extension

Load the unpacked `browser-extension` directory in Chrome or Edge. Set the HTTPS website origin in the extension options. Select text, or right-click a Bot/Agent page/link; the extension opens a review draft using URL fragment. Only user-confirmed saves persist. Content may briefly appear in browser history; do not capture credentials or other private secrets. Browser extension does not collect whole pages or need all-sites permissions.

## Interoperability

The MyDesktop open manifest schema `mydesktop.agent/v1` is the same between this site and the local reference app. POST `/api/registry/assets` with `Authorization: Bearer <user JWT>` and a manifest JSON to push. GET `/api/registry/public/<token>` returns a published manifest. An ordinary platform link cannot expose closed platform private configuration; capture only records metadata. Destination-platform native installation requires an authorized adapter.

## V2 scope

- Existing notebooks, nested folders and graph retained. User-created folder association for agents/archives; link existing notes to assets.
- Source link capture; version publishing and revocation; storage GZIP lossless compression, private storage RLS; ZIP export.
- Keyword retrieval and Gemini-powered RAG over existing note excerpts after explicit consent. It operates on synced notes only; model may be wrong, sources available for verification.
- The local Python reference app additionally implements optional embeddings, PDF text extraction, and Markdown link export. Cloud integration now exposes user-confirmed Gemini PDF extraction in the existing PDF attachment UI; automatic PDF-to-note ingestion, deterministic PDF extraction and vector indexing remain separate staging tasks. See API_INTEGRATION.md for unified endpoints, explicit model configuration, and same-origin staging.
- The existing payment/upgrade panel and lock are left in place. V2 modules are within this entry; no independent sidebar or recognition screen. The current lock is localStorage-based and must be replaced by verified server-side entitlements before production billing. Collaboration Assistant remains a disabled placeholder; no team-sharing claim.
- No live database changes, production deployment, DNS changes or APK rebuild were performed. The standalone visual demo is not the original UI; use the built staging branch for acceptance testing. Node pure helper tests: `node --test tests/registry.test.mjs`. Full Vite build and Supabase/Worker end-to-end tests are required before production.
