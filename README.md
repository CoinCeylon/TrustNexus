# TrustNexus

TrustNexus is a UniHack prototype for independently verifiable electronics history and seller-backed warranties.

The initial implementation branch is **Member 2's evidence service**. It records only simulated, cryptographically verifiable device inspections; it does not assert import legality, transfer ownership, hold funds, or settle warranties.

See [Member 2 scope](docs/member2-scope.md) for the backend contract and integration boundaries.

See the [evidence API guide](services/evidence/README.md) for routes, synthetic fixtures, and the Cardano commitment test vector.

Run `npm run demo:evidence` for the complete local evidence walkthrough. See the [Member 2 review checklist](docs/member2-review.md) for expected results and integration references.
