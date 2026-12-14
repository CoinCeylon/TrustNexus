# TrueCircuit — Independent Electronics Trust Network

> **Verify what a seller claims. Back the promise with real collateral.**  
> **Team Vinmeen** • **University of Peradeniya** • **UniHack 2026 (CoinCeylon)**  
> **Official Repository:** [https://github.com/CoinCeylon/TrustNexus](https://github.com/CoinCeylon/TrustNexus)

TrueCircuit (repository name: **TrustNexus**) combines independent electronics inspections, opaque digital device passports, Ed25519-signed evidence, and Cardano collateral-backed warranty escrow with a Midnight zero-knowledge privacy module. Team testing confirmed end-to-end interactive browser workflows in Cardano emulator mode and live Midnight proof execution on a Midnight-equipped machine, alongside automated security and integration checks on the development host.

*(Submission Deadline: **14 December 2026, 12:00 Noon SLT**)*

---

## Demo Video

**Application demonstration:** Working and verified through team testing.

Demo video link coming shortly.

---

## Submission Status

| Component | Verification Status |
| --- | --- |
| Next.js Frontend (`apps/web`) | Working and Verified |
| Fastify Evidence API and SQLite (`src/`, `services/evidence/`) | Working and Verified |
| Ed25519 Signed Inspections | Verified |
| Digital Device Passports | Working and Verified |
| Cardano Plutus V3 Warranty Escrow (`contracts/cardano/`, `packages/cardano/`) | Verified on Local Emulator |
| Public Cardano Preview/Preprod Integration | Implemented — Live End-to-End Execution Unverified |
| Midnight Privacy Verification (`contracts/midnight/`, `packages/privacy/`) | Implemented and Team Verified |
| Clean Installation and Startup | Verified |
| Interactive Browser Testing | Team Verified |
| Application Demonstration | Working and Verified |

---

## Table of Contents

- [Demo Video](#demo-video)
- [Submission Status](#submission-status)
- [1. Project Overview](#1-project-overview)
- [2. Proposed Solution](#2-proposed-solution)
- [3. Key Features](#3-key-features)
- [4. Target Audience and Sri Lankan Use Cases](#4-target-audience-and-sri-lankan-use-cases)
- [5. How TrueCircuit Works](#5-how-truecircuit-works)
- [6. System Architecture](#6-system-architecture)
- [7. Technology Stack](#7-technology-stack)
- [8. Cardano Blockchain Integration](#8-cardano-blockchain-integration)
- [9. Midnight Blockchain Integration](#9-midnight-blockchain-integration)
- [10. Security, Privacy, and Demo-Grade Limitations](#10-security-privacy-and-demo-grade-limitations)
- [11. Adoption Brief, Viability, and Sustainability](#11-adoption-brief-viability-and-sustainability)
- [12. Repository Structure](#12-repository-structure)
- [13. Installation Prerequisites](#13-installation-prerequisites)
- [14. Quick Start — Recommended Judge Setup](#14-quick-start--recommended-judge-setup)
- [15. Environment Configuration](#15-environment-configuration)
- [16. Expected Application Status](#16-expected-application-status)
- [17. Judge Testing Guide (Step-by-Step)](#17-judge-testing-guide-step-by-step)
- [18. Safe Reset Guide (Starting With Clean Data)](#18-safe-reset-guide-starting-with-clean-data)
- [19. Automated Testing](#19-automated-testing)
- [20. Optional Public Cardano Testnet Setup](#20-optional-public-cardano-testnet-setup)
- [21. Optional Midnight Setup](#21-optional-midnight-setup)
- [22. Troubleshooting](#22-troubleshooting)
- [23. Current Limitations and Future Work](#23-current-limitations-and-future-work)
- [24. Team Contributions (Team Vinmeen)](#24-team-contributions-team-vinmeen)
- [25. License](#25-license)
- [26. Acknowledgements](#26-acknowledgements)

---

## 1. Project Overview

Buying new, refurbished, or second-hand electronics often exposes buyers to asymmetric information and unenforceable informal promises:

- **Uncertain authenticity and provenance:** Buyers cannot easily tell whether a device's reported condition or identity matches prior physical inspections.
- **Fragmented inspection records:** Paper repair slips, private shop logs, and screenshots are easy to alter, lose, or forge.
- **Difficulty verifying second-hand electronics:** P2P buyers and resellers lack a portable, independently signed pre-purchase history.
- **Unreliable seller warranty promises:** Informal store or marketplace warranties ("7-day checking warranty") carry little accountability once payment changes hands.
- **Limited dispute accountability:** When hardware faults appear, sellers and buyers argue without impartial technical adjudication or locked escrow guarantees.
- **Privacy exposure:** Sharing raw IMEIs, serial numbers, repair customer notes, or granular diagnostic readings publicly exposes sensitive consumer and seller information.

**How TrueCircuit addresses these issues:**  
TrueCircuit separates **physical inspection attestation**, **public device history projection**, **on-chain warranty collateral**, and **zero-knowledge eligibility verification** into clear, verifiable layers. At the same time, **a digital passport or QR code alone never proves physical authenticity**: it proves only what a specific approved inspector key signed about a synthetic or observed device record at a given timestamp, while compliance/import legality (`NOT_VERIFIED` by default) remains explicitly distinct.

---

## 2. Proposed Solution

TrueCircuit combines three core operational pillars plus an optional zero-knowledge privacy layer:

| Pillar | Purpose | Mechanism in TrueCircuit |
| --- | --- | --- |
| **VERIFY** | Independent, tamper-evident inspection reports | Approved inspectors sign canonical structured findings (`trustnexus.inspection.v1`) using **Ed25519** keys; any post-signing edit fails signature verification (`INVALID_SIGNATURE` / `TAMPERED`). |
| **TRUST** | Portable device passports separating supported, disputed, and unknown claims | Each registered device receives an opaque UUID **Device Passport** projecting dated findings (`GOOD`/`FAIR`/`POOR`), identity conflicts (`IDENTITY_CONFLICT`), and unknown legal compliance (`NOT_VERIFIED`) without exposing raw IMEIs or serials. |
| **GUARANTEE** | Collateral-backed warranty promises enforced by smart contract | Sellers lock **25 test ADA** (`25,000,000` lovelace) in an **Aiken Plutus V3** escrow on Cardano. Buyers open claims before expiry; independent adjudicators approve payout (`PAID`) or reject (`ACTIVE`); active expired collateral returns to the seller (`REFUNDED`). |

**Midnight Zero-Knowledge Privacy Layer (Optional):**  
For privacy-sensitive diagnostics (such as proving a battery reading is within `80%–100%`), TrueCircuit integrates a **Midnight Compact** smart contract (`battery.compact`) and server-side verification API (`/api/privacy/battery/verify`) so eligibility can be verified against a trusted commitment without disclosing the exact battery percentage, 32-byte salt, or prover witnesses.

---

## 3. Key Features

Verified against the repository codebase:

- **Device Passport Registration & Identity Protection:** `POST /v1/devices` creates opaque UUID passports while storing normalized IMEI/serial identifiers only as salted **HMAC-SHA256** digests (`409` duplicate prevention without disclosing existing passport IDs).
- **Independent Inspector Enrollment & Revocation:** Admin-only endpoints (`POST /v1/inspectors`, `POST /v1/inspectors/:id/revoke`) manage external Ed25519 SPKI keys or process-local demo keys.
- **Ed25519 Signed Inspection Reports & Verification:** `POST /v1/inspections`, `POST /v1/inspection-credentials`, and `POST /v1/evidence/verify` check canonical digests, signatures, duplicate payloads, and revoked issuer status (`VERIFIED`, `HASH_MISMATCH`, `INVALID_SIGNATURE`, `REVOKED_KEY`, `UNKNOWN_KEY`).
- **Privacy-Preserving Public Passport Lookup & QR Codes:** `/passport` and `/passport/[deviceId]` display structured inspection findings, live integrity re-verification, and scannable QR codes (`qrcode`) without private notes or raw device serials.
- **Cardano Collateral-Backed Warranty Funding (`/retailer`):** Enforces device existence, absence of `IDENTITY_CONFLICT` / `NON_COMPLIANT`, and at least one `VERIFIED` inspection in the Evidence API before locking **25 test ADA** via `@trustnexus/cardano`.
- **Buyer Warranty Claim Submission & Private Fault Isolation (`/claims`):** Buyers submit claims (`openClaim`) while sensitive `faultSummary` details stay off-chain and accessible via `/api/cardano/claims/private` only to the named adjudicator PKH (`403` otherwise).
- **Independent Adjudication (`APPROVE` / `REJECT`):** Adjudicators assign and sign `ClaimReportV1` commitments in the **Evidence Service** (`/v1/claims/assignments`, `/v1/claims/evidence`, `GET /v1/claims/:claimId/evidence/:evidenceId`), then submit Plutus V3 `Approve` (`PAID`) or `Reject` (`ACTIVE`) transactions via the **Cardano Warranty Escrow**.
- **Warranty Expiry & Seller Refunds (`/warranty/[warrantyId]`):** Sellers reclaim locked escrow collateral (`REFUNDED`) only after expiry while no claim is open.
- **Local Cardano Ledger Emulator & CIP-30 Wallet Support:** Full multi-actor Plutus V3 execution runs locally via Lucid Emulator (`NEXT_PUBLIC_CARDANO_PROVIDER=emulator`), alongside optional CIP-30 browser wallet inspection (`/api/cardano/wallet/inspect`) and Preview/Preprod tx submission flows.
- **Midnight Battery Eligibility Verification Implementation:** Server-side verifier route (`/api/privacy/battery/verify`) enforcing `BATTERY_POLICY_HASH`, server-only `MIDNIGHT_TRUSTED_REPORTS_JSON` allowlists, device/evidence binding, recursive private-field rejection (`400`), and honest `503` unavailable responses.
- **System Connection Health Panel (`/`):** Live health monitoring across Evidence API, Cardano Warranty Service, CIP-30 wallet, and Midnight Verifier, with strict isolation across `mock`, `emulator`, and public testnet modes.

---

## 4. Target Audience and Sri Lankan Use Cases

| Stakeholder | Value Provided | Practical Sri Lankan Context (Illustrative Scenarios) |
| --- | --- | --- |
| **First-Time & Everyday Buyers** | Structured pre-purchase inspection findings plus backed 25 tADA check-warranty guarantee. | Buying an imported or refurbished phone at a Colombo mall (e.g., Liberty Plaza / MC) and scanning its QR passport to confirm an independent lab inspected power, display, and model consistency. |
| **Second-Hand Consumers** | Portable history that stays verifiable after resale, plus honest `CONFLICT` / `NOT_VERIFIED` warnings. | Checking a seller's smartphone before an island-wide courier transfer or face-to-face meetup rather than trusting unverified chat screenshots. |
| **Retailers & Resellers** | Differentiates trustworthy sellers who back warranty claims with locked collateral. | Retailers offering backed warranty terms where reputable stores stand out from fly-by-night resellers. |
| **Independent Repair & Inspection Centers** | Monetizable trust role issuing Ed25519-signed technical reports without holding escrow funds. | Neighborhood repair shops or diagnostic labs in Kandy, Galle, Jaffna, or Colombo issuing portable signed condition reports. |
| **Refurbishers & Warranty Providers** | Auditable baseline condition commitments bound directly to warranty terms (`evidenceCommitment`). | Refurbishment teams proving baseline condition prior to sale to prevent fraudulent post-sale fault disputes. |
| **Online Electronics Marketplaces** | Embeddable passport verification API and smart-contract dispute lifecycle. | Classifieds or e-commerce listings linking verified TrueCircuit passport UUIDs alongside collateral-backed seller pledges. |

---

## 5. How TrueCircuit Works

1. **Register a device (`/inspector`):** Authorized retailer or inspector submits device model and private IMEI/serial; backend hashes the identifier with `DEVICE_IDENTIFIER_KEY_HEX` and issues an opaque UUID `passportId`.
2. **Create its digital passport:** Public passport (`GET /v1/devices/:passportId`) initializes with `complianceStatus: NOT_VERIFIED`.
3. **Enroll an independent inspector (`/inspector`):** Admin enrolls an inspector (external Ed25519 SPKI PEM or demo signer) and receives an inspector Bearer token.
4. **Submit signed inspection evidence (`/inspector`):** Inspector submits structured findings signed with Ed25519 (`evidenceHash` + `signatureBase64`).
5. **Verify the inspection:** Frontend/verifiers confirm `VERIFIED` integrity and issuer key trust (`POST /v1/evidence/verify`).
6. **View public device passport (`/passport/[deviceId]`):** Buyer reviews condition, checks, limitations, any identity conflicts, and optional Midnight battery eligibility status.
7. **Fund collateral-backed warranty (`/retailer`):** The **Web Application** verifies device eligibility in the **Evidence Service**, then locks **25 test ADA** in the **Cardano Warranty Escrow** (`ACTIVE`).
8. **Submit a buyer claim (`/claims`):** Before warranty expiry, the named buyer opens a claim (`CLAIM_OPEN`) and stores private fault details off-chain.
9. **Independent adjudicator review (`/claims`):** Only the named adjudicator PKH can retrieve private fault details (`/api/cardano/claims/private`) and bind signed `ClaimEvidenceExport` commitments through the **Evidence Service**.
10. **Approve or reject the claim (`/claims`):** `Approve` pays 25 test ADA to the buyer (`PAID`); `Reject` preserves collateral and returns the warranty to `ACTIVE`.
11. **Settle or refund expired collateral (`/warranty/[warrantyId]`):** If `ACTIVE` after `expiryMs`, the seller executes `Refund` (`REFUNDED`). **Important safeguard:** An unresolved `CLAIM_OPEN` warranty **blocks unilateral seller refunds** on-chain in the Aiken validator—even if the resolution deadline or expiry has passed—so sellers cannot wait out an open claim to reclaim buyer-protected collateral.

```mermaid
flowchart TD
    R["1. Retailer/Inspector Registers Device<br/>(Private IMEI/Serial -> Opaque UUID)"] --> I["2. Admin Enrolls Inspector<br/>(Ed25519 Key)"]
    I --> S["3. Inspector Submits Signed Report<br/>(VERIFIED in SQLite)"]
    S --> P["4. Buyer Reviews Public Passport<br/>(/passport/:deviceId + Optional Midnight Check)"]
    P --> F["5. Retailer Funds Warranty<br/>(25 tADA Locked -> ACTIVE)"]
    F -->|"No Fault Before Expiry"| EXP["6a. Warranty Expires Active"]
    EXP --> REF["7a. Seller Reclaims Collateral<br/>(REFUNDED)"]
    F -->|"Fault Reported Before Expiry"| CL["6b. Buyer Opens Claim<br/>(CLAIM_OPEN + Private Fault Stored Off-Chain)"]
    CL --> ADJ["7b. Named Adjudicator Reviews Private Fault<br/>& Signs ClaimEvidenceExport"]
    ADJ -->|"APPROVE"| PAY["8a. Buyer Paid 25 tADA & Token Burned<br/>(PAID)"]
    ADJ -->|"REJECT"| F
```

---

## 6. System Architecture

```mermaid
flowchart LR
    subgraph Users["Browser & Roles (Port 3000)"]
        B["Buyer / Public Verifier"]
        RET["Retailer"]
        INSP["Inspector / Adjudicator"]
        W["Optional CIP-30 Wallet"]
    end

    subgraph NextApp["apps/web — Next.js 16 Frontend & API Routes"]
        UI["UI Pages: /, /inspector, /passport, /retailer, /claims, /warranty"]
        EVProxy["/api/evidence/*<br/>(Restricted Proxy)"]
        CardanoAPI["/api/cardano/*<br/>(Server Adapter Bridge)"]
        MidnightAPI["/api/privacy/battery/verify<br/>(Allowlist & Binding Guard)"]
    end

    subgraph EvidenceSvc["Evidence Service (Port 3002)"]
        Fastify["Fastify v5 REST API<br/>(src/server.ts)"]
        CryptoM2["Ed25519 Verify +<br/>HMAC-SHA256 Identifier Index"]
        SQLite[("SQLite Database<br/>(data/evidence.sqlite)")]
    end

    subgraph CardanoModule["Cardano Warranty Escrow Module"]
        AdapterM1["@trustnexus/cardano<br/>(createWarrantyAdapter)"]
        Aiken["Aiken Plutus V3 Validator<br/>(contracts/cardano/plutus.json)"]
        Emulator["Local Lucid Emulator<br/>(VERIFIED IN DEMO)"]
        Preview["Optional Cardano Preview/Preprod<br/>(UNVERIFIED VIA FRONTEND)"]
    end

    subgraph MidnightModule["Midnight Privacy Module (Optional Local Runtime)"]
        PrivacyPkg["@trustnexus/privacy-demo<br/>& contracts/midnight/battery.compact"]
        MidnightNet["Midnight Proof Server (:6300),<br/>Indexer (:8088), Node (:9944)<br/>(When Configured Locally)"]
    end

    B & RET & INSP --> UI
    W -.-> UI
    UI --> EVProxy
    UI --> CardanoAPI
    UI --> MidnightAPI

    EVProxy --> Fastify
    CardanoAPI -->|"/v1/claims/* Assignment & Export"| Fastify
    Fastify --> CryptoM2 --> SQLite

    CardanoAPI --> AdapterM1 --> Aiken
    Aiken --> Emulator
    Aiken -.->|"Requires Blockfrost/Koios + Wallet"| Preview

    MidnightAPI -.->|"Returns HTTP 503 when artifacts/services missing"| PrivacyPkg
    PrivacyPkg -.-> MidnightNet
```

---

## 7. Technology Stack

All technologies and versions verified directly from repository manifests and contract configs:

| Layer | Technologies & Verified Versions |
| --- | --- |
| **Frontend** | Next.js `16.5.1` (Turbopack, App Router, Cache Components), React `19.3.1`, React DOM `19.3.1`, Tailwind CSS `4.3.3` (`@tailwindcss/turbopack`), `lucide-react` `^1.90.0`, `qrcode` `1.5.4` |
| **Backend API** | Fastify `^5.2.1`, Node.js `>= 22.13` recommended (tested on `v22.14.0`, `node:sqlite`), `tsx` `^4.19.2` |
| **Database** | Node built-in `node:sqlite` (`DatabaseSync`, persisted to local SQLite file via `EvidenceStore`) |
| **Languages** | TypeScript (`^5.7.2` root, `^5` frontend), Aiken `v1.1.24` (`aiken-lang/stdlib v3.1.0`, Plutus V3), Midnight Compact (`pragma language_version 0.29`, compiler `0.37.0`), ESM JavaScript |
| **Cryptography** | Ed25519 digital signatures (`node:crypto`), canonical SHA-256 JSON digests (`trustnexus.inspection.v1`, `trustnexus.claim-evidence.v1`, `trustnexus.midnight.battery.v1`), HMAC-SHA256 device identifier matching, 32-byte random salts, ZK proofs via Midnight Compact `persistentCommit` |
| **Cardano Tooling** | `@lucid-evolution/lucid` `0.8.9`, Lucid Emulator, CIP-30 browser wallet API, Blockfrost / Koios providers |
| **Midnight Tooling** | `@midnight-ntwrk/compact-runtime` `0.22.0`, `@midnightntwrk/midnight-js-*` `6.0.0`, `@midnightntwrk/testkit-js` `6.0.0`, Docker Compose (`midnight-node:2.1.101`, `indexer-standalone:4.4.101`, `proof-server:9.0.2`) |
| **Testing & Quality** | `tsc --noEmit`, ESLint `^10` (`eslint-config-next` `16.5.1`), `node --test` (`--experimental-strip-types`), `tsx --test` |

---

## 8. Cardano Blockchain Integration

### Smart Contract Design ([warranty.ak](contracts/cardano/validators/warranty.ak))
The TrueCircuit **Cardano Warranty Escrow** smart contract is authored in **Aiken `v1.1.24`** targeting **Plutus V3** (blueprint compiled in `contracts/cardano/plutus.json`). Key contract rules:
- **Fixed Collateral:** Every warranty locks **25 test ADA** (`25_000_000` lovelace) alongside a unique minted single-count **state token** derived from the seller's spent UTxO reference (`fundWarranty`).
- **Role Binding:** Seller, buyer, and adjudicator must have three distinct 28-byte payment key hashes (`sellerPkh`, `buyerPkh`, `inspectorPkh`).
- **Finite Claim Window (`OpenClaim`):** Only the bound buyer PKH can open a claim within a finite transaction validity interval ending at or before `expiry_ms`. The on-chain `claim_id` derives from the consumed state output, and `resolution_deadline_ms` is set using `max_resolution_window_ms = 604_800_000` (7 days).
- **Adjudicator Decisions (`Approve` / `Reject`):** Only the bound adjudicator PKH can decide an open claim:
  - **Approve:** Burns the state token, requires payment of exact 25 test ADA collateral to the bound buyer address, and writes a receipt containing `warrantyId`, `claimId`, and the **Evidence Service's** `claimEvidenceCommitment`.
  - **Reject:** Preserves the exact 25 test ADA collateral, state token, and warranty terms into a new `ACTIVE` output, allowing a subsequent claim before expiry.
- **Expiry Refund (`Refund`):** Only the bound seller PKH can reclaim locked collateral **after `expiry_ms` AND only while the warranty is `ACTIVE`** (not `CLAIM_OPEN`). State token is burned.
- **No Unchecked Settlement:** Neither seller nor buyer can bypass the adjudicator while a claim is open, and after `PAID` or `REFUNDED` burns the state token, duplicate payouts or double spends are structurally impossible.

### Cardano Warranty State Machine

```mermaid
stateDiagram-v2
    [*] --> ACTIVE : Fund (Seller signs, locks 25 tADA + mints state token)
    ACTIVE --> CLAIM_OPEN : OpenClaim (Buyer signs before expiry_ms)
    CLAIM_OPEN --> ACTIVE : Reject (Adjudicator signs; preserves 25 tADA + terms)
    CLAIM_OPEN --> PAID : Approve (Adjudicator signs; pays Buyer 25 tADA + burns token)
    ACTIVE --> REFUNDED : Refund (Seller signs at/after expiry_ms; returns 25 tADA + burns token)
    PAID --> [*]
    REFUNDED --> [*]
```

### Cardano Execution Modes

| Mode | Configuration | Ledger Behavior | Verification Status |
| --- | --- | --- | --- |
| **Mock Mode** | `NEXT_PUBLIC_ADAPTER_MODE=mock` | Synthetic browser-local fixtures for offline UI walkthroughs. | Passed automated mock tests (`apps/web test`). |
| **Local Cardano Emulator (Recommended for Judges)** | `NEXT_PUBLIC_ADAPTER_MODE=real`<br/>`NEXT_PUBLIC_CARDANO_PROVIDER=emulator` | Runs real Plutus V3 Aiken bytecode (`plutus.json`) via Lucid Emulator (`3` pre-funded role accounts: seller, buyer, adjudicator). Explorer links disabled (`isEmulator: true`). **Emulator transactions are local ledger receipts, not public blockchain confirmations.** | **Verified** (`4/4` `@trustnexus/cardano` tests, `CARDANO-02`, live Fastify + Next.js smoke tests). |
| **Public Preview / Preprod Testnet (Optional)** | `NEXT_PUBLIC_ADAPTER_MODE=real`<br/>`NEXT_PUBLIC_CARDANO_PROVIDER=preview` (or `preprod`) | Builds unsigned CBOR server-side for CIP-30 browser wallet signing (`signTx`), submits on testnet, and reads settlement history via Blockfrost/Koios. Mainnet is blocked. | **Implemented — Live End-to-End Execution Unverified** through the integrated Web Application (no live public testnet tx evidence verified through the integrated UI; standalone Cardano CLI runs are documented in [contracts/cardano/README.md](contracts/cardano/README.md)). |

---

## 9. Midnight Blockchain Integration

### Privacy Rationale & Circuit Policy ([battery.compact](contracts/midnight/battery.compact))
When inspecting electronics—such as testing smartphone battery health—publishing exact numerical diagnostics on public ledgers or passports exposes proprietary grading or consumer usage data. A zero-knowledge proof allows an inspector or owner to prove *"my committed battery reading satisfies `80% <= reading <= 100%`"* **without revealing the exact reading (`84%`, `97%`, etc.), salt, or private witnesses**.

- **Policy ID:** `trustnexus.midnight.battery.v1:80<=percentage<=100`
- **Policy Hash (`BATTERY_POLICY_HASH`):** `498ea5d08b4993fba880dc5206d187ffa97817a57a608876d1b998c9a09959f9`
- **Contract Circuit:** `proveEligibility(reading: Uint<8>, salt: Bytes<32>)` checks `persistentCommit<Uint<8>>(reading, salt) == reportCommitment` and `reading >= 80 && reading <= 100` before setting ledger state `eligibilityProven = true`.
- **Server Verification Integration:**
  - Endpoint: `GET / POST /api/privacy/battery/verify` implemented in [midnight-battery.ts](apps/web/src/lib/privacy/midnight-battery.ts).
  - **Trusted Deployment Allowlist:** Commitments (`64`-hex) and authorized deployments are resolved strictly server-side from `MIDNIGHT_TRUSTED_REPORTS_JSON`; browser-supplied contract addresses not on the server allowlist or mismatched commitments are rejected.
  - **Device & Report Binding:** Supports binding trusted deployments to specific `deviceId` (UUID) and `evidenceId`, rejecting omitted or mismatched bindings (`DEVICE_DEPLOYMENT_MISMATCH` / `INSPECTION_REPORT_MISMATCH`).
  - **Private Field Rejection:** Requests containing `batteryPercent`, `batteryReading`, `reading`, `salt`, `saltHex`, `witness`, `witnesses`, `privateState`, `seed`, `mnemonic`, `privateKey`, or `walletSecret` (top-level or nested) fail closed with HTTP `400 PRIVATE_DATA_REJECTED`.

### Midnight Privacy Integration
The Midnight Compact contract (`contracts/midnight/battery.compact`), `@trustnexus/privacy-demo` privacy adapter, Next.js `/api/privacy/battery/verify` endpoint, Passport UI verification card, and security tests are implemented and integrated, with live Midnight proof execution verified by a team member on a Midnight-equipped host.

At the same time, runtime availability varies by individual development machine: when an individual developer or judge runs TrueCircuit without the optional local Midnight runtime infrastructure, compiled artifacts, and trusted deployment configuration (detailed in [Section 21 — Optional Midnight Setup](#21-optional-midnight-setup)), `/api/privacy/battery/verify` safely reports HTTP `503` (`unavailable`) without fabricating proofs.

**Core Independence:** TrueCircuit never fabricates Midnight proof references or successes—while missing local services leave the optional Midnight panel unavailable on standard hosts, **device passports, Evidence API verification, and Cardano warranty escrow continue operating independently without Midnight**.

---

## 10. Security, Privacy, and Demo-Grade Limitations

### On-Chain vs. Off-Chain Data Boundary

| Data Category | Stored Off-Chain (SQLite / Server Memory) | Placed On-Chain / Public Responses |
| --- | --- | --- |
| **Raw Device IMEI / Serial** | Normalized and hashed with server HMAC key (`DEVICE_IDENTIFIER_KEY_HEX`) | **Never published**; represented only by opaque `passportId` UUID |
| **Inspection Findings & Notes** | Full signed inspection envelope in SQLite; free-text notes omitted from public history | Public passport projects structured condition/checks/limitations + `VERIFIED` status |
| **Warranty Claim Fault Summary** | Private `faultSummary` stored in Next.js server memory (`claimMeta`) and checked against named adjudicator PKH | Only `claimEvidenceCommitment` (SHA-256 hex digest) + `claimId` receipt stored on Cardano |
| **Midnight Battery Reading & Salt** | Private witness inputs stay strictly client/prover-side; rejected (`400`) if posted to verify endpoint | Sealed `reportCommitment` & boolean `eligibilityProven` flag |
| **Role Tokens & Keys** | Server env (`EVIDENCE_ADMIN_TOKEN`, `EVIDENCE_INTEGRATION_TOKEN`, `BLOCKFROST_*`) & in-memory UI input | **Never stored in `NEXT_PUBLIC_*` variables or returned by `/api/*`** |

### Implemented Security Controls
- **Ed25519 Signature Verification:** Canonical byte framing (`trustnexus.inspection.v1` and `trustnexus.claim-evidence.v1`) verified server-side.
- **Role-Based API Guards:** `/api/evidence/*` restricts browser access to a strict route allowlist, blocks `/v1/claims/*` and `/v1/inspectors/:id/revoke` from browsers (`403`), caps body size (`32 KiB`), disables redirects (`redirect: "error"`), and never injects server secrets automatically.
- **Mode & Mainnet Isolation:** `NEXT_PUBLIC_CARDANO_NETWORK=mainnet` and `NEXT_PUBLIC_CARDANO_PROVIDER=mainnet` throw `ConfigurationError`. Mismatching `preview` provider with `preprod` network is rejected. HTTP/Real mode never falls back silently to mock fixtures.
- **Honest Unavailable Handling:** When Midnight artifacts/services or Evidence backends are offline, UI cards clearly show unavailable states without fake transactions or proofs.

### Confirmed Demo-Grade Security Limitations
To keep judge evaluation transparent, note the exact boundaries of the current prototype:
- **Client-Supplied PKHs Are Role Checks, Not Authenticated Ownership:** Routes such as `POST /api/cardano/claims/private`, `/api/cardano/warranties/fund`, `/api/cardano/claims/open`, and `/api/cardano/claims/decide` verify that a client-supplied `actorPkh` matches the warranty's `inspectorPkh`, `sellerPkh`, or `buyerPkh`. In this demo architecture, an HTTP caller supplying the adjudicator's 56-hex PKH is not cryptographically challenged to sign a session challenge proving key ownership (whereas on Cardano Preview/Preprod, on-chain UTxO spending/deciding still requires CIP-30 witness signatures verified by the Plutus V3 validator).
- **Emulator Mode Role Selection & Clock Advancement:** Local emulator mode signs transactions automatically on the server using the three generated emulator role wallets (`seller`, `buyer`, `adjudicator`) and exposes `POST /api/cardano/emulator/advance` as a development-only time-advancement endpoint.
- **Server-Side Admin Credentials:** Integrated `/api/cardano/claims/decide` workflows use server-configured `EVIDENCE_ADMIN_TOKEN` and `EVIDENCE_INTEGRATION_TOKEN` to automate **Evidence Service** claim assignments and evidence exports in the local demo.

> **Security Warning:** The recommended emulator setup is intended for local demonstration and testing only. Use synthetic data and do not expose it to the public internet. Production deployment requires additional authentication, authorization, credential management and infrastructure hardening.

---

## 11. Adoption Brief, Viability, and Sustainability

### Who uses TrueCircuit?
- **Everyday Electronics Buyers:** Verify pre-purchase inspection findings and check-warranty backing before paying.
- **Second-Hand Device Consumers:** Carry verifiable condition history across P2P and marketplace resales instead of relying on screenshots or verbal assurances.
- **Retailers and Resellers:** Back store warranties with transparent escrow collateral, differentiating reputable shops from unverified sellers.
- **Independent Inspection and Repair Centers:** Issue Ed25519-signed technical diagnostics that buyers can independently verify without acting as escrow custodians.
- **Refurbishment Businesses:** Anchor baseline device condition commitments before sale to reduce dishonest post-sale fault claims.
- **Online Electronics Marketplaces:** Integrate verifiable device passports and backed warranty status directly into second-hand and refurbished listings.

### Who could pay for TrueCircuit? *(Proposed Revenue Models — Not Implemented)*
The following commercial models represent proposed sustainability mechanisms rather than currently implemented billing features:
- **Retailer Subscriptions:** Tiered monthly plans for electronics shops managing active warranty escrows, dashboard analytics, and batch passport onboarding.
- **Inspection Verification Service Fees:** Small per-certification fees paid by partner inspection labs or sellers issuing certified passports.
- **Marketplace API Integration Fees:** Usage-based REST/webhook access for classifieds and e-commerce platforms querying device verification status.
- **Warranty Management Services:** Managed escrow tooling and adjudication coordination services for refurbishers and regional warranty providers.

### Why is blockchain necessary?
- **Why Cardano:** A centralized database alone lets a seller or platform alter warranty terms, delay payouts, or reclaim promises arbitrarily. Cardano's **Aiken Plutus V3** contract enforces **fixed 25 tADA collateral locking**, **independent adjudicator-only claim settlement**, **open-claim locks blocking premature seller refunds**, and **transparent on-chain settlement receipts** (`PAID` / `REFUNDED`).
- **Why Midnight:** Public ledgers should not leak sensitive customer diagnostics or shop-proprietary grading scores. Midnight's Compact circuit model proves policy compliance (e.g., `80%–100%` battery threshold) without disclosing raw readings or salts. Live Midnight proof execution has been verified by a team member on a Midnight-equipped environment, while runtime availability on an individual machine depends on having the optional local Midnight services configured.

### Why could TrueCircuit still operate after one year?
- **Incremental Adoption Strategy:** Starts immediately with electronics retailers and independent inspection centers issuing opaque digital passports and check-warranties through standard web browsers, then expands into P2P resale verification and automated marketplace integrations.
- **Marketplace Embedding:** Integrating classifieds and e-commerce marketplaces connects buyer verification seamlessly across second-hand and refurbished transactions.
- **Sustainable Proposed Revenue:** Per-inspection fees, retailer subscriptions, marketplace API licensing, and managed warranty services align revenue directly with transaction volume rather than one-off grants.
- **Operational & Scaling Path:** Long-term operation requires maintained inspector onboarding and key-revocation governance, production security hardening (authenticated sessions and KMS/HSM signing), managed PostgreSQL and Cardano indexing (Blockfrost/Ogmios), and dedicated Midnight proof-server hosting as transaction volume grows.

### Alignment With UniHack 2026 Judging Criteria
- **Viability and Adoption (30%):** Grounded in everyday Sri Lankan retail and second-hand electronics trade with clear target users, beneficiaries, proposed payment models, and phased adoption.
- **Technical Execution (25%):** Clean separation across Next.js **Web Application**, Fastify + SQLite **Evidence Service**, Aiken Plutus V3 **Cardano Warranty Escrow**, and Midnight Compact **Privacy Module**, backed by automated security/integration checks and team testing.
- **Pitch and Demo (25%):** Self-contained local Cardano emulator judge setup (`127.0.0.1:3002` + `127.0.0.1:3000`) demonstrating signed inspections, private fault isolation, claim disputes, expiry locks, payouts, refunds, and service health transparency.
- **Innovation (20%):** Pairs verifiable off-chain physical diagnostics with on-chain UTxO state-token collateral rules (preventing premature seller refunds on open claims) and zero-knowledge battery eligibility verification via Midnight.

---

## 12. Repository Structure

```text
TrustNexus/
├── apps/
│   └── web/                          # Web Application: Next.js 16 Frontend & API Routes
│       ├── .env.example              # Safe environment variable template
│       ├── INTEGRATION_HANDOFF.md    # Frontend proxy, Cardano escrow & Midnight privacy reference
│       ├── src/
│       │   ├── app/                  # App Router pages (/, /inspector, /passport, /retailer, /claims, /warranty)
│       │   │   └── api/
│       │   │       ├── cardano/      # Cardano Warranty Escrow API routes (status, fund, open, decide, refund, emulator)
│       │   │       ├── evidence/     # Restricted Evidence Service HTTP proxy (/api/evidence/[...slug])
│       │   │       └── privacy/      # Midnight Privacy Module verification endpoint (/api/privacy/battery/verify)
│       │   ├── components/           # Shared layout, navigation, health status & tx lifecycle UI
│       │   ├── features/             # Domain views (inspection, passport, warranty, claims, wallet)
│       │   ├── lib/
│       │   │   ├── adapters/         # Mock/HTTP Evidence clients, RealCardanoChainAdapter, factory
│       │   │   ├── cardano/          # Server-side Cardano bridge, SSR loader, API helpers
│       │   │   ├── privacy/          # Server/client Midnight verifier integration
│       │   │   └── config.ts         # Mode, network & safety validation
│       │   └── types/                # Frontend DTO types
│       └── tests/                    # Frontend Integration Suite, Midnight & Cardano checkpoints
├── contracts/
│   ├── cardano/                      # Cardano Warranty Escrow: Aiken Plutus V3 validator (warranty.ak, plutus.json)
│   └── midnight/                     # Midnight Privacy Module: Compact battery circuit (battery.compact)
├── docs/                             # Evidence scope, review, Cardano claim evidence & security test reports
├── fixtures/                         # Shared synthetic inspection & claim test vectors
├── packages/
│   ├── cardano/                      # Cardano Warranty Escrow SDK (@trustnexus/cardano), demos & tests
│   └── privacy/                      # Midnight Privacy Module adapter (@trustnexus/privacy-demo), compose.yml & demo
├── services/
│   └── evidence/                     # Evidence Service domain logic, Ed25519/claim digests & SQLite layer
├── src/
│   ├── evidence.ts                   # Device Identity & EvidenceStore business logic + SQLite persistence
│   └── server.ts                     # Evidence Service Fastify HTTP server (defaults to PORT=3002)
├── test/                             # Evidence Service unit & HTTP API test suites
├── tests/
│   └── security/                     # Security and Verification suites (evidence, midnight-privacy, mode-isolation)
├── FINAL_ALL_MEMBERS_INTEGRATION_REPORT.md
├── MEMBER_4_INTEGRATION_REPORT.md
├── package.json
└── README.md
```

*(Excluded from Git via `.gitignore`: `node_modules/`, `apps/web/.next/`, `data/`, `*.sqlite*`, `.env.local`.)*

---

## 13. Installation Prerequisites

### Mandatory Prerequisites (For Recommended Judge Setup: Evidence API + Local Cardano Emulator)
- **Git:** `2.x`+ (verified on `2.47.1`)
- **Node.js:** **`>= 22.13`** recommended for `node:sqlite` + `@trustnexus/cardano` compatibility (actual tested version: **`v22.14.0`**; `packages/cardano` declares `>=22`, `node:sqlite` requires `>=22.5` and runs unflagged in `>=22.13`). Not every newer Node version above `v22.14.0` has been tested.
- **npm:** `10.x`+ (verified on **`10.9.2`**)
- **OS:** Windows 10/11 (PowerShell 5.1 / 7+), macOS, or Linux

**Not required for Recommended Judge Setup:** Docker, Compact compiler, Blockfrost API keys, testnet ADA, or a CIP-30 browser wallet extension.

### Optional Prerequisites (Only for Optional Live Networks)
- **Public Cardano Preview/Preprod Testnet:** CIP-30 browser wallet (e.g., Eternl/Lace set to Preview) funded with faucet tADA + optional Preview `BLOCKFROST_PREVIEW_PROJECT_ID`.
- **Live Midnight Devnet Proofs:** Node.js `22.22+` / `24.x` (`22.x || 24.x` per `packages/privacy/package.json`), Docker & Docker Compose, and Compact compiler `0.37.0` (on Linux/macOS/WSL Ubuntu).

---

## 14. Quick Start — Recommended Judge Setup

This runs the **Evidence Service** (`http://127.0.0.1:3002` with SQLite persistence), **Cardano Warranty Escrow** local Plutus V3 emulator, **Web Application** (`http://127.0.0.1:3000`), and **Midnight Privacy Module** health check—no external credentials required.

> **Important Working-Directory Note:** Do not assume every new terminal starts inside the repository parent directory. Always navigate explicitly into your actual cloned `TrustNexus` folder (replace the example path `C:\path\to\TrustNexus` or `/path/to/TrustNexus` below with your own cloned directory).

### Step 1: Clone & Install Core Dependencies

#### Windows PowerShell
*(Use `npm.cmd` in Windows PowerShell if execution policy blocks `npm.ps1`.)*
```powershell
git clone https://github.com/CoinCeylon/TrustNexus.git "C:\path\to\TrustNexus"
Set-Location "C:\path\to\TrustNexus"

npm.cmd ci
npm.cmd --prefix packages/cardano ci
npm.cmd --prefix apps/web ci
```

#### macOS / Linux (`bash` / `zsh`)
```bash
git clone https://github.com/CoinCeylon/TrustNexus.git "/path/to/TrustNexus"
cd "/path/to/TrustNexus"

npm ci
npm --prefix packages/cardano ci
npm --prefix apps/web ci
```

*(Note: `npm --prefix packages/privacy ci` is **optional** and **not** required for the core judge emulator walkthrough; run it only if setting up live Midnight devnet Docker containers.)*

### Step 2: Create Frontend Environment File (`apps/web/.env.local`)

Run from your cloned repository root (`TrustNexus`) to create `apps/web/.env.local` with **synthetic local demonstration tokens** matching Step 3. **Never reuse these demo tokens in production or expose `EVIDENCE_*` credentials in `NEXT_PUBLIC_*`.**

#### Windows PowerShell
```powershell
Set-Location "C:\path\to\TrustNexus"
@'
NEXT_PUBLIC_EVIDENCE_MODE=http
NEXT_PUBLIC_ADAPTER_MODE=real
NEXT_PUBLIC_CARDANO_PROVIDER=emulator
NEXT_PUBLIC_CARDANO_NETWORK=preview
EVIDENCE_API_UPSTREAM=http://127.0.0.1:3002
EVIDENCE_ADMIN_TOKEN=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
EVIDENCE_INTEGRATION_TOKEN=cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc
MIDNIGHT_INDEXER_URL=http://127.0.0.1:8088/api/v4/graphql
MIDNIGHT_INDEXER_WS_URL=ws://127.0.0.1:8088/api/v4/graphql/ws
MIDNIGHT_TRUSTED_REPORTS_JSON=[]
'@ | Set-Content -Path "apps\web\.env.local" -Encoding UTF8
```

#### macOS / Linux
```bash
cd "/path/to/TrustNexus"
cat <<'EOF' > apps/web/.env.local
NEXT_PUBLIC_EVIDENCE_MODE=http
NEXT_PUBLIC_ADAPTER_MODE=real
NEXT_PUBLIC_CARDANO_PROVIDER=emulator
NEXT_PUBLIC_CARDANO_NETWORK=preview
EVIDENCE_API_UPSTREAM=http://127.0.0.1:3002
EVIDENCE_ADMIN_TOKEN=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
EVIDENCE_INTEGRATION_TOKEN=cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc
MIDNIGHT_INDEXER_URL=http://127.0.0.1:8088/api/v4/graphql
MIDNIGHT_INDEXER_WS_URL=ws://127.0.0.1:8088/api/v4/graphql/ws
MIDNIGHT_TRUSTED_REPORTS_JSON=[]
EOF
```

### Step 3: Start Terminal 1 — Evidence Service (`http://127.0.0.1:3002`)

#### Windows PowerShell
```powershell
Set-Location "C:\path\to\TrustNexus"
$env:DEVICE_IDENTIFIER_KEY_HEX  = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
$env:EVIDENCE_ADMIN_TOKEN       = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
$env:EVIDENCE_RETAILER_TOKEN    = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
$env:EVIDENCE_INTEGRATION_TOKEN = "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
$env:EVIDENCE_DB_PATH           = "data\evidence.sqlite"
$env:PORT                       = "3002"
$env:HOST                       = "127.0.0.1"
npm.cmd start
```

#### macOS / Linux
```bash
cd "/path/to/TrustNexus"
export DEVICE_IDENTIFIER_KEY_HEX="0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
export EVIDENCE_ADMIN_TOKEN="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
export EVIDENCE_RETAILER_TOKEN="bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
export EVIDENCE_INTEGRATION_TOKEN="cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
export EVIDENCE_DB_PATH="data/evidence.sqlite"
export PORT="3002"
export HOST="127.0.0.1"
npm start
```

Wait until Terminal 1 prints: `Evidence API ready on http://127.0.0.1:3002`.

### Step 4: Start Terminal 2 — Web Application (`http://127.0.0.1:3000`)

Bind Next.js explicitly to loopback (`-H 127.0.0.1`) so demo endpoints remain local-only alongside the `127.0.0.1:3002` backend:

#### Windows PowerShell
```powershell
Set-Location "C:\path\to\TrustNexus\apps\web"
npm.cmd run dev -- -H 127.0.0.1
```

#### macOS / Linux
```bash
cd "/path/to/TrustNexus/apps/web"
npm run dev -- -H 127.0.0.1
```

### Step 5: Open & Check System Health

1. Open **[http://127.0.0.1:3000](http://127.0.0.1:3000)** in your browser.
2. In the **System Connection Status** panel, click **Check Health**.

---

## 15. Environment Configuration

> **Security Warning:** All `NEXT_PUBLIC_*` variables are bundled into browser JavaScript. **Never** place `DEVICE_IDENTIFIER_KEY_HEX`, `EVIDENCE_ADMIN_TOKEN`, `EVIDENCE_RETAILER_TOKEN`, `EVIDENCE_INTEGRATION_TOKEN`, Blockfrost keys, or wallet seeds into `NEXT_PUBLIC_*`. All example keys/tokens (`0123...`, `aaaa...`, `bbbb...`, `cccc...`) are **synthetic local demonstration values**—never reuse them in production. Both `apps/web/.env.local` and `data/*.sqlite*` are excluded by `.gitignore` and must never be committed.

### Backend Variables (Evidence Service — `src/server.ts`)

| Variable | Required | Description | Example Local Value |
| --- | --- | --- | --- |
| `DEVICE_IDENTIFIER_KEY_HEX` | Yes | 64-hex (32-byte) HMAC secret for private IMEI/serial hashing. Reuse with same SQLite DB. | 64 hex chars |
| `EVIDENCE_ADMIN_TOKEN` | Yes | 64-hex Bearer token authorizing inspector enrollment, revocation, and claim assignments. Must match frontend `EVIDENCE_ADMIN_TOKEN`. | `aaaa...` (64 hex chars) |
| `EVIDENCE_RETAILER_TOKEN` | Yes | 64-hex Bearer token authorizing device registration in the Inspector console. | `bbbb...` (64 hex chars) |
| `EVIDENCE_INTEGRATION_TOKEN` | Recommended | 64-hex Bearer token authorizing `/v1/claims/:claimId/evidence/:evidenceId` exports. Must match frontend `EVIDENCE_INTEGRATION_TOKEN`. | `cccc...` (64 hex chars) |
| `EVIDENCE_DB_PATH` | No (default `data/evidence.sqlite`) | SQLite file path. Created automatically if parent dir exists or via startup command. | `data\evidence.sqlite` |
| `PORT` / `HOST` | No (defaults `3002` / `127.0.0.1`) | Backend listen port and host. | `3002` / `127.0.0.1` |

### Frontend Variables (`apps/web/.env.local`, see [apps/web/.env.example](apps/web/.env.example))

| Variable | Scope | Value for Emulator Judge Setup |
| --- | --- | --- |
| `NEXT_PUBLIC_EVIDENCE_MODE` | Public | `http` |
| `NEXT_PUBLIC_ADAPTER_MODE` | Public | `real` |
| `NEXT_PUBLIC_CARDANO_PROVIDER` | Public | `emulator` |
| `NEXT_PUBLIC_CARDANO_NETWORK` | Public | `preview` |
| `EVIDENCE_API_UPSTREAM` | Server-only | `http://127.0.0.1:3002` (restricted to `localhost` / `127.0.0.1`) |
| `EVIDENCE_ADMIN_TOKEN` | Server-only | Must match backend `EVIDENCE_ADMIN_TOKEN` |
| `EVIDENCE_INTEGRATION_TOKEN` | Server-only | Must match backend `EVIDENCE_INTEGRATION_TOKEN` |
| `BLOCKFROST_PREVIEW_PROJECT_ID` | Server-only | Leave blank in emulator mode |
| `MIDNIGHT_INDEXER_URL` | Server-only | `http://127.0.0.1:8088/api/v4/graphql` |
| `MIDNIGHT_INDEXER_WS_URL` | Server-only | `ws://127.0.0.1:8088/api/v4/graphql/ws` |
| `MIDNIGHT_TRUSTED_REPORTS_JSON` | Server-only | `[]` |

### Generating Custom Local Keys & Tokens (Optional)
If generating fresh keys instead of the fixed local walkthrough tokens above:
```bash
node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"
```

---

## 16. Expected Application Status

After completing Section 14 and clicking **Check Health** on **[http://127.0.0.1:3000](http://127.0.0.1:3000)**:

| Panel Service Card | Expected Status | Explanation |
| --- | --- | --- |
| **Evidence Service** | **Healthy** (`SIMULATED`) | Next.js `/api/evidence/health` reached Fastify on `127.0.0.1:3002`. |
| **Cardano Warranty Service** | **Emulator Active** | Local Lucid Emulator running Plutus V3 validator (`preview` network config, `64`-char Policy ID shown). |
| **CIP-30 Browser Wallet** | **Unavailable** (or Detected if extension installed) | Browser wallet extension is **not required** in local emulator mode; emulator actor PKHs are pre-populated automatically. |
| **Midnight Privacy Verifier** | **Unavailable** | Honest `503` report because Compact artifacts (`packages/privacy/dist/battery`) and Docker Midnight devnet services are not running. **Does not block any Evidence or Cardano workflow.** |

---

## 17. Judge Testing Guide (Step-by-Step)

Use the synthetic values below (matching Section 14 tokens) to walk through every workflow from start to settlement. Keep the **Passport UUID** printed in **Test B** handy—or open two devices to run both Payout (**Test H**) and Refund (**Test I**).

### Test A — System Health (`/`)
1. Open **[http://127.0.0.1:3000](http://127.0.0.1:3000)**.
2. Click **Check Health** inside **System Connection Status**.
3. **Expected:** **Evidence Service** shows healthy, **Cardano Warranty Service** shows `Emulator Active`, and **Midnight Privacy Verifier** reports `Unavailable`.

### Test B — Device Registration (`/inspector`)
1. Click **Inspector** in the top navigation bar (`/inspector`).
2. Under **1. Demo Role Authorization**, paste the Retailer Token:
   `bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb`
   into **Device Registration Token (Retailer or Inspector)**.
3. Under **2. Register Device or Retrieve Public Passport**:
   - **Device Model:** `Fictional NovaPhone X5`
   - **Identifier Type:** `SERIAL`
   - **Identifier Value:** `TC-JUDGE-DEMO-001`
   - Click **Register Device**.
4. **Expected:** A new opaque UUID (`passportId`) is created and shown (copy this UUID). If you try registering `TC-JUDGE-DEMO-001` again, the backend returns a `409` duplicate error without leaking the passport ID.

### Test C — Signed Inspection & Credential Verification (`/inspector`)
1. Still on `/inspector`, expand **Admin Enrollment** inside section 1:
   - **Admin Bearer Token:** `aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa`
   - **Inspector Lab Name:** `Fictional Colombo Bench Lab`
   - Keep **Optional Ed25519 SPKI Public PEM** blank to use a process-local demo Ed25519 signer (and leave **Also use for device registration** checked).
   - Click **Enroll Inspector**.
2. Under **Issue Inspection Credential** (for the registered `passportId`):
   - Keep defaults (e.g., `CONSISTENT`, `GOOD`) and enter synthetic non-sensitive notes (`Bench check passed on display and power rail.`).
   - Click **Review Submission** -> **Submit Inspection**.
3. **Expected:** Banner displays **Simulated Inspection Credential Issued**. Click **Verify Signed Credential** to confirm **`VERIFIED`**, then click **Open Buyer Passport** (navigates to `/passport/<passportId>`).

### Test D — Public Passport & Privacy Check (`/passport/<passportId>`)
1. On `/passport/<passportId>` (or look up the copied UUID at **[http://127.0.0.1:3000/passport](http://127.0.0.1:3000/passport)**):
2. Confirm the public inspection history shows structured findings (`GOOD`, checks, limitations) and click **Re-verify Evidence Integrity** (`VERIFIED`).
3. **Privacy verification:** Confirm that neither the raw serial (`TC-JUDGE-DEMO-001`) nor your free-text inspection notes appear anywhere in the public passport view. Compliance explicitly shows `NOT_VERIFIED`.

### Test E — Fund Collateral-Backed Warranty (`/retailer`)
*(Note: Each device permits at most one warranty. Uninspected devices are blocked from funding.)*
1. Click **Retailer** in the navigation bar (`/retailer`).
2. Look up or select your registered `passportId` (verify it shows eligible after Test C).
3. Observe pre-filled **Cardano Emulator** Seller, Buyer, and Adjudicator PKHs (you may leave them unchanged).
4. Click **Fund warranty**, review the `25 test ADA` summary, and click **Confirm & Lock 25 Test ADA**.
5. **Expected:** Warranty transitions to **`ACTIVE`** with a **Cardano Emulator** badge, confirmed local tx hash, and disabled public explorer link (`Explorer links are disabled for local Cardano emulator transactions`).

### Test F — Open Buyer Warranty Claim (`/claims`)
1. Click **Claims** in the navigation bar (`/claims`).
2. Ensure the **Buyer: open a claim** tab is active.
3. Select the `ACTIVE` warranty, select the baseline inspection report, keep **Emulator Buyer Wallet (PKH)** set to the Buyer role, choose Fault Code `POWER_FAILURE`, and enter a private fault description (e.g., `Synthetic mainboard power rail failure after 48h test.`).
4. Click **Review Claim** -> **Confirm & Open Claim**.
5. **Expected:** Warranty transitions to **`CLAIM_OPEN`** (`1` badge appears on **Inspector: decide**).

### Test G — Claim Rejection (`/claims` -> `Inspector: decide`)
1. Switch to the **Inspector: decide** tab.
2. Select the open claim. Notice that selecting an unauthorized role (e.g., Seller PKH) cannot view the private fault report, whereas the **Adjudicator** role can load it.
3. Keep **Connected Adjudicator PKH** set to **Adjudicator**, enter a decision reason (`Diagnostic check incomplete; resubmit report.`), select **Reject Claim**, and click **Confirm Decision**.
4. **Expected:** Warranty returns cleanly to **`ACTIVE`** with the 25 test ADA collateral preserved intact.

### Test H — Claim Approval & Buyer Payout (`/claims`)
1. Switch back to **Buyer: open a claim** and submit a second claim for the same `ACTIVE` warranty (e.g., `Confirmed covered motherboard power failure under warranty terms.`) -> **Review Claim** -> **Confirm & Open Claim**.
2. Switch to **Inspector: decide**, select the newly opened claim as **Adjudicator**, enter reason (`Verified covered hardware fault.`), select **Approve Claim (25 test ADA Payout)**, and click **Confirm Decision**.
3. **Expected:** Adjudicator transaction burns the Plutus state token, pays **25 test ADA** to the buyer PKH in the emulator, and transitions the warranty to **`PAID`**.

### Test I — Expiry & Seller Refund (`/warranty/<warrantyId>`)
1. On `/inspector`, register a second synthetic device (`TC-JUDGE-DEMO-002`) and submit + verify one signed inspection (same steps as Tests B & C).
2. On `/retailer`, look up `TC-JUDGE-DEMO-002`'s UUID, set **Warranty Expiry Date** to **today's UTC date** (the earliest future date allowed by the date input, ending `23:59:59 UTC`), fund the warranty (`25 test ADA`), and open `/warranty/<warrantyId>`.
3. Advance the Lucid Emulator clock past `23:59:59 UTC` of your chosen date without waiting real time:
   - You can click **Advance Emulator Time (+200 slots)** on `/warranty/<warrantyId>` for small adjustments (`200` seconds per click), or run this quick one-liner to jump past the same-day UTC boundary immediately (and refresh `/warranty/<warrantyId>`):
     ```powershell
     Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:3000/api/cardano/emulator/advance" -ContentType "application/json" -Body '{"slots": 90000}'
     ```
4. Confirm **Refund Expired Warranty** becomes enabled (only possible when `ACTIVE` and past `expiryMs`), click **Refund Expired Warranty** -> **Confirm Refund**.
5. **Expected:** Contract burns the state token, returns **25 test ADA** to the Seller PKH, and sets warranty state to **`REFUNDED`**. *(Note: When `CLAIM_OPEN`, seller refund remains blocked even after expiry.)*

### Test J — Honest Midnight Unavailable Handling (`/passport/<passportId>`)
1. Open `/passport/<passportId>` and scroll to **Midnight Battery Eligibility Verification**.
2. Notice the **Verifier Unavailable** notice explaining missing Compact artifacts / trusted deployments.
3. Expand the form, enter sample 64-hex Contract Address (`f69e1ac608331ed7d077e8b21720129ab57f227cc601390236ae095408eae544`) and 66-hex TxID (`005cfa3c1a50b1b05bc420f4b2188c7527a25f3538bed78381c238a2071c06dc17`), and click **Verify Battery Eligibility Proof**.
4. **Expected:** UI reports **Midnight verification unavailable** (HTTP `503`, `verified: false`) without fabricating any verified proof badge. Entering an invalid policy hash fails validation (`POLICY_HASH_MISMATCH`).

---

## 18. Safe Reset Guide (Starting With Clean Data)

Follow these steps to reset the local demo safely without corrupting SQLite state:

1. **Stop both servers** (`Ctrl+C` in Terminal 1 backend and Terminal 2 frontend). Restarting the Next.js server automatically resets the **in-memory Cardano Lucid Emulator** state (active/settled emulator warranties clear cleanly).
2. **Back up the current SQLite database** if you want to keep existing passports or signed inspections (copy `data\evidence.sqlite`—plus `data\evidence.sqlite-wal` and `data\evidence.sqlite-shm` if present—to a backup folder).
3. **Prefer pointing `EVIDENCE_DB_PATH` to a new empty path** (e.g., `$env:EVIDENCE_DB_PATH = "data\evidence-fresh.sqlite"`) for a clean run without destroying earlier records.
4. **If deleting an existing demo database intentionally:** Removing `data\evidence.sqlite` **permanently destroys all stored device passports, enrolled inspector keys, and inspection history**. Always remove matching SQLite sidecar files (`evidence.sqlite-wal` and `evidence.sqlite-shm`) alongside the main `.sqlite` file so stale journal frames are not left behind.
5. **Restart Terminal 1 (backend)** and **Terminal 2 (frontend)**.
6. **Register fresh synthetic devices** on `/inspector` (and re-enroll an inspector, since process-local demo signing keys reset with the backend).

---

## 19. Automated Testing

### Commands

| Check | Command (Windows PowerShell; drop `.cmd` on Linux/macOS) | Scope |
| --- | --- | --- |
| **Root TypeScript Check** | `npm.cmd run check` | `tsc --noEmit` across `src/`, `services/`, `test/`, `tests/security/` |
| **Backend & Security Suites** | `npm.cmd test` | Evidence Service API/SQLite/Ed25519 tests + **Security and Verification** suites (`tests/security/*`: `midnight-privacy`, `mode-isolation`, `evidence`) |
| **Cardano Package Tests** | `npm.cmd --prefix packages/cardano test` | Cardano Warranty Escrow Plutus V3 emulator + settlement history tests |
| **Frontend TypeScript Check** | `npx.cmd tsc -p apps/web/tsconfig.json --noEmit` | Strict TypeScript check on `apps/web` |
| **Frontend Lint** | `npm.cmd --prefix apps/web run lint` | ESLint (`eslint-config-next`) |
| **Frontend Integration Suite** | `npm.cmd --prefix apps/web test` | Frontend Integration Suite, Midnight Privacy Module & Cardano Warranty Escrow end-to-end checkpoints |
| **Frontend Production Build** | `npm.cmd --prefix apps/web run build` | Next.js `16.5.1` Turbopack production build (requires internet for `next/font/google`) |

### Recorded Verification Status
- **Development Host Automated & Isolated Startup Verification:**
  - `npm.cmd run check`, `npx.cmd tsc -p apps/web/tsconfig.json --noEmit`, `npm.cmd --prefix apps/web run lint`, and `npm.cmd --prefix apps/web run build` (with `.env.local` in emulator mode and internet access for Google Fonts) passed prior to final documentation-only edits.
  - Isolated Git worktree clean install & startup check: `npm ci` at root (`54` packages), `packages/cardano` (`33` packages), and `apps/web` (`383` packages); backend `127.0.0.1:3202` and frontend `next dev` `127.0.0.1:3200` started cleanly, Cardano emulator initialized, and primary routes returned HTTP `200`.
  - Earlier full automated suite checkpoint (prior to final default-port and SSR loader polish edits): **16 / 16** Evidence Service & backend security tests, **2 / 2** web security suites, **4 / 4** Cardano Warranty Escrow emulator tests, and **60 / 60** Frontend Integration Suite checkpoints passed (**82 / 82** total automated tests).
- **Team-Reported End-to-End Verification:**
  - Interactive browser workflows on local `127.0.0.1:3000` + `127.0.0.1:3002` (using the local Cardano emulator) were reported working by team manual testing.
  - Live Midnight proof execution was reported verified by a team member on a Midnight-equipped host. *(Live public Cardano Preview/Preprod UI execution remains unverified through the integrated Web Application.)*

---

## 20. Optional Public Cardano Testnet Setup

> **Optional & Unverified via Integrated Frontend:** TrueCircuit's local judge setup uses the Cardano Emulator (`NEXT_PUBLIC_CARDANO_PROVIDER=emulator`). Live Preview/Preprod testnet confirmation through the integrated Next.js UI has **not** yet been executed end-to-end and requires external API credentials, a funded CIP-30 wallet, and faucet test ADA (`tADA`). **Never use Cardano mainnet or real ADA.**

To point the integrated frontend at **Cardano Preview** (instead of `emulator`):
1. Install a CIP-30 wallet browser extension (e.g., Eternl or Lace) switched to **Cardano Preview**.
2. Obtain test ADA from the official Cardano Testnet Faucet.
3. Update `apps/web/.env.local` (server-side Blockfrost key recommended for settlement history):
   ```env
   NEXT_PUBLIC_EVIDENCE_MODE=http
   NEXT_PUBLIC_ADAPTER_MODE=real
   NEXT_PUBLIC_CARDANO_PROVIDER=preview
   NEXT_PUBLIC_CARDANO_NETWORK=preview
   NEXT_PUBLIC_EXPLORER_BASE_URL=https://preview.cardanoscan.io
   BLOCKFROST_PREVIEW_PROJECT_ID=<your-preview-blockfrost-project-id>
   ```
   (`NEXT_PUBLIC_CARDANO_NETWORK` must match `NEXT_PUBLIC_CARDANO_PROVIDER` when using `preview` or `preprod`; Blockfrost keys must never use `NEXT_PUBLIC_*`. Without Blockfrost, `@trustnexus/cardano` falls back to public Preview Koios for live UTxO operations, while `createBlockfrostSettlementHistory` requires Blockfrost for terminal receipt history. See also [packages/cardano/.env.example](packages/cardano/.env.example) and [contracts/cardano/README.md](contracts/cardano/README.md) for the standalone `npm --prefix packages/cardano run demo:preview` CLI.)

---

## 21. Optional Midnight Setup

While live Midnight proof execution has been verified by a team member on a compatible machine, running live Midnight proofs locally requires specific host dependencies that are **optional** for the core Evidence + Cardano Emulator evaluation workflow. An individual development machine requires the following components to execute and verify live Midnight proofs:

1. Compatible Node.js (`22.22+` or `24.x`, per `packages/privacy/package.json`)
2. **Docker & Docker Compose**
3. **Compact compiler `0.37.0`** (on Windows, see Midnight's Ubuntu WSL Compact installation instructions)
4. **Compiled Compact artifacts** (`packages/privacy/dist/battery`)
5. **Running local Midnight services:** proof server (`127.0.0.1:6300`), public indexer (`127.0.0.1:8088`), and Midnight node (`127.0.0.1:9944`)
6. **Trusted inspector deployment records** configured in server-only `MIDNIGHT_TRUSTED_REPORTS_JSON`

Reference setup details from [packages/privacy/README.md](packages/privacy/README.md) and [packages/privacy/HANDOFF.md](packages/privacy/HANDOFF.md):

```bash
# 1. Start the Midnight proof server (expects http://127.0.0.1:6300/version)
docker run -d --name trustnexus-midnight-proof -p 127.0.0.1:6300:6300 midnightntwrk/proof-server:9.0.2

# 2. Start the local Midnight node (:9944) and public indexer (:8088)
docker compose -f packages/privacy/compose.yml up -d --wait

# 3. Install Midnight dependencies from lockfile
npm --prefix packages/privacy ci

# 4. Compile contracts/midnight/battery.compact -> packages/privacy/dist/battery
npm --prefix packages/privacy run compile
# (Or directly: compact compile contracts/midnight/battery.compact packages/privacy/dist/battery)

# 5. Run the local Midnight devnet demo to generate real contractAddress, commitment & txId
npm --prefix packages/privacy run demo
```

Once `demo` outputs a confirmed `{ contractAddress, commitment, policyHash, txId }`, configure `apps/web/.env.local`:
```env
MIDNIGHT_INDEXER_URL=http://127.0.0.1:8088/api/v4/graphql
MIDNIGHT_INDEXER_WS_URL=ws://127.0.0.1:8088/api/v4/graphql/ws
MIDNIGHT_TRUSTED_REPORTS_JSON=[{"contractAddress":"<64-hex>","commitment":"<64-hex>","deviceId":"<optional-uuid>","evidenceId":"<optional-id>","inspectorLabel":"Colombo Midnight Lab"}]
```
Restart `apps/web` after updating `.env.local`, then verify the proof reference on `/passport/<passportId>`. *(Note: Missing steps or custom network restarts require regenerating fresh deployments/commitments because `MIDNIGHT_TRUSTED_REPORTS_JSON` binds to that devnet state.)*

---

## 22. Troubleshooting

| Issue | Likely Cause & Resolution |
| --- | --- |
| **Port `3000` already occupied** | An earlier frontend process or another tool is bound to `3000`. Stop that process or run `npm.cmd run dev -- -H 127.0.0.1 -p 3001` in `apps/web` (note `src/server.ts` defaults to `3002`, avoiding `3000` collisions). |
| **Evidence API unavailable / Connection refused on `3002`** | **Evidence Service** backend is not running or `EVIDENCE_API_UPSTREAM` does not match `HOST:PORT`. Ensure Terminal 1 printed `Evidence API ready on http://127.0.0.1:3002` with matching tokens. |
| **`ExperimentalWarning: SQLite is an experimental feature`** | Normal informational warning from Node `v22.14` (`node:sqlite`); the SQLite database still operates normally. |
| **Missing `DEVICE_IDENTIFIER_KEY_HEX` or `401 Unauthorized`** | Ensure all tokens (`EVIDENCE_ADMIN_TOKEN`, `EVIDENCE_RETAILER_TOKEN`, `EVIDENCE_INTEGRATION_TOKEN`) are 64-hex strings and that `apps/web/.env.local` has identical `ADMIN` and `INTEGRATION` tokens to Terminal 1. |
| **Frontend stuck in mock mode** | `apps/web/.env.local` is missing or Next.js was not restarted after editing `.env.local`. Confirm `NEXT_PUBLIC_EVIDENCE_MODE=http`, `NEXT_PUBLIC_ADAPTER_MODE=real`, `NEXT_PUBLIC_CARDANO_PROVIDER=emulator`, then restart `npm.cmd run dev -- -H 127.0.0.1`. |
| **Cardano emulator not connected** | `NEXT_PUBLIC_CARDANO_PROVIDER` was left as `none` or omitted. Set `NEXT_PUBLIC_CARDANO_PROVIDER=emulator` and `NEXT_PUBLIC_ADAPTER_MODE=real`, then restart frontend. |
| **ConfigurationError / Network mismatch** | `NEXT_PUBLIC_CARDANO_NETWORK` is set to `mainnet` (forbidden) or differs from `NEXT_PUBLIC_CARDANO_PROVIDER` (e.g., `preview` vs `preprod`). Set both to `preview` (or `emulator` + `preview`). |
| **Missing package / module errors** | `npm ci` was run only at repo root. Also run `npm.cmd --prefix packages/cardano ci` and `npm.cmd --prefix apps/web ci`. |
| **Next.js production build fails offline (`Geist` / Google Fonts)** | `apps/web/src/app/layout.tsx` loads `Geist` and `Geist_Mono` via `next/font/google`, so `npm --prefix apps/web run build` **requires internet access** to download Google Fonts (offline production builds were not verified). For local judge testing, use `npm run dev` or build with active internet access. |
| **Midnight shows `Unavailable` (`503`)** | Expected on hosts without Docker, Compact `0.37.0`, compiled `packages/privacy/dist/battery`, and `MIDNIGHT_TRUSTED_REPORTS_JSON`. Core Evidence + Cardano features still work. |
| **Device passport directory empty on `/passport` or `/retailer`** | **Evidence Service** supports direct `GET /v1/devices/:passportId` lookup by UUID; HTTP mode intentionally avoids guessing IDs. Register devices via `/inspector`, save the `passportId` UUID, or look up directly by UUID. |
| **Changes to `.env.local` have no effect** | Stop and restart Next.js (`Ctrl+C` -> `npm.cmd run dev -- -H 127.0.0.1`) whenever `.env.local` changes. |

---

## 23. Current Limitations and Future Work

1. **Public Cardano Testnet Unverified Through Integrated UI:** All integrated frontend + Evidence API + smart-contract testing ran on the in-process Plutus V3 **Cardano Emulator**. End-to-end execution via `/api/cardano/*` with a funded Preview CIP-30 wallet and Blockfrost API key remains unverified.
2. **Host-Specific Midnight Runtime Availability:** Live Midnight proof execution has been implemented and verified by a team member on a Midnight-equipped host, but runtime availability depends on each machine having the optional Docker containers, Compact `0.37.0` artifacts, local services, and `MIDNIGHT_TRUSTED_REPORTS_JSON` configured (otherwise the UI safely falls back to `503` unavailable).
3. **Emulator State In-Memory Lifecycle & Expiry Granularity:** While **Evidence Service** device registrations, inspector keys, and signed reports persist across restarts in SQLite (`data/evidence.sqlite`), **Lucid Emulator UTxOs/wallets live in Next.js server memory** and reset if the Next.js server restarts. Also note `RetailerDeskView` validates warranty expiry by calendar date (`YYYY-MM-DD`, resolving to `23:59:59 UTC`), whereas the UI **Advance Emulator Time (+200 slots)** button steps 200s per click; Test I includes the `/api/cardano/emulator/advance` call (`{ "slots": 90000 }`) to jump a full day cleanly in emulator demonstrations.
4. **Demo-Grade Identity & Role Checks:** As detailed in Section 10, client-supplied PKHs in emulator/demo flows act as role identifiers rather than cryptographically verified user sessions; production rollout requires proper user authentication, KMS/HSM signing, and authenticated API authorization.
5. **Device Directory Listing in HTTP Mode:** **Evidence Service** (`src/server.ts`) prioritizes privacy-preserving lookup by exact `passportId` UUID (`GET /v1/devices/:passportId`) rather than listing every registered serial globally.
6. **Verification & Submission Scope:** Team testing verified interactive browser workflows in Cardano emulator mode and live Midnight proof execution on a Midnight-equipped host, alongside automated host checks. Public Cardano Preview/Preprod live UI execution, the Demo Video URL upload, and root repository license authorization remain outstanding items prior to final competition judging.

---

## 24. Team Contributions (Team Vinmeen)

TrueCircuit was developed collaboratively by **Team Vinmeen** (**University of Peradeniya**). The following summarizes the team's implementation responsibilities and verified project contributions. GitHub commit history may not individually reflect every member's work.

| Member | Primary Responsibility | Verified Implementation & Assigned Responsibilities | Attribution / Status |
| --- | --- | --- | --- |
| **Member 1** | Cardano Smart Contract & Warranty Escrow | Aiken smart contract (`contracts/cardano/validators/warranty.ak`), Plutus V3 escrow (`plutus.json`), `@trustnexus/cardano` adapter (`packages/cardano/`), funding/claims/settlement logic, emulator & standalone network testing | GitHub: `@Jeyanth` / `@Jeyanth3` (Implemented & Emulator-Verified) |
| **Member 2** | Evidence API, Device Identity & Signed Inspections | Fastify backend API (`src/server.ts`), SQLite persistence (`src/evidence.ts`), device passport registration, HMAC private identifier protection, Ed25519 inspection verification, claim evidence & commitment handling (`services/evidence/`), backend tests | GitHub: `@RashadShamil` (Implemented & Verified) |
| **Member 3** | Frontend, UX & Full-Stack Integration | Next.js 16 & React frontend (`apps/web/`), Buyer Passport, Inspector Desk, Retailer Desk, Warranty & Claims interfaces, Evidence API proxy, Cardano emulator & wallet UI integration, Midnight UI verification integration, all-member integration & judge documentation | GitHub: `@Sathurjika16` (Implemented & Integrated) |
| **Member 4** | Midnight Privacy & Security | Midnight Compact contract (`contracts/midnight/battery.compact`), 80%–100% battery eligibility policy, Midnight proof verification adapter (`packages/privacy/`), Docker Compose devnet config, privacy & security suites (`tests/security/`), integration support for Midnight verification | Attributed per team handoff & repository records (Git commit history includes `@daniel` alongside integration support commits; Implemented, Live Runtime Unverified on Host) |
| **Member 5** | Project Coordination, Quality Assurance & Submission Management | **Assigned final submission responsibilities (pending team confirmation):** project planning & coordination, team communication & task tracking, requirements & submission checklist review, integration coordination, application testing & QA, adoption/sustainability brief review, demo preparation & presentation coordination, final submission management *(plus previously planned `LICENSE` / monorepo shared package tasks noted in handoff docs)* | Name / GitHub handle not recorded in repository; **Assigned / Pending Team Confirmation** (not claimed as completed achievements) |

---

## 25. License

A root repository `LICENSE` file has **not yet been added** pending formal Team Vinmeen authorization for releasing all members' combined contributions under a unified repository license. Existing sub-components carry individual notices where authored (`contracts/cardano/aiken.toml` specifies `license = "Apache-2.0"`, and `packages/privacy/compose.yml` carries Apache-2.0 origin attribution). Do not treat the entire repository as Apache 2.0 licensed until a root `LICENSE` file is added with team confirmation.

---

## 26. Acknowledgements

- **UniHack 2026** & **CoinCeylon** for organizing the hackathon and defining the Cardano + Midnight challenge track.
- **University of Peradeniya** for supporting Team Vinmeen.
- Open-source tooling and ecosystems used in this build: **Cardano**, **Aiken** (`aiken-lang/stdlib`), **Lucid Evolution**, **Midnight Network** (`Compact` & `midnight-js`), **Next.js**, **React**, **Fastify**, and **Node.js**.
