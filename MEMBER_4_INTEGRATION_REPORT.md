# TrueCircuit — Member 4 Integration Report (Member 2 + Member 3 + Member 4)

## 1. Repository & Branch Summary

- **Repository:** `https://github.com/CoinCeylon/TrustNexus`
- **Workspace:** `C:\Users\User\Downloads\trustnexus-handoff`
- **Current branch:** `integration/m4-midnight-security`
- **Baseline commit:** `6a3239a` (`Merge pull request #2 from CoinCeylon/feature/member3-frontend`)
- **Member 4 source compared:** `C:\Users\User\Downloads\TrustNexus-m4-midnight-security\TrustNexus-m4-midnight-security`
- **Git actions taken:** Working tree modified locally only; **not committed, not pushed, and not merged into `main`**.

---

## 2. Task 1 — Midnight Dependency Installation (`packages/privacy`)

### Root Cause of `npm --prefix packages/privacy ci` `EUSAGE` Error
Comparing `packages/privacy/package.json` and Member 4's original `packages/privacy/package-lock.json` identified the exact dependency mismatch:
- `@midnightntwrk/testkit-js@6.0.0` depends on `testcontainers: "^12.2.2"` (hoisted at `node_modules/testcontainers`).
- Nested `@midnightntwrk/wallet-sdk-node-client@2.0.1` (under `@midnightntwrk/wallet-sdk-capabilities` and `@midnightntwrk/wallet-sdk`) declares `peerDependencies: { testcontainers: "^11.12.0" }`.
- Member 4's original `packages/privacy/package-lock.json` omitted those nested `testcontainers@11.14.0` peer-dependency trees and their transitive dependencies (`dockerode@4.0.12`, `get-port@7.2.0`, `ssh-remote-port-forward@1.0.4`, `undici@7.30.5`, `@types/ssh2@0.5.52`, `tar-fs@2.1.6`, `uuid@10.0.0`, `tar-stream@2.2.0`, `readable-stream@3.6.2`).

### Resolution & Verification
- Synchronized `packages/privacy/package-lock.json` via `npm install --package-lock-only` inside `packages/privacy` while preserving **all** Member 4 dependency versions (`@midnight-ntwrk/compact-runtime@0.22.0`, `@midnightntwrk/midnight-js-*@6.0.0`, `@midnightntwrk/testkit-js@6.0.0`, `pino@9.14.0`, `rxjs@7.8.2`, `ws@8.23.1`, and `overrides.effect: "3.22.6"`).
- **Verified:** Both `npm ci` inside `packages/privacy` and `npm --prefix packages/privacy ci` from the repository root now succeed with exit code `0` (`added 403 packages, and audited 405 packages`).
- **Observed Engine Warnings (Non-Fatal on `ci`):** `npm warn EBADENGINE` for `testcontainers@12.2.2` (requires `node >= 22.22`) and `undici@8.14.1` (requires `node >= 22.19.0`) against host Node `v22.14.0` (`packages/privacy/package.json` targets `22.x || 24.x`).

---

## 3. Files Changed & Git Status Summary

### Modified Tracked Files (`git diff --stat`: 7 files, 110 insertions(+), 23 deletions(-))
- `package.json`: Merged Member 4's `test`, `test:security`, `test:security:web`, and `check` scripts while preserving Member 2 scripts (`dev`, `start`, `demo:evidence`).
- `tsconfig.json`: Added `"tests/security"` to `"include"`.
- `apps/web/.env.example`: Documented server-only `MIDNIGHT_INDEXER_URL`, `MIDNIGHT_INDEXER_WS_URL`, and `MIDNIGHT_TRUSTED_REPORTS_JSON`.
- `apps/web/INTEGRATION_HANDOFF.md`: Added Section E documenting Midnight Battery Privacy Verification boundaries and configuration.
- `apps/web/src/components/ui/IntegrationStatusPanel.tsx`: Added Midnight Privacy Verifier status check (`/api/privacy/battery/verify`) under `Check Health`.
- `apps/web/src/features/passport/PassportDetailView.tsx`: Mounted `<MidnightBatteryVerificationCard deviceId={passport.deviceId} inspections={...} />` between inspection history/findings and the warranty section.
- `apps/web/tests/run-all.ts`: Registered `runMidnightPrivacyTests()`.

### Untracked / Added Files (`git status --short`)
- `contracts/midnight/battery.compact`
- `packages/privacy/` (`.gitignore`, `HANDOFF.md`, `README.md`, `adapter.d.mts`, `adapter.mjs`, `compose.yml`, `demo.mjs`, `package.json`, synchronized `package-lock.json`)
- `docs/member4-security-report.md`
- `tests/security/evidence.test.ts`, `tests/security/mode-isolation.test.mjs`, `tests/security/midnight-privacy.test.mjs`
- `apps/web/src/lib/privacy/midnight-battery.ts`
- `apps/web/src/lib/privacy/client.ts`
- `apps/web/src/app/api/privacy/battery/verify/route.ts`
- `apps/web/src/features/passport/MidnightBatteryVerificationCard.tsx`
- `apps/web/tests/midnight-privacy.test.ts`
- `MEMBER_4_INTEGRATION_REPORT.md`

### Preserved Files
- All Member 2 backend files (`src/evidence.ts`, `src/server.ts`, `services/evidence/*`, `test/*`, `fixtures/*`, `docs/cardano-claim-evidence.md`, `docs/member2-review.md`, `docs/member2-scope.md`) and all existing Member 3 routes, adapters, proxies, wallet integration, and UI flows remain preserved intact.

---

## 4. Task 3 — Targeted Security Review & Hardening

Verified against all 7 security criteria and hardened two gaps found during review:

| Security Control | Verified Behavior | Code Reference |
| --- | --- | --- |
| **Server-side commitment resolution** | Commitments are resolved exclusively from server-side `MIDNIGHT_TRUSTED_REPORTS_JSON` (`trustedEntry.commitment`) and passed to `adapter.verifyProof(...)`. | `apps/web/src/lib/privacy/midnight-battery.ts` |
| **Device & inspection report binding (Hardened)** | Added optional `evidenceId` (`EVIDENCE_ID_REGEX`) alongside `deviceId` (UUID) on `TrustedBatteryReport` and verification requests. Fixed an omission bypass so whenever a trusted deployment specifies `deviceId` or `evidenceId`, requests that omit or mismatch either field are rejected (`DEVICE_DEPLOYMENT_MISMATCH` / `INSPECTION_REPORT_MISMATCH`). Passport UI passes the device's inspection reports so users bind proofs to a specific report. | `apps/web/src/lib/privacy/midnight-battery.ts`, `apps/web/src/features/passport/MidnightBatteryVerificationCard.tsx`, `apps/web/src/features/passport/PassportDetailView.tsx` |
| **Browser commitments cannot override server** | Optional `expectedCommitment` is validated for 64-hex format and only allowed to fail a cross-check (`COMMITMENT_MISMATCH`); `verifyProof` always receives `trustedEntry.commitment`. | `apps/web/src/lib/privacy/midnight-battery.ts` |
| **Private battery readings & salts protected (Hardened)** | `GET /api/privacy/battery/verify` never exposes commitments, readings, salts, or witnesses. Hardened `containsForbiddenPrivateFields()` to recursively inspect nested objects and arrays (up to depth 16) and reject `batteryPercent`, `batteryReading`, `reading`, `salt`, `saltHex`, `witness`, `witnesses`, `privateState`, `seed`, `mnemonic`, `privateKey`, `walletSecret` with `400 PRIVATE_DATA_REJECTED`. | `apps/web/src/lib/privacy/midnight-battery.ts`, `apps/web/src/app/api/privacy/battery/verify/route.ts` |
| **Wallet secrets protected** | No wallet seeds, private keys, or `MIDNIGHT_*` configs are exposed in `NEXT_PUBLIC_*` variables or API responses. | `apps/web/.env.example`, `apps/web/src/lib/privacy/client.ts` |
| **Mock & HTTP mode isolation** | `MockEvidenceApiClient` and `HttpEvidenceApiClient` remain strictly isolated; HTTP mode never falls back to mock data and blocks mock mutations via `HttpModeBlockedChainBoundary`. | `tests/security/mode-isolation.test.mjs`, `apps/web/tests/phase4b1.test.ts` |
| **Honest unavailable handling (no fake proofs)** | Missing Compact artifacts, unconfigured server allowlists, or unreachable Midnight indexers return HTTP `503` (`outcome: "unavailable"`, `verified: false`). `"Battery threshold proof verified on Midnight devnet"` is only returned when `adapter.verifyProof(...)` returns `true`. | `apps/web/src/lib/privacy/midnight-battery.ts`, `apps/web/src/features/passport/MidnightBatteryVerificationCard.tsx` |

---

## 5. Task 4 — Targeted Test & Build Results

### Targeted Checks Executed After Final Security Fixes
1. **`npm.cmd --prefix packages/privacy ci`:** **PASS** (exit code 0; `added 403 packages, and audited 405 packages`).
2. **`npm.cmd run test:security`:** **PASS**
   - `tests/security/evidence.test.ts`: **2 / 2 passed**.
   - `tests/security/midnight-privacy.test.mjs`: **1 / 1 passed** (covers untrusted contracts, wrong commitment, wrong policy, top-level & nested private fields, strict device/report binding, and `503` unavailable handling).
   - `tests/security/mode-isolation.test.mjs`: **1 / 1 passed**.
3. **`npx.cmd --prefix apps/web tsc --noEmit`:** **PASS** (exit code 0).
4. **`npm.cmd --prefix apps/web run lint`:** **PASS** (exit code 0, 0 errors, 0 warnings).
5. **`npm.cmd --prefix apps/web test`:** **PASS** (**58 / 58 checkpoints passed**, including `MIDNIGHT-01` through `MIDNIGHT-07` with device & inspection report binding tests).
6. **`npm.cmd --prefix apps/web run build`:** **PASS** (exit code 0; Next.js 16.5.1 Turbopack built all 11 routes including `/api/privacy/battery/verify` and `/passport/[deviceId]`).

### Previously Verified Unchanged Suites (from Baseline + Integration Run)
- **`npm.cmd run check` (`tsc --noEmit` at root):** Passed (0 errors).
- **Member 2 Backend Suite (`test/**/*.test.ts`):** **14 / 14 passed** (unchanged backend source).
- **Live Fastify + Next.js HTTP Integration Smoke Test:** Passed (`/api/evidence/health`, 401 auth guard, registration, inspector enrollment, credential issuance/verification, public privacy, `503` Midnight unavailable response, and `/passport/[deviceId]` SSR).

---

## 6. Task 2 — Remaining Midnight Infrastructure Blockers & Commands for Compatible Machine

### Missing Infrastructure on This Windows Host
- **Docker & Docker Compose:** Not installed on Windows or inside WSL Ubuntu.
- **Compact Compiler (`0.37.0`):** Not installed (`C:\Windows\system32\compact.exe` is the Windows File Compress Utility; WSL Ubuntu lacks `~/.compact` / `compact`, and WSL prints `wsl: Nested virtualization is not supported on this machine.`).
- **Compiled Compact Artifacts:** `packages/privacy/dist/battery` (`contract/index.js`, `keys/proveEligibility.verifier`) does not exist because Compact `0.37.0` has not run.
- **Midnight Runtime Services:** Proof server (`127.0.0.1:6300`), public indexer (`127.0.0.1:8088`), and node (`127.0.0.1:9944`) are unavailable.
- **Node Version Note:** Host runs Node `v22.14.0`; `testcontainers@12.2.2` and `undici@8.14.1` prefer Node `>= 22.22` / `24.x` for live container tests.

### Exact Commands for Member 4 on a Compatible Machine (Node 24.x / 22.22+, Docker + Docker Compose, Compact 0.37.0)
```bash
# 1. Start the Midnight proof server
docker run -d --name trustnexus-midnight-proof -p 127.0.0.1:6300:6300 midnightntwrk/proof-server:9.0.2

# 2. Start Midnight local node and public indexer
docker compose -f packages/privacy/compose.yml up -d --wait

# 3. Install locked privacy dependencies
npm --prefix packages/privacy ci

# 4. Compile contracts/midnight/battery.compact -> packages/privacy/dist/battery
npm --prefix packages/privacy run compile
# (Or directly: compact compile contracts/midnight/battery.compact packages/privacy/dist/battery)

# 5. Run end-to-end Midnight devnet demo to generate real contractAddress, txId, commitment
npm --prefix packages/privacy run demo
```
After `demo` succeeds, populate `MIDNIGHT_TRUSTED_REPORTS_JSON` in `apps/web/.env.local` (or PowerShell env) with the returned `contractAddress`, `commitment`, and bound `deviceId` / `evidenceId`, then verify in the Passport UI.

---

## 7. Task 5 — Manual Application Verification (Windows PowerShell)

> Note: `src/server.ts` defaults to port `3000`, which collides with Next.js (`3000`). Launch Member 2's backend on `http://127.0.0.1:3002` via `buildApp` to match `apps/web/.env.example` (`EVIDENCE_API_UPSTREAM=http://127.0.0.1:3002`).

### Step 1: Start Member 2 Backend (`http://127.0.0.1:3002`) — Terminal 1
```powershell
Set-Location C:\Users\User\Downloads\trustnexus-handoff
$env:DEVICE_IDENTIFIER_KEY_HEX = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
$env:EVIDENCE_ADMIN_TOKEN      = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
$env:EVIDENCE_RETAILER_TOKEN   = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
$env:EVIDENCE_DB_PATH          = "data\evidence.sqlite"
npx.cmd tsx -e "import { mkdirSync } from 'node:fs'; import { dirname, resolve } from 'node:path'; import { EvidenceStore } from './src/evidence.ts'; import { buildApp } from './src/server.ts'; const db = resolve(process.env.EVIDENCE_DB_PATH || 'data/evidence.sqlite'); mkdirSync(dirname(db), { recursive: true }); const app = buildApp(new EvidenceStore(db, Buffer.from(process.env.DEVICE_IDENTIFIER_KEY_HEX, 'hex')), { admin: process.env.EVIDENCE_ADMIN_TOKEN, retailer: process.env.EVIDENCE_RETAILER_TOKEN }); await app.listen({ port: 3002, host: '127.0.0.1' }); console.log('Evidence API listening on http://127.0.0.1:3002');"
```

### Step 2: Configure Frontend Environment & Start Member 3 Frontend (`http://localhost:3000`) — Terminal 2
```powershell
Set-Location C:\Users\User\Downloads\trustnexus-handoff\apps\web
$env:NEXT_PUBLIC_EVIDENCE_MODE     = "http"
$env:NEXT_PUBLIC_ADAPTER_MODE      = "mock"
$env:NEXT_PUBLIC_CARDANO_NETWORK   = "preprod"
$env:EVIDENCE_API_UPSTREAM         = "http://127.0.0.1:3002"
$env:MIDNIGHT_INDEXER_URL          = "http://127.0.0.1:8088/api/v4/graphql"
$env:MIDNIGHT_INDEXER_WS_URL       = "ws://127.0.0.1:8088/api/v4/graphql/ws"
$env:MIDNIGHT_TRUSTED_REPORTS_JSON = "[]"
npm.cmd run dev
```
*(Optional alternative: save those variables in `apps/web/.env.local` and run `npm.cmd run dev`. Restart `next dev` after editing `.env.local`.)*

### Step 3: Open & Test the Website
1. **Overview & Health Check (`http://localhost:3000/`):**
   - Click **Check Health** in `System Connection Status`.
   - Confirm `Evidence Service` shows `Healthy` (`SIMULATED`) and `Midnight Privacy Verifier` shows `Unavailable` (explaining missing compiled artifacts and `MIDNIGHT_TRUSTED_REPORTS_JSON`).
2. **Device Registration & Inspector Evidence (`http://localhost:3000/inspector`):**
   - Under **1. Demo Role Authorization**, paste `bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb` into **Device Registration Token**.
   - Expand **Admin Enrollment**, paste `aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa` into **Admin Bearer Token**, and click **Enroll Inspector** (loads the inspector token into memory).
   - Under **Register Device**, enter Model `Fictional NovaPhone X5` and Serial `TC-M4-DEMO-01`, and submit to receive a `passportId` UUID.
   - Under **Issue Inspection Credential**, submit findings and click **Verify Returned Credential** (`VERIFIED`).
3. **Buyer Passport & Midnight Unavailable State (`http://localhost:3000/passport/<passportId>`):**
   - Open `http://localhost:3000/passport/<passportId>` (or look up the UUID at `http://localhost:3000/passport`).
   - Confirm public inspection history appears without the raw serial or private notes, and click **Re-verify Evidence Integrity**.
   - Scroll to **Midnight Battery Eligibility Verification**:
     - Confirm the yellow **Verifier Unavailable** banner explains missing Compact artifacts / server allowlist.
     - Enter a 64-hex contract address (e.g., `f69e1ac608331ed7d077e8b21720129ab57f227cc601390236ae095408eae544`) and 66-hex txId (e.g., `005cfa3c1a50b1b05bc420f4b2188c7527a25f3538bed78381c238a2071c06dc17`) and click **Verify Battery Eligibility Proof** -> confirms **Midnight verification unavailable** (`NO_TRUSTED_DEPLOYMENTS`, `verified: false`, HTTP `503`), with no fake proof displayed.
     - Change **Policy Hash** to `00` repeated 32 times and submit -> confirms **Battery policy hash rejected** (`POLICY_HASH_MISMATCH`).

---

## 8. Final Readiness Verdicts

- **Source-Code Merge Readiness Verdict:** **READY FOR REVIEW & MERGE ON `integration/m4-midnight-security` (AFTER USER APPROVAL).**
  - All Member 2 backend tests, Member 4 security suites, `packages/privacy` lockfile synchronization + `npm ci`, targeted device/report binding & private-field security hardening, frontend TypeScript/ESLint/unit tests, Next.js production build, and live backend–frontend HTTP smoke tests pass cleanly with zero mock fallback or fake proofs.
- **Live Midnight Verification Readiness Verdict:** **BLOCKED ON LOCAL HOST ENVIRONMENT (READY FOR DEVNET EXECUTION ON COMPATIBLE MACHINE).**
  - End-to-end live Midnight devnet proof generation and indexer verification could not be executed on this Windows host because Docker/Docker Compose, Compact `0.37.0`, compiled `packages/privacy/dist/battery` artifacts, and Midnight local services (`:6300`, `:8088`, `:9944`) are absent. Run the Section 6 commands on a machine with Docker, Compact `0.37.0`, and Node `22.22+` / `24.x` to complete live devnet verification.
- **Pending Member 1 Scope:** Cardano warranty escrow & settlement (`packages/cardano/`) remains behind `NotIntegratedError` until Member 1 integration.
