import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { coveredFaultExport, coveredFaultReport, passportFixtures } from "../services/evidence/fixtures.js";

test("the claim commitment reproduces the fixed vector regardless of insertion order", () => {
  const digest = (report: typeof coveredFaultReport) => {
    const sorted = Object.fromEntries(Object.entries(report).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
    return createHash("sha256").update("trustnexus.claim-evidence.v1\0" + JSON.stringify(sorted), "utf8").digest("hex");
  };
  assert.equal(digest(coveredFaultReport), coveredFaultExport.commitmentHex);
  const reordered = Object.fromEntries(Object.entries(coveredFaultReport).reverse()) as typeof coveredFaultReport;
  assert.equal(digest(reordered), coveredFaultExport.commitmentHex);
});

test("fixtures preserve the difference between evidence verification and device findings", () => {
  assert.equal(passportFixtures.unknownOrigin.inspections[0].verificationStatus, "VERIFIED");
  assert.equal(passportFixtures.unknownOrigin.compliance.status, "NOT_VERIFIED");
  assert.equal(passportFixtures.conflictingIdentity.inspections[0].verificationStatus, "VERIFIED");
  assert.equal(passportFixtures.conflictingIdentity.identityStatus, "CONFLICT");
  for (const field of ["saltHex", "faultCode", "observedAtMs"]) {
    assert.equal(Object.hasOwn(coveredFaultExport, field), false);
  }
});
