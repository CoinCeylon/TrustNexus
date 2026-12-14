# TrueCircuit

**Verify the device. Trust the evidence. Guarantee the promise.**

Team Vinmeen · University of Peradeniya · UniHack 2026

TrueCircuit helps people buy and sell electronics with greater confidence. It brings independent inspections, digital device passports and collateral-backed warranties together in one platform, using Cardano for warranty settlement and Midnight for privacy-preserving verification.

## Demo video

[Watch the TrueCircuit demo on YouTube](https://youtu.be/qugXgoSSwyw) (3:35)
This demonstration introduces TrueCircuit and its approach to building trust in the second-hand electronics market through digitally signed inspections, device passports, Cardano-backed warranties and Midnight privacy verification. It also explains the platform's practical applications and potential for real-world adoption.
## The problem

Buying a second-hand or refurbished phone often means trusting a seller's description, a repair slip and a verbal warranty. Buyers have little way to check whether inspection records have been altered or whether a seller will honour a warranty after the sale. Honest retailers also struggle to distinguish themselves from unreliable sellers.

We built TrueCircuit to make those claims easier to check and warranty promises more accountable.

## What TrueCircuit does

| | Feature | How it helps |
| --- | --- | --- |
| Verify | Digitally signed inspections | Buyers can check the integrity and issuer of an inspection report using Ed25519 signatures. |
| Trust | Digital device passports | A unique passport and QR code provide access to inspection history, condition findings and unresolved identity or compliance issues. |
| Guarantee | Cardano-backed warranties | Sellers lock collateral that can be paid to buyers after an independent adjudicator approves a claim. |
| Privacy | Midnight battery eligibility | A zero-knowledge proof checks whether battery health meets the 80–100% policy without revealing the exact reading. |

A passport or QR code does not prove that a physical device is genuine. It provides access to signed findings; unknown provenance and legal compliance remain explicitly unverified.

## How it works

1. A retailer registers a device and receives a passport UUID. Raw device identifiers are not published.
2. An enrolled inspector signs a condition report, which the evidence service verifies.
3. The buyer checks the public passport before purchasing the device.
4. The retailer locks 25 test ADA in the warranty contract for an eligible device.
5. If a fault occurs before expiry, the buyer opens a claim and an independent adjudicator reviews the evidence.
6. An approved claim pays the buyer. A rejected claim returns the warranty to its active state. If the warranty expires without an open claim, the seller can reclaim the collateral.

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

## Who would use it?

Our initial focus is Sri Lanka's second-hand and refurbished electronics market. Buyers can check inspection findings before paying, retailers can offer backed warranties, and independent repair centres can issue verifiable reports. Refurbishers and online marketplaces could integrate passports into their existing sales processes.

### Adoption and sustainability

We would start with a small network of local retailers and inspection centres, then expand to online marketplaces. Basic passport verification could remain free for buyers.

Proposed revenue sources include retailer subscriptions, per-inspection verification fees, marketplace API licensing and warranty management services. These are business proposals, not implemented billing features or existing revenue. Recurring inspections and warranty management would give participating businesses a reason to continue using the platform beyond the initial launch.

## Architecture

The Next.js application connects to a Fastify evidence service backed by SQLite. A server-side Cardano adapter handles warranty transactions, while a separate Midnight module handles optional privacy verification. Keeping these responsibilities separate allows the core application to run without a Midnight runtime.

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
        Crypto["Ed25519 Verify +<br/>HMAC-SHA256 Identifier Index"]
        SQLite[("SQLite Database<br/>(data/evidence.sqlite)")]
    end

    subgraph CardanoModule["Cardano Warranty Escrow Module"]
        Adapter["@trustnexus/cardano<br/>(createWarrantyAdapter)"]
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
    Fastify --> Crypto --> SQLite

    CardanoAPI --> Adapter --> Aiken
    Aiken --> Emulator
    Aiken -.->|"Requires Blockfrost/Koios + Wallet"| Preview

    MidnightAPI -.->|"Returns HTTP 503 when artifacts/services missing"| PrivacyPkg
    PrivacyPkg -.-> MidnightNet
```

### Technology stack

| Layer | Tools |
| --- | --- |
| Web application | Next.js, React, TypeScript, Tailwind CSS |
| Evidence service | Fastify, Node.js, SQLite |
| Evidence integrity | Ed25519, SHA-256, HMAC-SHA256 |
| Cardano | Aiken, Plutus V3, Lucid Evolution, CIP-30 |
| Midnight | Compact, Midnight SDK, Docker Compose |
| Testing | Node test runner, TypeScript, ESLint |

## Blockchain integration

### Cardano: collateral-backed warranties

A database can record a warranty, but it cannot independently enforce the release of collateral. Our [Aiken validator](contracts/cardano/validators/warranty.ak) uses Plutus V3 to enforce the warranty lifecycle. Each warranty locks 25 test ADA and uses a unique state token. The seller, buyer and adjudicator have distinct payment key hashes.

Only the buyer can open a claim before expiry. Only the assigned adjudicator can approve or reject it. Approval pays the buyer and burns the state token; rejection preserves the collateral. An open claim blocks seller refunds even after expiry.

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

The recommended demo executes the compiled Plutus V3 contract on a local Lucid emulator with three funded role accounts. These are local ledger transactions, not public testnet confirmations. Preview/Preprod wallet integration is implemented, but integrated public testnet execution has not been verified end to end.

### Midnight: private diagnostic verification

A battery health reading can be commercially sensitive. Our [Compact circuit](contracts/midnight/battery.compact) proves that a committed reading falls within 80–100% without exposing the reading or its salt. The verification API checks trusted deployments, binds proofs to device and inspection records, and rejects private witness fields.

The team reports successful live proof verification on a Midnight-equipped machine. On machines without the optional runtime, the verifier returns HTTP 503 rather than presenting a false success. The evidence and warranty features remain usable.

## Project status

| Component | Status |
| --- | --- |
| Web app, evidence API, signed inspections and passports | Working; automated checks and team testing reported |
| Cardano warranty lifecycle | Verified on local emulator |
| Public Cardano Preview/Preprod UI | Implemented; live end-to-end execution unverified |
| Midnight proof verification | Team-reported live verification; optional runtime required |
| Clean installation and startup | Verified in isolated worktree |
| Interactive browser workflows | Team-reported verification |

## Getting started

Use the local emulator for evaluation. You do not need a browser wallet, Docker, testnet funds or external API keys for the core workflow.

Requirements: Git, Node.js 22.13 or later (tested with 22.14.0), and npm 10 or later. Windows PowerShell and macOS/Linux commands are provided below.

> Run this prototype on localhost with synthetic data only. The example credentials are for local testing, not production.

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

## Expected system status

After completing Getting started and clicking **Check Health** on **[http://127.0.0.1:3000](http://127.0.0.1:3000)**:

| Panel Service Card | Expected Status | Explanation |
| --- | --- | --- |
| **Evidence Service** | **Healthy** (`SIMULATED`) | Next.js `/api/evidence/health` reached Fastify on `127.0.0.1:3002`. |
| **Cardano Warranty Service** | **Emulator Active** | Local Lucid Emulator running Plutus V3 validator (`preview` network config, `64`-char Policy ID shown). |
| **CIP-30 Browser Wallet** | **Unavailable** (or Detected if extension installed) | Browser wallet extension is **not required** in local emulator mode; emulator actor PKHs are pre-populated automatically. |
| **Midnight Privacy Verifier** | **Unavailable** | Honest `503` report because Compact artifacts (`packages/privacy/dist/battery`) and Docker Midnight devnet services are not running. **Does not block any Evidence or Cardano workflow.** |

## Try the application

Use the synthetic values below (matching Getting started tokens) to walk through every workflow from start to settlement. Keep the **Passport UUID** printed in **Test B** handy—or open two devices to run both Payout (**Test H**) and Refund (**Test I**).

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

## Resetting the demo

Follow these steps to reset the local demo safely without corrupting SQLite state:

1. **Stop both servers** (`Ctrl+C` in Terminal 1 backend and Terminal 2 frontend). Restarting the Next.js server automatically resets the **in-memory Cardano Lucid Emulator** state (active/settled emulator warranties clear cleanly).
2. **Back up the current SQLite database** if you want to keep existing passports or signed inspections (copy `data\evidence.sqlite`—plus `data\evidence.sqlite-wal` and `data\evidence.sqlite-shm` if present—to a backup folder).
3. **Prefer pointing `EVIDENCE_DB_PATH` to a new empty path** (e.g., `$env:EVIDENCE_DB_PATH = "data\evidence-fresh.sqlite"`) for a clean run without destroying earlier records.
4. **If deleting an existing demo database intentionally:** Removing `data\evidence.sqlite` **permanently destroys all stored device passports, enrolled inspector keys, and inspection history**. Always remove matching SQLite sidecar files (`evidence.sqlite-wal` and `evidence.sqlite-shm`) alongside the main `.sqlite` file so stale journal frames are not left behind.
5. **Restart Terminal 1 (backend)** and **Terminal 2 (frontend)**.
6. **Register fresh synthetic devices** on `/inspector` (and re-enroll an inspector, since process-local demo signing keys reset with the backend).

## Running tests

### Test commands

| Check | Command (Windows PowerShell; drop `.cmd` on Linux/macOS) | Scope |
| --- | --- | --- |
| **Root TypeScript Check** | `npm.cmd run check` | `tsc --noEmit` across `src/`, `services/`, `test/`, `tests/security/` |
| **Backend & Security Suites** | `npm.cmd test` | Evidence Service API/SQLite/Ed25519 tests + **Security and Verification** suites (`tests/security/*`: `midnight-privacy`, `mode-isolation`, `evidence`) |
| **Cardano Package Tests** | `npm.cmd --prefix packages/cardano test` | Cardano Warranty Escrow Plutus V3 emulator + settlement history tests |
| **Frontend TypeScript Check** | `npx.cmd tsc -p apps/web/tsconfig.json --noEmit` | Strict TypeScript check on `apps/web` |
| **Frontend Lint** | `npm.cmd --prefix apps/web run lint` | ESLint (`eslint-config-next`) |
| **Frontend Integration Suite** | `npm.cmd --prefix apps/web test` | Frontend Integration Suite, Midnight Privacy Module & Cardano Warranty Escrow end-to-end checkpoints |
| **Frontend Production Build** | `npm.cmd --prefix apps/web run build` | Next.js `16.5.1` Turbopack production build (requires internet for `next/font/google`) |

### Test results
- **Development Host Automated & Isolated Startup Verification:**
  - `npm.cmd run check`, `npx.cmd tsc -p apps/web/tsconfig.json --noEmit`, `npm.cmd --prefix apps/web run lint`, and `npm.cmd --prefix apps/web run build` (with `.env.local` in emulator mode and internet access for Google Fonts) passed prior to final documentation-only edits.
  - Isolated Git worktree clean install & startup check: `npm ci` at root (`54` packages), `packages/cardano` (`33` packages), and `apps/web` (`383` packages); backend `127.0.0.1:3202` and frontend `next dev` `127.0.0.1:3200` started cleanly, Cardano emulator initialized, and primary routes returned HTTP `200`.
  - Earlier full automated suite checkpoint (prior to final default-port and SSR loader polish edits): **16 / 16** Evidence Service & backend security tests, **2 / 2** web security suites, **4 / 4** Cardano Warranty Escrow emulator tests, and **60 / 60** Frontend Integration Suite checkpoints passed (**82 / 82** total automated tests).
- **Team-Reported End-to-End Verification:**
  - Interactive browser workflows on local `127.0.0.1:3000` + `127.0.0.1:3002` (using the local Cardano emulator) were reported working by team manual browser testing.
  - Based on team confirmation, live Midnight proof verification was performed on a Midnight-equipped machine (standalone Midnight devnet run records appear in [packages/privacy/README.md](packages/privacy/README.md) and [packages/privacy/HANDOFF.md](packages/privacy/HANDOFF.md)). Public Cardano Preview/Preprod live UI execution remains outstanding.

## Optional Cardano testnet setup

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

## Optional Midnight setup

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

## Troubleshooting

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

## Security and limitations

Device identifiers are indexed using HMAC-SHA256; public passports omit raw identifiers and private notes. Signed reports are checked for integrity and issuer trust. Cardano stores claim commitments rather than private fault descriptions. The evidence proxy restricts routes, and mainnet use is blocked.

This is a hackathon prototype, not a production warranty service. Client-supplied payment key hashes are role identifiers, not authenticated proof of ownership. Emulator roles are server-signed, the clock-advance endpoint is development-only, and the server uses configured admin credentials for claim processing. Production use requires authenticated sessions, stronger authorization and secure key management.

The emulator resets when the web server restarts; SQLite evidence persists. Passport lookup in HTTP mode requires the UUID rather than a global device directory. Warranty expiry uses 23:59:59 UTC. Public testnet UI execution remains unverified. Midnight requires its optional runtime, and the production frontend build requires internet access for Google Fonts.

## Repository layout

```text
TrustNexus/
├── apps/web/          # Web application and API bridges
├── contracts/cardano/ # Aiken warranty validator
├── contracts/midnight/# Compact battery eligibility circuit
├── packages/cardano/  # Cardano adapter and tests
├── packages/privacy/  # Midnight adapter and devnet setup
├── services/evidence/ # Evidence and claim logic
├── src/               # Fastify API and SQLite store
├── test/              # Backend tests
├── tests/security/    # Security tests
├── docs/              # Technical references
└── README.md
```

## Team contributions

TrueCircuit was developed collaboratively by **Team Vinmeen** (**University of Peradeniya**). The following summarizes the team's implementation responsibilities and verified project contributions. GitHub commit history may not individually reflect every member's work.

| Member | Primary Responsibility | Verified Implementation & Assigned Responsibilities | Attribution / Status |
| --- | --- | --- | --- |
| **Member 1** | Cardano Smart Contract & Warranty Escrow | Aiken smart contract (`contracts/cardano/validators/warranty.ak`), Plutus V3 escrow (`plutus.json`), `@trustnexus/cardano` adapter (`packages/cardano/`), funding/claims/settlement logic, emulator & standalone network testing | GitHub: `@Jeyanth` / `@Jeyanth3` (Implemented & Emulator-Verified) |
| **Member 2** | Evidence API, Device Identity & Signed Inspections | Fastify backend API (`src/server.ts`), SQLite persistence (`src/evidence.ts`), device passport registration, HMAC private identifier protection, Ed25519 inspection verification, claim evidence & commitment handling (`services/evidence/`), backend tests | GitHub: `@RashadShamil` (Implemented & Verified) |
| **Member 3** | Frontend, UX & Full-Stack Integration | Next.js 16 & React frontend (`apps/web/`), Buyer Passport, Inspector Desk, Retailer Desk, Warranty & Claims interfaces, Evidence API proxy, Cardano emulator & wallet UI integration, Midnight UI verification integration, all-member integration & judge documentation | GitHub: `@Sathurjika16` (Implemented & Integrated) |
| **Member 4** | Midnight Privacy & Security | Midnight Compact contract (`contracts/midnight/battery.compact`), 80%–100% battery eligibility policy, Midnight proof verification adapter (`packages/privacy/`), Docker Compose devnet config, privacy & security suites (`tests/security/`), integration support for Midnight verification | Attributed per team handoff & repository records (Git commit history includes `@daniel` alongside integration support commits; Implemented, Live Runtime Unverified on Host) |
| **Member 5** | Project Coordination, Quality Assurance & Submission Management | **Assigned final submission responsibilities (pending team confirmation):** project planning & coordination, team communication & task tracking, requirements & submission checklist review, integration coordination, application testing & QA, adoption/sustainability brief review, demo preparation & presentation coordination, final submission management *(plus previously planned `LICENSE` / monorepo shared package tasks noted in handoff docs)* | Name / GitHub handle not recorded in repository; **Assigned / Pending Team Confirmation** (not claimed as completed achievements) |

## License

TrueCircuit is licensed under the **Apache License 2.0**. See [LICENSE](LICENSE) for details.

## Acknowledgements

Thanks to CoinCeylon and UniHack 2026, the University of Peradeniya, and the open-source communities behind Cardano, Aiken, Lucid Evolution, Midnight, Next.js and Fastify.
