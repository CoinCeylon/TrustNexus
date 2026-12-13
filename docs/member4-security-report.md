# Member 4 security test report

This review covers the local TrustNexus prototype with synthetic reports and demo role credentials. The API tests run against an in-memory evidence service through its HTTP handlers. The frontend tests exercise the adapter factory with controlled HTTP responses.

## Reproduce

From the repository root, install the locked dependencies and run the M4 suite. On Windows PowerShell, use `npm.cmd` if the execution policy blocks `npm.ps1`.

```sh
npm ci
npm run test:security
```

`npm test` also runs the M4 tests. Run `npm --prefix apps/web test` for the existing frontend regression suite.

## Results

On 13 December 2026, all three M4 tests passed on Node.js 26.13.0. The full root run passed 16 API tests and one frontend test. The existing frontend regression suite and `npm run check` also passed.

| Check | Observed result | Automated coverage |
| --- | --- | --- |
| Edit a signed finding and recompute its digest | Verification returns `INVALID_SIGNATURE`. Submission returns HTTP 422 and leaves the public inspection history empty. The original signed report verifies and can be submitted. | [M4 evidence suite](../tests/security/evidence.test.ts) |
| Submit a valid inspection using a retailer token | The write returns HTTP 403. Existing API tests also cover a different inspector, an unknown key and revocation. | [M4 evidence suite](../tests/security/evidence.test.ts), [signed inspection suite](../test/signed-inspection.test.ts) |
| Read the public passport and issuer after issuing a synthetic credential | The registration response and public lookups omit the submitted identifier, private notes and role tokens. The existing claim suite checks that the authorized commitment export omits private claim fields and rejects unauthorized reads. | [M4 evidence suite](../tests/security/evidence.test.ts), [claim evidence suite](../test/claim-evidence.test.ts) |
| Look up a known mock passport in HTTP mode | An HTTP 404 returns no passport. A network failure surfaces as an error. In HTTP evidence mode, mock reset, clock override and warranty lookup are blocked in both chain configurations. | [M4 mode isolation suite](../tests/security/mode-isolation.test.mjs) |

The cases exercise application behavior with synthetic data. Public lookup coverage checks the specific responses above.

## Pending Cardano validation

The checkout has a mock chain adapter and a placeholder real adapter. M1’s validator and transaction builder are required to run the following cases against a ledger.

| Check | Expected ledger result |
| --- | --- |
| Signer authorization | Reject adjudication by anyone other than the named inspector. A correctly approved claim pays the bound buyer the specified amount without a seller signature. |
| Expiry and claim lock | Reject claims at or after expiry and seller refunds before expiry. An open claim blocks unilateral refund, including after the resolution deadline. Verify the eligible refund at or after expiry as a control. |
| Duplicate payout | After a confirmed payout, reject a second settlement of the same warranty state. Verify the buyer received exactly one payment. |

For each case, record the contract revision, network or local ledger, and test output or transaction evidence. See the [standalone Midnight demo](../packages/privacy/README.md) for its separate local devnet results.
