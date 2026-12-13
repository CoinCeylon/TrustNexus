# TrueCircuit — Phase 4B.1 Revision 2 Evidence Integration Handoff (`apps/web/INTEGRATION_HANDOFF.md`)

This document reflects **Phase 4B.1 Revision 2** (upgraded frontend integration with Member 2's persistent SQLite Evidence API at archive revision `44f3e25190c96ab70c4a51f083f676eeadbcc023`) and remaining **Phase 4B.2** / **Member 5** boundaries.

---

## A. Independent Mode Configuration
- **`NEXT_PUBLIC_EVIDENCE_MODE`**: `"mock"` (default independently of chain mode) | `"http"`
  - `"mock"`: uses `MockEvidenceApiClient` (local synthetic fixtures).
  - `"http"`: uses `HttpEvidenceApiClient` against `/api/evidence` (browser) or `EVIDENCE_API_UPSTREAM` (SSR). Never silently falls back to mock data.
- **`NEXT_PUBLIC_ADAPTER_MODE`**: `"mock"` (default) | `"real"`
  - Evidence mock + chain mock → `Frontend-only mock mode`.
  - Evidence http + chain mock → `Evidence: live simulated API • Blockchain: not connected` (all warranty/claim mutations blocked; Scene 2/3 demo bar steps disabled; backend passport IDs never enter mock transactions).
  - Evidence http + chain real → `NotIntegratedError` boundary on Cardano operations until Phase 4B.2.
- **Restart Required:** Changing `.env.local` or `EVIDENCE_API_UPSTREAM` requires restarting `next dev` or rebuilding.

---

## B. Restricted Server-Side Proxy (`/api/evidence/*`)
Implemented in [src/app/api/evidence/[...slug]/route.ts](src/app/api/evidence/%5B...slug%5D/route.ts) and [src/lib/proxy/evidence-proxy.ts](src/lib/proxy/evidence-proxy.ts):
- **Upstream variable:** `EVIDENCE_API_UPSTREAM` (server-only, default `http://127.0.0.1:3002`, restricted to `http(s)://localhost` or `http(s)://127.0.0.1`).
- **Allowed route allowlist ONLY:**
  1. `GET /api/evidence/health` → `GET /health` (public)
  2. `POST /api/evidence/v1/devices` → `POST /v1/devices` (requires explicit `Authorization: Bearer <64-hex>`)
  3. `GET /api/evidence/v1/devices/:passportId` (UUID validated) → `GET /v1/devices/:passportId` (public)
  4. `POST /api/evidence/v1/inspectors` → `POST /v1/inspectors` (requires explicit user-provided admin `Authorization: Bearer <64-hex>`)
  5. `GET /api/evidence/v1/inspectors/:id` (UUID validated) → `GET /v1/inspectors/:id` (public)
  6. `POST /api/evidence/v1/inspection-credentials` → `POST /v1/inspection-credentials` (requires inspector `Authorization: Bearer <64-hex>`)
  7. `POST /api/evidence/v1/inspections` → `POST /v1/inspections` (requires inspector `Authorization: Bearer <64-hex>`)
  8. `GET /api/evidence/v1/inspections/:evidenceId` (`/^[A-Za-z0-9_-]{1,100}$/`) → `GET /v1/inspections/:evidenceId` (public)
  9. `POST /api/evidence/v1/evidence/verify` → `POST /v1/evidence/verify` (public verifier)
- **Security Hardening:**
  - Server-side role secrets are NEVER auto-injected into browser requests.
  - Inspector revocation (`POST /v1/inspectors/:id/revoke`) and claim assignment/export routes (`/v1/claims/*`) are blocked (`403`).
  - Missing or malformed Bearer headers on authenticated routes fail closed with `401` (`UNAUTHENTICATED`).
  - Path traversal, query strings, arbitrary redirects (`redirect: "error"`), and bodies >32 KiB (`413`) are rejected; responses carry `Cache-Control: no-store`.

---

## C. Confirmed Member 2 v2 DTO Contracts & Mappings
Confirmed against `C:\Users\User\Downloads\truecircuit-member2-v2\TrustNexus-main` (`src/server.ts`, `src/evidence.ts`, `services/evidence/contracts.ts`), implemented in [src/lib/adapters/evidence-dto.ts](src/lib/adapters/evidence-dto.ts):
- **`PublicPassport`**: `passportId`, `model`, `identityStatus` (`UNASSESSED | CONSISTENT | INCONCLUSIVE | CONFLICT`), `compliance` (`NOT_VERIFIED` by default; optional `DOCUMENTED | NON_COMPLIANT` with `sourceLabel` & `reviewedAtMs`), `warnings` (`QR_LOOKUP_ONLY`, `IDENTITY_CONFLICT`), dated `inspections[]` with structured `findings` (`identity`, `condition`, `checks`, `limitations`) and live `verificationStatus` (`VERIFIED | HASH_MISMATCH | INVALID_SIGNATURE | UNKNOWN_KEY | REVOKED_KEY`), `simulated: true`.
- **Dual verification contracts (`POST /v1/evidence/verify`)**:
  - Public `SignedInspection` envelope → `{ verificationStatus: PublicVerificationStatus, simulated }`.
  - Wrapped `{ credential }` from `POST /v1/inspection-credentials` → `{ verificationStatus: "VERIFIED" | "TAMPERED" | "REVOKED_ISSUER" | "UNKNOWN_ISSUER" | "DUPLICATE", simulated, verifiedAt }`.
- **SQLite Persistence & Retired Session Cache:** Public passport inspection history now comes directly from `GET /v1/devices/:passportId`. Prior `sessionStorage` credential caching is retired (`clearDeprecatedHttpSessionCaches()` cleans old keys), and demo role tokens are kept strictly in React memory.
- **Notes & Privacy Boundaries:** Legacy free-text inspection `notes`, raw serial/IMEI identifiers, server `identifier_digest`, `saltHex`, and private claim `faultCode` never appear in public passport responses or frontend logs. Process-local demo signer private keys clear on backend restart (`SIGNER_UNAVAILABLE`), whereas persisted reports remain readable/verifiable from SQLite.

---

## D. Open Dependencies for Phase 4B.2 & Final Team Integration
- **Member 2:** `src/server.ts` defaults to `PORT ?? 3002` on `HOST ?? 127.0.0.1` (`http://127.0.0.1:3002`) so it runs alongside Next.js (`3000`); `ClaimReportV1` & `/v1/claims/*` server routes are consumed by [src/lib/cardano/server-service.ts](src/lib/cardano/server-service.ts).
- **Member 1 (Integrated — Local Emulator Verified; Public Testnet Unverified):** `packages/cardano/` is integrated via server API routes (`/api/cardano/*`) and `RealCardanoChainAdapter`. Local Plutus V3 Emulator flows pass; public Preview/Preprod testnet submission through the integrated frontend has not been executed.
- **Member 5:** Shared `packages/shared/` types replacing `src/types/shared.temp.ts`, monorepo CI, and Apache 2.0 `LICENSE`.

---

## E. Midnight Battery Privacy Verification (Member 4 Integration)
Implemented in [src/lib/privacy/midnight-battery.ts](src/lib/privacy/midnight-battery.ts), [src/app/api/privacy/battery/verify/route.ts](src/app/api/privacy/battery/verify/route.ts), and [src/features/passport/MidnightBatteryVerificationCard.tsx](src/features/passport/MidnightBatteryVerificationCard.tsx):
- **Policy:** `BATTERY_POLICY_HASH` (`498ea5d08b4993fba880dc5206d187ffa97817a57a608876d1b998c9a09959f9`, SHA-256 of `trustnexus.midnight.battery.v1:80<=percentage<=100`), verifying an 80%–100% synthetic battery reading without exposing the reading, 32-byte salt, witnesses, or wallet secrets.
- **Server-only Configuration:**
  - `MIDNIGHT_INDEXER_URL` (default `http://127.0.0.1:8088/api/v4/graphql`)
  - `MIDNIGHT_INDEXER_WS_URL` (default `ws://127.0.0.1:8088/api/v4/graphql/ws`)
  - `MIDNIGHT_TRUSTED_REPORTS_JSON` (server-side allowlist of `{ contractAddress, commitment, deviceId?, evidenceId?, inspectorLabel? }`; never `NEXT_PUBLIC_*`)
- **Trust & Failure Boundaries:** Browser inputs never override the server allowlist or commitments; private witness/reading/salt fields are rejected (`400 PRIVATE_DATA_REJECTED`); missing Compact artifacts (`packages/privacy/dist/battery`), empty server allowlist, or unreachable Midnight indexer return `503` (`outcome: "unavailable"`, `verified: false`) without fabricating proofs.

---

## F. Cardano Warranty Escrow Integration (Member 1 Integration)
Implemented in [src/lib/cardano/server-service.ts](src/lib/cardano/server-service.ts), [src/lib/adapters/real-cardano-adapter.ts](src/lib/adapters/real-cardano-adapter.ts), and `src/app/api/cardano/*`:
- **Configuration (`NEXT_PUBLIC_ADAPTER_MODE=real`):**
  - `NEXT_PUBLIC_CARDANO_PROVIDER`: `"none"` (default, preserves `NotIntegratedError` boundary) | `"emulator"` (local Lucid Emulator with 3 funded role accounts) | `"preview"` | `"preprod"`.
  - `NEXT_PUBLIC_CARDANO_NETWORK`: `"preview"` or `"preprod"` (`mainnet` strictly rejected; must match `NEXT_PUBLIC_CARDANO_PROVIDER` when using `"preview"` or `"preprod"`).
  - Server-only secrets (NEVER `NEXT_PUBLIC_*`): `EVIDENCE_ADMIN_TOKEN`, `EVIDENCE_INTEGRATION_TOKEN`, `BLOCKFROST_PREVIEW_PROJECT_ID`, `BLOCKFROST_PREPROD_PROJECT_ID`.
- **Network & Explorer Rules:** Member 1's emulator transactions run in-process via `@trustnexus/cardano`; `isEmulator: true` disables public explorer links so local transactions are never presented as public blockchain transactions. Live `"preview"` or `"preprod"` mode signs unsigned CBOR via CIP-30 browser wallets and settles via `createBlockfrostSettlementHistory` when Blockfrost credentials are present.
- **Cross-Member Evidence Binding:** Funding verifies device existence, absence of `IDENTITY_CONFLICT` / `NON_COMPLIANT`, and at least one `VERIFIED` inspection in Member 2 before supplying `complianceStatus: "DOCUMENTED"` to `createWarrantyAdapter.fundWarranty()`. Claim submission stores private fault details off-chain (`/api/cardano/claims/private`), assigns claims (`/v1/claims/assignments`), submits Ed25519-signed claim evidence (`/v1/claims/evidence`), and resolves `getClaimEvidence()` server-side into `decideClaim()`.
