# TrueCircuit — Frontend Development Rules (`apps/web/DEV_RULES.md`)

## 1. Project Purpose
TrueCircuit is an independent electronics trust network built for **UniHack 2026**. It combines opaque digital device passports, independent technician-signed inspection evidence, and collateral-backed warranties on the **Cardano** blockchain (testnet only).

Note: `TrustNexus` was the temporary GitHub repository name used when requesting repo access (`https://github.com/CoinCeylon/TrustNexus`). All product branding and UI copy must always use **TrueCircuit**.

---

## 2. Member 3 Responsibilities
**Role:** Member 3 — Frontend & User Experience Developer  
**Assigned Module:** `apps/web/`

Member 3 owns:
- Next.js App Router frontend architecture, responsive layout, navigation, and role-oriented UI flows (Buyer, Retailer, Inspector)
- Frontend adapter abstractions (`EvidenceApiClient`, `ChainAdapter`) and deterministic mock implementations for independent UI development
- Temporary shared TypeScript definitions (`src/types/shared.temp.ts`) until Member 5 publishes `packages/shared/`
- Phase 4 frontend integration with Member 2's Evidence HTTP API, Member 1's Cardano Chain Adapter, and CIP-30 wallet signing

---

## 3. Workspace & Ownership Boundaries
All frontend files MUST remain strictly inside `apps/web/`.

**Outside Member 3 ownership (NEVER create, modify, or delete):**
- `contracts/cardano/` (Member 1)
- `packages/cardano/` (Member 1)
- `services/evidence/` (Member 2)
- `contracts/midnight/`, `packages/privacy/`, `tests/security/` (Member 4)
- `packages/shared/`, `docs/`, `scripts/`, `.github/` (Member 5)
- Root-level configuration: `package.json`, `package-lock.json`, `pnpm-workspace.yaml`, `README.md`, `LICENSE`, `.gitignore`, Git config, CI config (Member 5)

---

## 4. Frontend Architecture
- `src/app/` — App Router pages (`/`, `/passport`, `/passport/[deviceId]`, `/inspector`, `/retailer`, `/warranty/[warrantyId]`, `/claims`), layout, error boundaries
- `src/components/layout/` — `AppShell`, `TopNav`, `MockModeBanner`
- `src/components/ui/` — Reusable `Button`, `Card`, `StatusBadge`, `LoadingState`, `ErrorState`, `SimulatedNotice`
- `src/features/` — Domain-specific views (`passport/`, `inspection/`, `warranty/`, `claims/`, `wallet/`)
- `src/lib/config.ts` — Centralized environment validation and `NotIntegratedError`
- `src/lib/adapters/` — `EvidenceApiClient`, `ChainAdapter`, `MockEvidenceApiClient`, `MockChainAdapter`, and factory (`index.ts`)
- `src/lib/mock/fixtures.ts` — Deterministic synthetic fixtures (5 passports, 5 baseline inspection evidences, 1 private claim evidence, 2 warranties, 1 open claim)
- `src/lib/mock/mock-store.ts` — Shared browser-only mock state manager (`window.localStorage` key `"truecircuit.mock.state.v2"` with SSR-safe fallback) behind `MockEvidenceApiClient` and `MockChainAdapter`. Stores simulated devices, evidence, private claim intake evidence, warranties, claims, and optional demo clock override. Limitations: browser-local only (not authoritative, secure, or shared across users/browsers) and cleared via browser site data or the "Reset Simulated Data" action.
- `src/types/shared.temp.ts` — Temporary DTOs and status enums

**Strict Rule:** UI and feature components MUST consume `getEvidenceApiClient()` and `getChainAdapter()` from `src/lib/adapters/index.ts`. They MUST NOT import `src/lib/mock/*` directly.

---

## 5. Adapter Interfaces
1. `EvidenceApiClient` (maps to Member 2 HTTP API):
   - `createDevice(input)` → `POST /devices`
   - `createInspection(input)` → `POST /inspections`
   - `getDevice(deviceId)` → `GET /devices/:id`
   - `verifyEvidence(input)` → `POST /evidence/verify`
   - `submitClaimEvidence(input)` → `POST /claims/evidence`
   - `listDevices()` → Proposed frontend directory helper (confirm with M2/M5)
2. `ChainAdapter` (maps to Member 1 Cardano adapter):
   - `fundWarranty(input)`
   - `openClaim(input)`
   - `decideClaim(input)`
   - `refundWarranty(input)`
   - `getWarrantyState(warrantyId)`
   - `listWarranties()`, `listClaims()` → Proposed frontend directory helpers (confirm with M1/M5)

All proposed input/output DTOs in `src/lib/adapters/types.ts` are subject to confirmation with Members 1, 2, and 5 during integration.

---

## 6. Temporary Shared Types
Defined in `src/types/shared.temp.ts` per Section 06 of the project plan:
- `DevicePassport`, `InspectionEvidence`, `Warranty`, `Claim`, `TxResult`
- Fixed enums: `WarrantyState` (`ACTIVE | CLAIM_OPEN | PAID | REFUNDED`), `FindingStatus` (`supported | disputed | unknown`), `TxState` (`submitted | confirmed | failed`)
- **Proposed** enums (pending M2/M5 confirmation): `IdentityStatus` (`consistent | conflict | unknown`), `ComplianceStatus` (`not_verified | documented | non_compliant_flagged`), `ClaimStatus` (`OPEN | APPROVED | REJECTED | OVERDUE`)

Replace `src/types/shared.temp.ts` with imports from `packages/shared/` once Member 5 publishes official shared types.

---

## 7. Mock-Mode Requirements
Whenever `NEXT_PUBLIC_ADAPTER_MODE=mock` (default in Phases 1–3):
- Display the persistent banner across all routes:  
  `"MOCK MODE — Simulated inspection evidence and transactions. No real blockchain activity."`
- Clearly distinguish simulated inspection evidence, simulated verification results, simulated warranty funding, and simulated transaction confirmations.
- NEVER show real blockchain explorer links for fictional transaction hashes.
- NEVER claim that real funds are locked or paid.
- If `NEXT_PUBLIC_ADAPTER_MODE=real` before Phase 4 integration, `src/lib/config.ts` MUST throw `NotIntegratedError("Real adapter not integrated yet.")` and NEVER silently fall back to mock mode.

---

## 8. Privacy, Data & Security Rules
1. Store machine-readable timestamps as UTC milliseconds (`number`).
2. Store lovelace amounts as decimal strings (`string`, e.g., `"25000000"`).
3. Use lowercase hexadecimal strings for SHA-256 hashes, commitments, PKHs, and tx hashes.
4. Use opaque UUIDs for `deviceId` — **NEVER expose raw IMEI or serial numbers**.
5. **NEVER expose** private invoices, customer names, private diagnostic reports, or photos in public passport views.
6. **NEVER display** a blanket `"Verified Genuine"` badge.
7. Display inspection findings individually as `Supported`, `Disputed`, or `Unknown`, along with issuer, date, scope, and limitations.
8. Keep `identityStatus` separate from `complianceStatus`; display missing import records as `NOT VERIFIED` without classifying the device as illegal.
9. Never request or store wallet seed phrases or private keys.
10. Use Cardano testnet (`preprod`, `preview`, or local `devnet`) only — **NEVER mainnet**.
11. Do not implement real authentication/role enforcement in Phase 1; demo role navigation is not a security boundary.
12. Respect the competition's Apache 2.0 licensing requirement (root `LICENSE` managed by Member 5).

---

## 9. Environment Variables (`apps/web/.env.example`)
- `NEXT_PUBLIC_EVIDENCE_MODE` — `"mock"` (default independently of chain mode) or `"http"`
- `NEXT_PUBLIC_ADAPTER_MODE` — `"mock"` (default) or `"real"` (Cardano chain adapter mode)
- `EVIDENCE_API_UPSTREAM` — Server-only upstream URL for the `/api/evidence` Next.js proxy (default `http://127.0.0.1:3002`; restricted to HTTP/HTTPS on `localhost` or `127.0.0.1`; NEVER expose as `NEXT_PUBLIC_*`)
- `NEXT_PUBLIC_CARDANO_NETWORK` — `"preprod"` (default) or `"preview"` (`"mainnet"` rejected)
- `NEXT_PUBLIC_EXPLORER_BASE_URL` — Optional HTTPS testnet explorer URL on allowlisted host matching configured testnet (empty by default until confirmed)

Changing environment variables (`NEXT_PUBLIC_*` or `EVIDENCE_API_UPSTREAM`) requires restarting `next dev` or rebuilding. Keep `.env*` ignored in `.gitignore` while explicitly preserving `!.env.example`. Never store secrets in `NEXT_PUBLIC_*`.

### Storage & Token Boundaries (Phase 4B.1 Revision 2)
- Mock state uses `window.localStorage` key `"truecircuit.mock.state.v2"` and is strictly untouched/disabled when `NEXT_PUBLIC_EVIDENCE_MODE=http`.
- Member 2's Revision 2 backend persists public passports and inspection history in SQLite, eliminating any dependency on `sessionStorage` credential caches (retired keys are cleared via `clearDeprecatedHttpSessionCaches()`).
- Role-based demo bearer tokens (admin, retailer, inspector) MUST remain in React memory only for the current tab—never persist bearer tokens, raw device identifiers, or inspector private keys in `localStorage`, `sessionStorage`, cookies, URLs, logs, or error messages.

---

## 10. GitHub Restrictions
During standalone local development:
- Do NOT initialize a nested `.git` directory inside `apps/web/`.
- Do NOT run mutating Git/GitHub operations (`init`, `commit`, `push`, `pull`, `merge`, `branch`, `checkout`, `rebase`, PRs, remote edits, or renaming `TrustNexus`).
- Read-only inspection (`git status`, `git ls-remote`) is permitted when inspecting an existing repo.

---

## 11. Phase-by-Phase Development Workflow
- **Phase 1 (Current):** Environment setup, Next.js/Tailwind/TS foundation, layout, navigation, 7 initial routes, temporary shared types, adapter interfaces, synthetic fixtures, mock adapters, `DEV_RULES.md`.
- **Phase 2:** Buyer passport lookup, passport details interactions, inspection evidence display, and inspector evidence form (mock-backed).
- **Phase 3:** Retailer warranty funding UI, warranty details actions, claim management flows, and transaction status UI (mock-backed).
- **Phase 4:** Real Evidence API integration (M2), Cardano CIP-30 wallet connection, real `ChainAdapter` (M1), and confirmed testnet transactions.
- **Phase 5:** End-to-end testing, accessibility & error-handling polish, demo reset, GitHub integration with M5, and competition handoff.

---

## 12. Integration Dependencies & Approval Requirements
- **Member 1 (Cardano):** Confirm `ChainAdapter` DTOs, script/address refs, datum/redeemer fields, and testnet network (`preprod` vs `preview` vs `devnet`).
- **Member 2 (Evidence API):** Confirm HTTP routes, exact `IdentityStatus`/`ComplianceStatus` enums, canonical JSON commitment format, and `NEXT_PUBLIC_EVIDENCE_API_URL`.
- **Member 5 (Integration):** Publish official `packages/shared/` types, initialize shared repository/CI/root config, and coordinate monorepo integration.

**Explicit user approval is required before:** moving to the next phase, installing global tools or updating Node.js, deleting existing user files, modifying files outside `apps/web/`, changing Git/GitHub configuration, or changing project scope.
