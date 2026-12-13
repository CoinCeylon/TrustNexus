# TrueCircuit — Final Integration Report (Members 1, 2, 3, and 4)

## 1. Repository, Branch & Commit Details

- **Project:** TrueCircuit
- **Repository:** `https://github.com/CoinCeylon/TrustNexus`
- **Workspace:** `C:\Users\User\Downloads\trustnexus-handoff`
- **Current branch:** `integration/m4-midnight-security`
- **Original local baseline:** `6a3239a` (`Merge pull request #2 from CoinCeylon/feature/member3-frontend`)
- **Member 4 checkpoint commit (authorized local preservation commit):** `8d377a0` (`chore(integration): checkpoint reviewed Member 4 Midnight and security integration`)
- **Merged `origin/main` commit (Member 1 Cardano PR #5):** `1ed5593` (`Merge pull request #5 from CoinCeylon/feature/member1-cardano`) — includes `1a51ffc`, `933ad24`, and `936d2ef`
- **Local merge commit on integration branch:** `ce242c6` (`Merge remote-tracking branch 'origin/main' into integration/m4-midnight-security`)
- **Merge conflicts & resolutions:** `git merge origin/main` completed cleanly with **0 merge conflicts**.
- **Required integration directories verified:**
  - `contracts/cardano` — present (`True`)
  - `contracts/midnight` — present (`True`)
  - `packages/cardano` — present (`True`)
  - `packages/privacy` — present (`True`)
- **Post-merge policy compliance:** Final Cardano frontend/evidence integration changes remain uncommitted in the local working tree for user review (`git status` listed in Section 10); **no commits after `ce242c6`, no push, and no merge into `main` were performed**.

---

## 2. Files Added & Modified (Since Merge Commit `ce242c6`)

*(Member 4's 27 reviewed files and `packages/privacy/package-lock.json` fix were preserved in local commit `8d377a0`; Member 1's `contracts/cardano/` and `packages/cardano/` arrived via merge `ce242c6`.)*

### Modified Tracked Files (`git diff --stat ce242c6`: 24 files, +1,150 / -144 lines)
- `apps/web/.env.example`: Documented `NEXT_PUBLIC_CARDANO_PROVIDER`, `NEXT_PUBLIC_CARDANO_NETWORK=preview`, `EVIDENCE_ADMIN_TOKEN`, `EVIDENCE_INTEGRATION_TOKEN`, `BLOCKFROST_PREVIEW_PROJECT_ID`, and `BLOCKFROST_PREPROD_PROJECT_ID` alongside existing Evidence and Midnight variables.
- `apps/web/INTEGRATION_HANDOFF.md`: Added Section F documenting the Member 1 Cardano Warranty Escrow integration.
- `apps/web/next.config.ts`: Added `serverExternalPackages: ["@lucid-evolution/lucid", "@trustnexus/cardano", "@trustnexus/privacy-demo"]` for Node/WASM server bundling compatibility.
- `apps/web/src/lib/config.ts`: Added `CardanoProviderMode` (`"none" | "emulator" | "preview" | "preprod"`), `isCardanoConfigured`, and strict Preview/Preprod network-provider consistency checks (`mainnet` rejected). Preserves `NotIntegratedError` when `NEXT_PUBLIC_CARDANO_PROVIDER` is omitted (`"none"`).
- `apps/web/src/lib/explorer.ts`: Added `isEmulator` check so emulator transactions disable public Cardano explorer links (`"Explorer links are disabled for local Cardano emulator transactions."`).
- `apps/web/src/types/shared.temp.ts`: Added optional `isEmulator`, `ledgerSource`, and `settlementReceipt` fields on warranty/claim/transaction DTOs.
- `apps/web/src/lib/adapters/types.ts` & `apps/web/src/lib/adapters/index.ts`: Extended `FundWarrantyInput`, `OpenClaimInput`, `DecideClaimInput`, `RefundWarrantyInput`, and `WalletConnectSession` with `walletAddress`, `walletSignTx`, `baselineEvidenceId`, `faultCode`, `faultSummary`, and `walletPkh`; wired `RealCardanoChainAdapter` when `isCardanoConfigured` is true.
- `apps/web/src/features/wallet/cip30.ts` & `apps/web/src/features/wallet/WalletContext.tsx`: Added CIP-30 wallet inspection against `/api/cardano/wallet/inspect` to resolve `walletAddressBech32` and `walletPkh`.
- `apps/web/src/components/ui/IntegrationStatusPanel.tsx`, `TxExplorerLink.tsx`, `TxLifecyclePanel.tsx`: Surfaced live Cardano adapter/emulator/network/policy status, CIP-30 status, Midnight verifier health, and emulator badges without fake explorer links.
- `apps/web/src/app/page.tsx`, `retailer/page.tsx`, `claims/page.tsx`, `warranty/[warrantyId]/page.tsx`, `passport/[deviceId]/page.tsx`: Wired SSR loaders for initial Cardano and Evidence state via `ssr-loader.ts`.
- `apps/web/src/features/warranty/RetailerDeskView.tsx`, `WarrantyDetailView.tsx`, `features/claims/ClaimsDeskView.tsx`, `features/passport/PassportDetailView.tsx`: Connected retailer funding, emulator role/clock controls & slot advance, claim creation (private fault capture + Member 2 assignment/signed export binding), claim adjudication (`APPROVE` / `REJECT`), seller refund, and passport warranty lookup while preserving mock-mode behavior.
- `apps/web/tests/loader.mjs` & `apps/web/tests/run-all.ts`: Added `.js`-to-`.ts` ESM resolution for backend imports in Node tests and registered `runCardanoIntegrationTests()`.

### Newly Added Files (`git status` untracked)
- **Server-side Cardano Bridge (`apps/web/src/lib/cardano/`):**
  - `server-service.ts` — In-process server bridge to `@trustnexus/cardano` (`createWarrantyAdapter`, `createBlockfrostSettlementHistory`, `signAndSubmit`, `getTransactionStatus`, `getClaimEvidence`), Lucid Emulator lifecycle (`3` funded role accounts + `emulatorSettlementHistory`), Preview/Preprod provider wiring, Member 2 device eligibility enforcement, and off-chain private fault + Member 2 `/v1/claims/*` binding.
  - `api-helpers.ts` — Shared `no-store` headers, JSON body parsing, and error status mapping.
  - `ssr-loader.ts` — SSR data loader reading live Cardano + Member 2 state without leaking secrets.
- **Next.js Cardano API Routes (`apps/web/src/app/api/cardano/`):**
  - `status/route.ts` (uses `await connection()` for live dynamic runtime status)
  - `wallet/inspect/route.ts`
  - `warranties/route.ts`
  - `warranties/[warrantyId]/route.ts`
  - `warranties/fund/route.ts`
  - `warranties/refund/route.ts`
  - `claims/open/route.ts`
  - `claims/decide/route.ts`
  - `claims/private/route.ts`
  - `tx/submit/route.ts`
  - `tx/status/route.ts`
  - `emulator/advance/route.ts`
- **Browser Chain Client (`apps/web/src/lib/adapters/`):**
  - `real-cardano-adapter.ts` (`RealCardanoChainAdapter` supporting both emulator execution and CIP-30 `walletSignTx` + `/api/cardano/tx/submit` + polling `/api/cardano/tx/status`).
- **Cross-Member Automated Tests (`apps/web/tests/`):**
  - `cardano-integration.test.ts` (`CARDANO-01` and `CARDANO-02`).

---

## 3. Per-Member Implementation & Integration Status

| Member Scope | Status | Details Verified |
| --- | --- | --- |
| **Member 1 (Cardano Escrow)** | **Working + Emulator-Tested** (`contracts/cardano/`, `packages/cardano/`) | Plutus V3 Aiken escrow (`plutus.json`), `@trustnexus/cardano` installed via `npm ci`, **4/4** emulator tests pass (`approval` 25 tADA payout & token burn, `rejection` preserves collateral & permits re-claim, early refund rejected / post-expiry refund pays seller, settlement history scan). Preview/Preprod provider code is wired; live public testnet tx execution is **Pending/Blocked** on Preview Blockfrost ID & funded testnet wallet. |
| **Member 2 (Evidence API & SQLite)** | **Working & Preserved** (`src/`, `services/evidence/`, `test/`) | Fastify REST API + SQLite persistence, Ed25519 signature verification, tampered/revoked credential rejection, private IMEI/serial HMAC digest isolation, claim assignments & signed `ClaimEvidenceExport` all intact (**16/16** tests pass). |
| **Member 3 (Next.js 16 Frontend)** | **Working + Integrated** (`apps/web/`) | Device registration, inspector enrollment & signing, buyer passport lookup, retailer funding, claim submission/adjudication, CIP-30 wallet integration, transaction lifecycle UI, and `/api/evidence/*` proxy preserved (**60/60** frontend test checkpoints pass; `tsc`, `eslint`, and `next build` pass with zero errors). |
| **Member 4 (Midnight & Security)** | **Source-Integrated + Security-Verified; Live Devnet Blocked** (`contracts/midnight/`, `packages/privacy/`, `tests/security/`) | `packages/privacy` lockfile synced (`npm ci` previously verified cleanly); `/api/privacy/battery/verify` enforces server allowlist, `BATTERY_POLICY_HASH`, device/report binding, recursive private-field rejection (`400`), and honest `503` unavailable state (`tests/security/*.test.*` pass). Live proof generation/indexer verification cannot run on this host due to missing Docker/Compose, Compact `0.37.0`, compiled artifacts, and Midnight devnet containers. |

---

## 4. Functional Status Classification (Working vs. Simulated vs. Emulator-Tested vs. Blocked vs. Pending)

### Working (End-to-End Verified in Local Runtime)
- Member 2 SQLite Evidence backend (`POST /v1/devices`, `POST /v1/inspectors`, `POST /v1/inspections`, `POST /v1/inspection-credentials`, `POST /v1/evidence/verify`, `GET /v1/devices/:passportId`, `POST /v1/claims/assignments`, `POST /v1/claims/evidence`, `GET /v1/claims/:claimId/evidence/:evidenceId`).
- Next.js server-side proxy `/api/evidence/*` enforcing Bearer token forwarding, `/v1/claims/*` browser blocking (`403`), and zero mock fallback in `http` mode.
- Cross-member warranty eligibility guard: uninspected, `IDENTITY_CONFLICT`, or `NON_COMPLIANT` devices are blocked from Cardano warranty funding; verified devices map cleanly into `createWarrantyAdapter.fundWarranty({ complianceStatus: "DOCUMENTED" })`.
- Private claim fault isolation: fault summary is stored server-side off-chain (`/api/cardano/claims/private`), exposed only to the named adjudicator/inspector PKH (`403` to seller/unauthorized actors), excluded from `/api/cardano/warranties`, SSR HTML, and on-chain datums, and bound via Member 2 Ed25519 claim digest + `getClaimEvidence()` export during `decideClaim()`.
- Midnight verifier security controls: server allowlist resolution, `400` rejection of nested/top-level private readings/salts/witnesses, `POLICY_HASH_MISMATCH` / `DEVICE_DEPLOYMENT_MISMATCH` / `INSPECTION_REPORT_MISMATCH`, and honest `503` unavailable state on both home status card and `/passport/[deviceId]`.

### Emulator-Tested (In-Process Plutus V3 Ledger — Not Public Blockchain)
- Cardano warranty funding (`fundWarranty`), duplicate funding prevention, early refund rejection by Plutus V3 validator, claim opening (`openClaim`), unauthorized adjudicator rejection, claim rejection returning warranty to `ACTIVE`, re-claiming and approval (`decideClaim` `APPROVE`) paying buyer `25 tADA` and burning the state token, and slot advancement (`advanceEmulatorLedger`) followed by post-expiry seller `refundWarranty`.
- Verified both in automated Node tests (`@trustnexus/cardano` 4/4, `CARDANO-02`) and over live HTTP (`next start` + Fastify + Cardano Emulator) via `live-all-members-smoke.mjs`.
- Emulator transactions carry `isEmulator: true` and `ledgerSource: "cardano-emulator"`, and explorer links are explicitly disabled in UI (`TxExplorerLink.tsx`).

### Simulated (Intentional Demo Boundaries)
- Synthetic `DEVICE_IDENTIFIER_KEY_HEX`, synthetic battery thresholds (`80%–100%`), `simulated: true` flags on Member 2 public/verification envelopes, `NEXT_PUBLIC_EVIDENCE_MODE=mock` & `NEXT_PUBLIC_ADAPTER_MODE=mock` local fixtures, and Member 2 compliance public default (`NOT_VERIFIED` while server eligibility check verifies signed inspections prior to funding).

### Blocked (Missing Host Infrastructure / Credentials)
- **Live Midnight proof generation & devnet verification:** Host lacks Docker / Docker Compose, Compact compiler `0.37.0` (`C:\Windows\system32\compact.exe` is Windows File Compress Utility; WSL Ubuntu lacks Compact and reports nested virtualization unsupported), compiled `packages/privacy/dist/battery` artifacts, and running Midnight containers (`:6300`, `:8088`, `:9944`). Host Node is `v22.14.0` (`@midnight-ntwrk/testkit-js` / `testcontainers` prefers `22.22+` / `24.x`).
- **Aiken contract recompilation check (`aiken check`):** `aiken` CLI is not installed on host (pre-compiled `contracts/cardano/plutus.json` was used cleanly).
- **Live Cardano Preview / Preprod testnet submission:** Not executed because no `BLOCKFROST_PREVIEW_PROJECT_ID` / `BLOCKFROST_PREPROD_PROJECT_ID` or funded Preview/Preprod CIP-30 browser wallet with test ADA (`tADA`) is present on this host.

### Pending (Outside Current Scope / Future Sprint)
- Installing Docker, Compact `0.37.0`, and running `npm --prefix packages/privacy run compile` + `demo` on a compatible Linux/WSL/macOS machine to populate `MIDNIGHT_TRUSTED_REPORTS_JSON`.
- Obtaining a Blockfrost Preview key and faucet `tADA` in a CIP-30 wallet (Eternl / Lace / Nami in Preview mode) to verify live public Preview tx confirmation and Preview Cardanoscan explorer links.
- Member 5 repository-wide monorepo shared package cleanup (`packages/shared/`, `LICENSE`).

---

## 5. Automated Test, Security, Lint & Production Build Results

*(Executed after all final code edits on branch `integration/m4-midnight-security`.)*

| Command | Result | Exact Observed Outcome |
| --- | --- | --- |
| `npm.cmd run check` | **PASS** | Root `tsc --noEmit` exited with code `0`. |
| `npm.cmd test` | **PASS** | Backend & root security tests: **16 / 16 passed** (`0` failed, `0` skipped); Web security suites (`npm run test:security:web`): **2 / 2 passed** (`midnight-privacy.test.mjs`, `mode-isolation.test.mjs`). |
| `npm.cmd --prefix packages/cardano test` | **PASS** | Member 1 Cardano Emulator + Settlement History suite: **4 / 4 passed** (`0` failed, `0` skipped). |
| `npx.cmd tsc -p apps/web/tsconfig.json --noEmit` | **PASS** | Frontend strict TypeScript check exited with code `0`. |
| `npm.cmd --prefix apps/web run lint` | **PASS** | ESLint exited with code `0` (`0` errors, `0` warnings). |
| `npm.cmd --prefix apps/web test` | **PASS** | **60 / 60 checkpoints passed** (Phase 2/3 regression, 40 Phase 4A checks, 11 Phase 4B.1 checks, `MIDNIGHT-01`..`MIDNIGHT-07`, and `CARDANO-01`..`CARDANO-02`). |
| `npm.cmd --prefix apps/web run build` | **PASS** | Next.js `16.5.1` (Turbopack) built all routes cleanly (`/`, `/retailer`, `/claims`, `/inspector`, `/passport`, `/passport/[deviceId]`, `/warranty/[warrantyId]`, `/api/cardano/*` marked `ƒ` dynamic, `/api/evidence/[...slug]`, `/api/privacy/battery/verify`). |
| `packages/privacy` `npm ci` (verified in commit `8d377a0`) | **VERIFIED IN `8d377a0`** | Synchronized `packages/privacy/package-lock.json` (`added 403 packages`). |

---

## 6. Live Integration Smoke Test Results (`Fastify` + `next start` + Cardano Emulator)

Executed `live-all-members-smoke.mjs` against real `buildApp` SQLite HTTP server (`http://127.0.0.1:3102`) and Next.js production server (`http://127.0.0.1:3100`) with `NEXT_PUBLIC_EVIDENCE_MODE=http`, `NEXT_PUBLIC_ADAPTER_MODE=real`, `NEXT_PUBLIC_CARDANO_PROVIDER=emulator`, `NEXT_PUBLIC_CARDANO_NETWORK=preview`:

1. `/api/evidence/health` and `/api/cardano/status` confirmed ready (`configured: true`, `isEmulator: true`, `3` funded actors, Plutus policy ID `af461f25864c5011cc06974fe5d2ad0774feedc647b3d56a5104a4ca`).
2. Inspector enrollment + two device registrations (`IMEI` & `SERIAL`) + Ed25519 signed inspection submissions succeeded via `/api/evidence/*`.
3. Public passport confirmed raw IMEI exclusion; `/api/privacy/battery/verify` returned honest `unavailable` (`503`, `verified: false`).
4. Funded Warranty 1 -> opened Claim 1 -> verified private fault text absent from `/api/cardano/warranties` and rejected for seller (`403`), readable for adjudicator (`200`) -> adjudicated `REJECT` returning warranty to `ACTIVE` -> opened Claim 2 -> adjudicated `APPROVE` settling warranty to `PAID`.
5. Funded Warranty 2 -> advanced emulator slots (`/api/cardano/emulator/advance`) -> seller refund settled warranty to `REFUNDED`.
6. Verified HTTP `200` SSR responses with zero private fault leaks on `/`, `/retailer`, `/claims`, `/passport/<id>`, `/warranty/<id>`.

*(No live public Preview/Preprod blockchain transactions or live Midnight proof verifications were executed.)*

---

## 7. Manual Run Instructions (Windows PowerShell)

> **Port note:** `src/server.ts` now defaults to `PORT ?? "3002"` and `HOST ?? "127.0.0.1"` so Member 2 runs cleanly on port `3002` alongside Next.js on port `3000`. Note also that full interactive browser testing by the team remains to be performed after release; automated tests and server-to-server HTTP smoke tests ran locally in Cardano Emulator mode while public Preview testnet execution and live Midnight verification remain unverified on this host.

### Terminal 1 — Start Member 2 Backend (`http://127.0.0.1:3002`)
```powershell
Set-Location C:\Users\User\Downloads\trustnexus-handoff
$env:DEVICE_IDENTIFIER_KEY_HEX  = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
$env:EVIDENCE_ADMIN_TOKEN       = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
$env:EVIDENCE_RETAILER_TOKEN    = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
$env:EVIDENCE_INTEGRATION_TOKEN = "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
$env:EVIDENCE_DB_PATH           = "data\evidence.sqlite"
$env:PORT                       = "3002"
$env:HOST                       = "127.0.0.1"
npm.cmd start
```

### Terminal 2 — Start Member 3 Frontend (`http://localhost:3000`) with Cardano Emulator + HTTP Evidence
```powershell
Set-Location C:\Users\User\Downloads\trustnexus-handoff\apps\web
$env:NEXT_PUBLIC_EVIDENCE_MODE      = "http"
$env:NEXT_PUBLIC_ADAPTER_MODE       = "real"
$env:NEXT_PUBLIC_CARDANO_PROVIDER   = "emulator"
$env:NEXT_PUBLIC_CARDANO_NETWORK    = "preview"
$env:EVIDENCE_API_UPSTREAM          = "http://127.0.0.1:3002"
$env:EVIDENCE_ADMIN_TOKEN           = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
$env:EVIDENCE_INTEGRATION_TOKEN     = "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
$env:MIDNIGHT_INDEXER_URL           = "http://127.0.0.1:8088/api/v4/graphql"
$env:MIDNIGHT_INDEXER_WS_URL        = "ws://127.0.0.1:8088/api/v4/graphql/ws"
$env:MIDNIGHT_TRUSTED_REPORTS_JSON  = "[]"
npm.cmd run dev
```

### Optional Public Cardano Preview Testnet Mode (Instead of `emulator`)
When using a CIP-30 wallet set to Cardano Preview with faucet `tADA` and a real Blockfrost Preview project ID (never commit credentials or put keys in `NEXT_PUBLIC_*`):
```powershell
$env:NEXT_PUBLIC_CARDANO_PROVIDER    = "preview"
$env:NEXT_PUBLIC_CARDANO_NETWORK     = "preview"
$env:NEXT_PUBLIC_EXPLORER_BASE_URL   = "https://preview.cardanoscan.io"
$env:BLOCKFROST_PREVIEW_PROJECT_ID   = "<your-preview-blockfrost-project-id>"
```

### Midnight Services (Execute on Compatible Linux/WSL/macOS Host with Docker + Compact `0.37.0`)
```bash
docker run -d --name trustnexus-midnight-proof -p 127.0.0.1:6300:6300 midnightntwrk/proof-server:9.0.2
docker compose -f packages/privacy/compose.yml up -d --wait
npm --prefix packages/privacy ci
npm --prefix packages/privacy run compile
npm --prefix packages/privacy run demo
# Copy the returned contractAddress, commitment, deviceId, and evidenceId into MIDNIGHT_TRUSTED_REPORTS_JSON
```

---

## 8. Complete End-to-End Browser Demonstration Walkthrough (`http://localhost:3000`)

1. **System Health (`/`):** Click **Check Health** in `System Connection Status`. Confirm **Evidence Service** is Healthy, **Cardano Warranty Service** shows `Emulator Active` + Plutus Policy ID, and **Midnight Privacy Verifier** honestly reports `Unavailable`.
2. **Register Device & Issue Inspection (`/inspector`):**
   - Load Device Registration Token (`bbbb...`) and Admin Token (`aaaa...`), enroll an inspector (`Enroll Inspector`), register a fictional device (`passportId`), and issue a signed inspection (`Verify Returned Credential` -> `VERIFIED`).
3. **Buyer Passport & Optional Midnight Check (`/passport/<passportId>`):**
   - Inspect verified findings without private serials or private notes.
   - Optionally expand **Midnight Battery Eligibility Verification** and verify the honest `Verifier Unavailable` (`503`) state on this host.
4. **Fund Warranty (`/retailer`):**
   - Select the registered & verified device (note unverified devices are blocked), verify pre-filled Emulator Seller/Buyer/Adjudicator PKHs, review, and click **Confirm Funding (`25 tADA`)**. Note emulator badge & disabled public explorer link.
5. **Open Claim (`/claims` -> `Open Claim (Buyer)`):**
   - Select the funded warranty, baseline inspection, fault code (`POWER_FAILURE`), and private fault description, review, and submit.
6. **Review & Decide Claim (`/claims` -> `Inspector Adjudication`):**
   - Load the private fault report (authorized only for adjudicator PKH), test **Reject** (returns warranty to `ACTIVE`, collateral preserved), re-open a claim, and click **Approve** -> settles warranty to `PAID` paying buyer `25 tADA` on Cardano Emulator.
7. **Warranty Detail & Seller Refund (`/warranty/<warrantyId>`):**
   - Inspect lifecycle receipts (`PAID` state), or fund a second device warranty with short expiry, click **Advance Emulator Ledger** past expiry, and trigger **Claim Seller Refund** -> settles to `REFUNDED`.

---

## 9. Remaining Blockers

1. **Midnight Devnet Runtime (Host Limitation):** Requires Docker/Docker Compose, Compact `0.37.0`, compiled `packages/privacy/dist/battery`, and Node `22.22+`/`24.x`.
2. **Cardano Public Preview Testnet Execution:** Requires a real `BLOCKFROST_PREVIEW_PROJECT_ID` and funded Preview CIP-30 wallet (`tADA`) to test live testnet confirmation beyond the Plutus V3 Cardano Emulator.
3. **Aiken CLI (`aiken`):** Not installed on Windows host (`contracts/cardano/plutus.json` is already up to date from `origin/main`).

---

## 10. Git Status Summary

- **Commits on `integration/m4-midnight-security`:** `ce242c6` (merge `origin/main`), `8d377a0` (Member 4 checkpoint), `6a3239a` (initial baseline).
- **Modified tracked files (`24`):** `apps/web/.env.example`, `apps/web/INTEGRATION_HANDOFF.md`, `apps/web/next.config.ts`, `apps/web/src/app/{claims,page,retailer,passport/[deviceId],warranty/[warrantyId]}/page.tsx`, `apps/web/src/components/ui/{IntegrationStatusPanel,TxExplorerLink,TxLifecyclePanel}.tsx`, `apps/web/src/features/claims/ClaimsDeskView.tsx`, `apps/web/src/features/passport/PassportDetailView.tsx`, `apps/web/src/features/wallet/{WalletContext,cip30}.ts`, `apps/web/src/features/warranty/{RetailerDeskView,WarrantyDetailView}.tsx`, `apps/web/src/lib/adapters/{index,types}.ts`, `apps/web/src/lib/{config,explorer}.ts`, `apps/web/src/types/shared.temp.ts`, `apps/web/tests/{loader.mjs,run-all.ts}`.
- **Untracked files:** `apps/web/src/app/api/cardano/`, `apps/web/src/lib/adapters/real-cardano-adapter.ts`, `apps/web/src/lib/cardano/`, `apps/web/tests/cardano-integration.test.ts`, and `FINAL_ALL_MEMBERS_INTEGRATION_REPORT.md`.

---

## 11. Final Merge Readiness Verdict

- **Source-Code Integration Readiness (`integration/m4-midnight-security` -> review/PR):** **READY FOR USER REVIEW AND STAGED COMMIT.**
  All four members' modules (`contracts/cardano`, `packages/cardano`, `src`/`services/evidence`, `apps/web`, `contracts/midnight`, `packages/privacy`, `tests/security`) are integrated without sacrificing existing functionality. Every TypeScript check, ESLint rule, unit/integration suite (`16/16` backend, `2/2` web security, `4/4` Cardano emulator, `60/60` frontend checkpoints), Next.js `16.5.1` production build, and live Fastify + Next.js + Cardano Emulator HTTP smoke check passed after the final edit.
- **Public Blockchain / Live Midnight Execution Verdict:** **EMULATOR-VERIFIED FOR CARDANO; LIVE PUBLIC TESTNET & MIDNIGHT DEVNET PENDING ENVIRONMENT/CREDENTIALS.**
  Do not merge into `main` or tag as live testnet/devnet-verified without user review and execution against real Preview credentials and a Midnight Compact `0.37.0` Docker host.
