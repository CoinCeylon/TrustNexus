# TrustNexus (TrueCircuit)

TrueCircuit (by TrustNexus, UniHack 2026) is an integrated electronics provenance, inspection evidence, privacy-preserving battery eligibility, and Cardano warranty escrow platform connecting four team modules:

- **Member 1 — Cardano Warranty Escrow ([contracts/cardano/](contracts/cardano/), [packages/cardano/](packages/cardano/)):** Plutus V3 Aiken smart contract (`warranty.ak` / `plutus.json`) and `@trustnexus/cardano` adapter supporting warranty funding, claim adjudication, buyer payout, and post-expiry seller refund. **Verified in local Cardano Emulator mode; live public Cardano testnet (Preview/Preprod) deployment remains unverified through the integrated frontend.**
- **Member 2 — Evidence Service ([src/](src/), [services/evidence/](services/evidence/)):** Working Fastify HTTP + SQLite Evidence API recording simulated device registrations, Ed25519-signed inspections, issuer enrollment/revocation, HMAC-hashed private identifier matching, and minimal `ClaimEvidenceExport` commitments. Defaults to `PORT=3002` (`HOST=127.0.0.1`).
- **Member 3 — Unified Frontend ([apps/web/](apps/web/)):** Next.js 16 frontend (`http://localhost:3000`) connecting device registration, inspector evidence issuance/verification, buyer passport lookup, retailer warranty funding, buyer/inspector claim workflows, CIP-30 wallet integration, and server-side Cardano/Evidence/Midnight API routes.
- **Member 4 — Midnight Privacy & Security ([contracts/midnight/](contracts/midnight/), [packages/privacy/](packages/privacy/), [tests/security/](tests/security/)):** Zero-knowledge battery eligibility contract (`battery.compact`), verification adapter, `/api/privacy/battery/verify` endpoint, and cross-module security tests. **Source-integrated and security-tested; live Midnight proof verification remains unavailable unless Compact `0.37.0` compiled artifacts and local Midnight devnet Docker containers are running.**

## Runtime Boundary & Verification Notes

- This prototype records synthetic device inspection and warranty workflows for demonstration purposes.
- **Working locally:** HTTP Evidence API (port `3002`), Next.js frontend (port `3000`), and in-process Cardano Ledger Emulator Plutus V3 execution (with public explorer links disabled on emulator transactions).
- **Unverified / Unavailable:** Public Cardano testnet confirmation through the integrated frontend has not been executed, and live Midnight zero-knowledge proof generation/verification reports `503` unavailable without compiled Compact artifacts and running Midnight services.
- Automated builds and API/emulator smoke tests have been run; full interactive manual end-to-end browser testing is covered by the walkthrough in [FINAL_ALL_MEMBERS_INTEGRATION_REPORT.md](FINAL_ALL_MEMBERS_INTEGRATION_REPORT.md).

## Local Development Startup

1. **Start Member 2 Evidence API (port `3002`):**
   ```powershell
   $env:DEVICE_IDENTIFIER_KEY_HEX  = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
   $env:EVIDENCE_ADMIN_TOKEN       = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
   $env:EVIDENCE_RETAILER_TOKEN    = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
   $env:EVIDENCE_INTEGRATION_TOKEN = "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
   $env:EVIDENCE_DB_PATH           = "data\evidence.sqlite"
   npm start
   ```
   (`PORT` defaults to `3002` and `HOST` defaults to `127.0.0.1`.)

2. **Start Member 3 Frontend (`http://localhost:3000`):** Configure `apps/web/.env.local` (starting from [apps/web/.env.example](apps/web/.env.example), never committing `.env.local` or secrets) with `NEXT_PUBLIC_EVIDENCE_MODE=http`, `NEXT_PUBLIC_ADAPTER_MODE=real`, `NEXT_PUBLIC_CARDANO_PROVIDER=emulator`, `NEXT_PUBLIC_CARDANO_NETWORK=preview`, `EVIDENCE_API_UPSTREAM=http://127.0.0.1:3002`, and matching server tokens, then run:
   ```powershell
   npm --prefix apps/web run dev
   ```

## Additional Documentation

- [FINAL_ALL_MEMBERS_INTEGRATION_REPORT.md](FINAL_ALL_MEMBERS_INTEGRATION_REPORT.md) — Complete four-member integration status, automated checks, security boundaries, and demonstration walkthrough.
- [apps/web/INTEGRATION_HANDOFF.md](apps/web/INTEGRATION_HANDOFF.md) — Frontend proxy, Cardano, and Midnight integration contracts.
- [services/evidence/README.md](services/evidence/README.md) & [docs/member2-scope.md](docs/member2-scope.md) — Member 2 Evidence API details (`npm run demo:evidence`).
- [contracts/cardano/README.md](contracts/cardano/README.md) — Member 1 Aiken warranty escrow contract and settlement details.
- [packages/privacy/README.md](packages/privacy/README.md) — Member 4 Midnight setup requirements.
