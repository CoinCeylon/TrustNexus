/**
 * Server-side Cardano warranty & Member 2 claim-evidence integration service.
 *
 * Bridges Member 1's `@trustnexus/cardano` (`createWarrantyAdapter`,
 * `createBlockfrostSettlementHistory`, `getClaimEvidence`, `signAndSubmit`,
 * `getTransactionStatus`) and compiled Aiken blueprint (`contracts/cardano/plutus.json`)
 * with Member 2's Evidence API (`EVIDENCE_API_UPSTREAM`).
 *
 * Security invariants:
 * - Never exposes Blockfrost keys, private signing keys, wallet seeds,
 *   EVIDENCE_ADMIN_TOKEN, EVIDENCE_INTEGRATION_TOKEN, or private claim fault
 *   details to the browser or on-chain datums.
 * - Never fabricates evidence commitments, proofs, or transaction hashes.
 * - Strictly separates local Cardano Emulator (`isEmulator: true`) from public
 *   testnet (`preview` / `preprod`).
 * - Never mixes Preview and Preprod or allows Mainnet.
 */

import { generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  type CardanoNetwork,
  type CardanoProviderMode,
  ConfigurationError,
  getAppConfig,
  parseEvidenceUpstreamUrl,
} from "@/lib/config";
import type { Claim, TxResult, Warranty } from "@/types/shared.temp";

export interface EmulatorActorPublic {
  role: "seller" | "buyer" | "adjudicator";
  label: string;
  address: string;
  pkh: string;
}

export interface ClaimEvidenceExport {
  commitmentVersion: 1;
  claimId: string;
  warrantyId: string;
  passportId: string;
  evidenceId: string;
  commitmentHex: string;
  verifiedAtMs: number;
  simulated: true;
}

export interface CardanoStatusSnapshot {
  configured: boolean;
  providerMode: CardanoProviderMode;
  network: CardanoNetwork;
  isEmulator: boolean;
  policyId: string | null;
  scriptAddress: string | null;
  blockfrostConfigured: boolean;
  evidenceIntegrationConfigured: boolean;
  emulatorNowMs: number | null;
  emulatorActors: EmulatorActorPublic[];
  error?: string;
}

interface StoredWarrantyMeta {
  warrantyId: string;
  deviceId: string;
  policySummary?: string;
  createdAtMs: number;
  isEmulator: boolean;
  ledgerSource: "emulator" | "preview" | "preprod";
}

interface StoredClaimMeta {
  claimId: string;
  warrantyId: string;
  deviceId: string;
  baselineEvidenceId?: string;
  evidenceId: string;
  faultCode: "POWER_FAILURE" | "DISPLAY_FAILURE";
  faultSummary: string;
  openedAtMs: number;
  decisionNote?: string;
  decisionTxHash?: string | null;
  statusOverride?: "REJECTED";
  claimExport?: ClaimEvidenceExport;
  isEmulator: boolean;
}

interface EmulatorBurnRecord {
  txHash: string;
  inputs: unknown[];
  outputs: unknown[];
}

interface DemoServerAdjudicator {
  issuerId: string;
  keyId: string;
  accessToken: string;
  privateKeyPem: string;
  publicKeyPem: string;
}

interface CardanoRuntimeModules {
  cardanoMod: {
    createWarrantyAdapter: (config: Record<string, unknown>) => CardanoWarrantyAdapterInstance;
    createBlockfrostSettlementHistory: (config: {
      network: "Preview" | "Preprod";
      projectId: string;
    }) => unknown;
    getClaimEvidence: (config: {
      baseUrl: string;
      token: string;
      claimId: string;
      evidenceId: string;
      signal?: AbortSignal;
    }) => Promise<ClaimEvidenceExport>;
    signAndSubmit: (prepared: {
      transaction: { sign: { withWallet: () => { complete: () => Promise<{ submit: () => Promise<string> }> } } };
      warrantyId: string;
      claimId?: string;
      resultingState: string;
    }) => Promise<{
      warrantyId: string;
      claimId?: string;
      resultingState: string;
      txHash: string;
      state: "submitted";
    }>;
    getTransactionStatus: (
      lucid: unknown,
      submission: { txHash: string; warrantyId: string; claimId?: string; resultingState: string; state: "submitted" }
    ) => Promise<{
      txHash: string;
      warrantyId: string;
      claimId?: string;
      resultingState: string;
      state: "submitted" | "confirmed" | "failed";
      error?: string;
    }>;
  };
  lucidMod: {
    Blockfrost: new (url: string, projectId: string) => unknown;
    Emulator: new (accounts: unknown[]) => EmulatorInstance;
    Koios: new (url: string) => unknown;
    Lucid: (provider: unknown, network: "Preview" | "Preprod" | "Custom") => Promise<LucidInstance>;
    generateEmulatorAccountFromPrivateKey: (assets: { lovelace: bigint }) => {
      privateKey: string;
      address: string;
      seedPhrase?: string;
    };
    getAddressDetails: (addressOrHex: string) => {
      address: { bech32: string; hex: string };
      networkId: number;
      paymentCredential?: { type: string; hash: string };
    };
    paymentCredentialOf: (address: string) => { type: string; hash: string };
    CML?: unknown;
  };
  blueprint: {
    validators: Array<{ title: string; compiledCode: string; hash: string }>;
  };
}

interface EmulatorInstance {
  now: () => number;
  awaitBlock: (blocks?: number) => void;
  awaitSlot: (slots?: number) => void;
}

interface LucidInstance {
  selectWallet: {
    fromPrivateKey: (privateKey: string) => void;
    fromAddress: (address: string, utxos?: unknown[]) => void;
  };
  wallet: () => { address: () => Promise<string> };
  utxosAt: (address: string) => Promise<unknown[]>;
  utxosAtWithUnit: (address: string, unit: string) => Promise<Array<Record<string, unknown>>>;
  fromTx: (cborHex: string) => {
    assemble: (witnesses: string[]) => { complete: () => Promise<{ submit: () => Promise<string> }> };
  };
  config: () => { network: string };
  currentSlot: () => number;
  slotToUnixTime: (slot: number) => number;
}

interface CardanoWarrantyAdapterInstance {
  policyId: string;
  scriptAddress: string;
  fundWarranty: (terms: Record<string, unknown>) => Promise<{
    transaction: { toCBOR: () => string; sign: { withWallet: () => { complete: () => Promise<{ submit: () => Promise<string> }> } } };
    warrantyId: string;
    resultingState: "ACTIVE";
  }>;
  openClaim: (input: { warrantyId: string }) => Promise<{
    transaction: { toCBOR: () => string; sign: { withWallet: () => { complete: () => Promise<{ submit: () => Promise<string> }> } } };
    warrantyId: string;
    claimId: string;
    resultingState: "CLAIM_OPEN";
  }>;
  decideClaim: (input: {
    warrantyId: string;
    claimId: string;
    decision: "APPROVE" | "REJECT";
    evidence: ClaimEvidenceExport;
    recipientAddress?: string;
  }) => Promise<{
    transaction: { toCBOR: () => string; sign: { withWallet: () => { complete: () => Promise<{ submit: () => Promise<string> }> } } };
    warrantyId: string;
    claimId: string;
    resultingState: "PAID" | "ACTIVE";
  }>;
  refundWarranty: (input: {
    warrantyId: string;
    recipientAddress?: string;
  }) => Promise<{
    transaction: { toCBOR: () => string; sign: { withWallet: () => { complete: () => Promise<{ submit: () => Promise<string> }> } } };
    warrantyId: string;
    resultingState: "REFUNDED";
  }>;
  getWarrantyState: (warrantyId: string) => Promise<{
    warranty: Record<string, unknown>;
    claims: Array<Record<string, unknown>>;
    settlement?: {
      state: "PAID" | "REFUNDED";
      warrantyId: string;
      txHash: string;
      outputIndex: number;
      recipientAddress: string;
      collateralLovelace: string;
      claimId?: string;
      claimEvidenceCommitment?: string;
    };
  } | null>;
  listWarranties: () => Promise<Array<Record<string, unknown>>>;
  listClaims: () => Promise<Array<Record<string, unknown>>>;
}

interface GlobalCardanoSingleton {
  modules?: CardanoRuntimeModules;
  emulatorState?: {
    emulator: EmulatorInstance;
    accounts: Record<"seller" | "buyer" | "adjudicator", { privateKey: string; address: string; pkh: string }>;
    burns: Map<string, EmulatorBurnRecord>;
  };
  warrantyMeta: Map<string, StoredWarrantyMeta>;
  claimMeta: Map<string, StoredClaimMeta>;
  knownWarrantyIds: Set<string>;
  demoAdjudicator?: DemoServerAdjudicator;
}

const g = globalThis as unknown as { __truecircuitCardanoV1?: GlobalCardanoSingleton };

function getSingleton(): GlobalCardanoSingleton {
  if (!g.__truecircuitCardanoV1) {
    g.__truecircuitCardanoV1 = {
      warrantyMeta: new Map(),
      claimMeta: new Map(),
      knownWarrantyIds: new Set(),
    };
  }
  return g.__truecircuitCardanoV1;
}

const HEX_64 = /^[0-9a-f]{64}$/;
const HEX_56 = /^[0-9a-f]{56}$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function resolveRepoRoot(startDir = process.cwd()): string {
  const candidates = [
    startDir,
    path.resolve(startDir, "..", ".."),
    path.resolve(startDir, ".."),
  ];
  for (const dir of candidates) {
    if (
      existsSync(path.join(dir, "packages", "cardano", "src", "index.js")) &&
      existsSync(path.join(dir, "contracts", "cardano", "plutus.json"))
    ) {
      return dir;
    }
  }
  throw new ConfigurationError(
    "Unable to locate packages/cardano and contracts/cardano/plutus.json."
  );
}

async function loadCardanoModules(): Promise<CardanoRuntimeModules> {
  const singleton = getSingleton();
  if (singleton.modules) {
    return singleton.modules;
  }

  const repoRoot = resolveRepoRoot();
  const cardanoEntry = path.join(repoRoot, "packages", "cardano", "src", "index.js");
  const lucidEntry = path.join(
    repoRoot,
    "packages",
    "cardano",
    "node_modules",
    "@lucid-evolution",
    "lucid",
    "dist",
    "index.js"
  );
  const blueprintPath = path.join(repoRoot, "contracts", "cardano", "plutus.json");

  const dynamicImport = new Function("u", "return import(u)") as (
    url: string
  ) => Promise<Record<string, unknown>>;

  const [cardanoMod, lucidMod] = await Promise.all([
    dynamicImport(pathToFileURL(cardanoEntry).href),
    dynamicImport(pathToFileURL(lucidEntry).href),
  ]);
  const blueprint = JSON.parse(readFileSync(blueprintPath, "utf8")) as CardanoRuntimeModules["blueprint"];

  singleton.modules = {
    cardanoMod: cardanoMod as unknown as CardanoRuntimeModules["cardanoMod"],
    lucidMod: lucidMod as unknown as CardanoRuntimeModules["lucidMod"],
    blueprint,
  };
  return singleton.modules;
}

export function getCardanoServerConfig() {
  const appCfg = getAppConfig();
  if (!appCfg.isCardanoConfigured) {
    throw new ConfigurationError(
      "Cardano real adapter is not enabled. Set NEXT_PUBLIC_ADAPTER_MODE=real and NEXT_PUBLIC_CARDANO_PROVIDER=emulator|preview|preprod."
    );
  }
  const mode = appCfg.cardanoProvider;
  const blockfrostId =
    mode === "preview"
      ? (process.env.BLOCKFROST_PREVIEW_PROJECT_ID ?? "").trim()
      : mode === "preprod"
        ? (process.env.BLOCKFROST_PREPROD_PROJECT_ID ?? "").trim()
        : "";
  return {
    providerMode: mode as Exclude<CardanoProviderMode, "none">,
    network: appCfg.cardanoNetwork,
    isEmulator: mode === "emulator",
    blockfrostProjectId: blockfrostId || undefined,
  };
}

async function getOrInitEmulator() {
  const singleton = getSingleton();
  const { lucidMod } = await loadCardanoModules();
  if (singleton.emulatorState) {
    return singleton.emulatorState;
  }

  const rawAccounts = [
    lucidMod.generateEmulatorAccountFromPrivateKey({ lovelace: BigInt(150_000_000) }),
    lucidMod.generateEmulatorAccountFromPrivateKey({ lovelace: BigInt(150_000_000) }),
    lucidMod.generateEmulatorAccountFromPrivateKey({ lovelace: BigInt(150_000_000) }),
  ];
  const emulator = new lucidMod.Emulator(rawAccounts);
  const roles = ["seller", "buyer", "adjudicator"] as const;
  const accounts = {} as Record<
    "seller" | "buyer" | "adjudicator",
    { privateKey: string; address: string; pkh: string }
  >;
  roles.forEach((role, idx) => {
    const acc = rawAccounts[idx];
    const cred = lucidMod.paymentCredentialOf(acc.address);
    accounts[role] = {
      privateKey: acc.privateKey,
      address: acc.address,
      pkh: cred.hash,
    };
  });

  singleton.emulatorState = {
    emulator,
    accounts,
    burns: new Map(),
  };
  return singleton.emulatorState;
}

async function createLucidAndAdapter(actorPkh?: string) {
  const cfg = getCardanoServerConfig();
  const { cardanoMod, lucidMod, blueprint } = await loadCardanoModules();

  if (cfg.providerMode === "emulator") {
    const emu = await getOrInitEmulator();
    const lucid = await lucidMod.Lucid(emu.emulator, "Custom");
    if (actorPkh) {
      const matched = Object.values(emu.accounts).find((a) => a.pkh === actorPkh);
      if (matched) {
        lucid.selectWallet.fromPrivateKey(matched.privateKey);
      } else {
        // Select seller only if caller asks for wrong-key validation? Better: leave unselected
        // or select seller if testing mismatch so requireWallet fails with "Connect the named <role> wallet"
        lucid.selectWallet.fromPrivateKey(emu.accounts.seller.privateKey);
      }
    } else {
      lucid.selectWallet.fromPrivateKey(emu.accounts.seller.privateKey);
    }

    const settlementHistory = {
      network: "Custom",
      async getBurn(unit: string) {
        return emu.burns.get(unit) ?? null;
      },
    };
    const adapter = cardanoMod.createWarrantyAdapter({
      lucid,
      blueprint,
      settlementHistory,
    });
    return { cfg, lucid, adapter, emu, cardanoMod, lucidMod };
  }

  const lucidNetwork = cfg.providerMode === "preview" ? "Preview" : "Preprod";
  const provider = cfg.blockfrostProjectId
    ? new lucidMod.Blockfrost(
        `https://cardano-${cfg.providerMode}.blockfrost.io/api/v0`,
        cfg.blockfrostProjectId
      )
    : new lucidMod.Koios(
        cfg.providerMode === "preview"
          ? "https://preview.koios.rest/api/v1"
          : "https://preprod.koios.rest/api/v1"
      );
  const settlementHistory = cfg.blockfrostProjectId
    ? cardanoMod.createBlockfrostSettlementHistory({
        network: lucidNetwork,
        projectId: cfg.blockfrostProjectId,
      })
    : undefined;

  const lucid = await lucidMod.Lucid(provider, lucidNetwork);
  const adapter = cardanoMod.createWarrantyAdapter({
    lucid,
    blueprint,
    settlementHistory,
  });
  return { cfg, lucid, adapter, emu: null, cardanoMod, lucidMod };
}

export async function inspectWalletAddressHex(encodedAddressHex: string): Promise<{
  addressBech32: string;
  paymentKeyHash: string;
  networkId: number;
}> {
  if (typeof encodedAddressHex !== "string" || !/^[0-9a-f]{20,256}$/i.test(encodedAddressHex.trim())) {
    throw new Error("Invalid CIP-30 hex address bytes.");
  }
  const { lucidMod } = await loadCardanoModules();
  const details = lucidMod.getAddressDetails(encodedAddressHex.trim());
  if (details.networkId !== 0) {
    throw new Error("Mainnet wallets are prohibited. Connect a Cardano testnet wallet.");
  }
  if (!details.paymentCredential || details.paymentCredential.type !== "Key") {
    throw new Error("Wallet address must use a payment verification key credential.");
  }
  return {
    addressBech32: details.address.bech32,
    paymentKeyHash: details.paymentCredential.hash,
    networkId: details.networkId,
  };
}

export async function getCardanoStatus(): Promise<CardanoStatusSnapshot> {
  try {
    const appCfg = getAppConfig();
    const adminToken = (process.env.EVIDENCE_ADMIN_TOKEN ?? "").trim();
    const integrationToken = (process.env.EVIDENCE_INTEGRATION_TOKEN ?? "").trim();
    const evidenceIntegrationConfigured =
      HEX_64.test(adminToken) && HEX_64.test(integrationToken);

    if (!appCfg.isCardanoConfigured) {
      return {
        configured: false,
        providerMode: appCfg.cardanoProvider,
        network: appCfg.cardanoNetwork,
        isEmulator: false,
        policyId: null,
        scriptAddress: null,
        blockfrostConfigured: false,
        evidenceIntegrationConfigured,
        emulatorNowMs: null,
        emulatorActors: [],
      };
    }

    const { cfg, adapter, emu } = await createLucidAndAdapter();
    const emulatorActors: EmulatorActorPublic[] = emu
      ? [
          {
            role: "seller",
            label: "Emulator Seller (Retailer)",
            address: emu.accounts.seller.address,
            pkh: emu.accounts.seller.pkh,
          },
          {
            role: "buyer",
            label: "Emulator Buyer",
            address: emu.accounts.buyer.address,
            pkh: emu.accounts.buyer.pkh,
          },
          {
            role: "adjudicator",
            label: "Emulator Adjudicator (Inspector)",
            address: emu.accounts.adjudicator.address,
            pkh: emu.accounts.adjudicator.pkh,
          },
        ]
      : [];

    return {
      configured: true,
      providerMode: cfg.providerMode,
      network: cfg.network,
      isEmulator: cfg.isEmulator,
      policyId: adapter.policyId,
      scriptAddress: adapter.scriptAddress,
      blockfrostConfigured: Boolean(cfg.blockfrostProjectId),
      evidenceIntegrationConfigured,
      emulatorNowMs: emu ? emu.emulator.now() : null,
      emulatorActors,
    };
  } catch (err) {
    return {
      configured: false,
      providerMode: "none",
      network: "preview",
      isEmulator: false,
      policyId: null,
      scriptAddress: null,
      blockfrostConfigured: false,
      evidenceIntegrationConfigured: false,
      emulatorNowMs: null,
      emulatorActors: [],
      error: err instanceof Error ? err.message : "Cardano status unavailable.",
    };
  }
}

function getEvidenceUpstream(): string {
  return parseEvidenceUpstreamUrl(process.env.EVIDENCE_API_UPSTREAM);
}

async function fetchEvidencePassport(deviceId: string): Promise<{
  passportId: string;
  model: string;
  identityStatus: string;
  compliance: { status: string };
  warnings: string[];
  inspections: Array<{
    evidenceId: string;
    issuerLabel: string;
    observedAtMs: number;
    verificationStatus: string;
  }>;
}> {
  if (!UUID_REGEX.test(deviceId)) {
    throw new Error("Device passport ID must be a valid UUID.");
  }
  const upstream = getEvidenceUpstream();
  const res = await fetch(`${upstream}/v1/devices/${encodeURIComponent(deviceId)}`, {
    headers: { Accept: "application/json" },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (res.status === 404) {
    throw new Error(`Device passport "${deviceId}" was not found in Member 2's Evidence API.`);
  }
  if (!res.ok) {
    throw new Error(`Evidence service lookup failed (HTTP ${res.status}).`);
  }
  return (await res.json()) as ReturnType<typeof fetchEvidencePassport> extends Promise<infer T> ? T : never;
}

async function verifyDeviceEligibleInEvidenceApi(deviceId: string): Promise<void> {
  const appCfg = getAppConfig();
  if (appCfg.isEvidenceMockMode) {
    throw new Error(
      "Real Cardano warranty funding requires NEXT_PUBLIC_EVIDENCE_MODE=http. Mock device fixtures cannot enter real Cardano transactions."
    );
  }
  const passport = await fetchEvidencePassport(deviceId);
  if (
    passport.identityStatus === "CONFLICT" ||
    passport.warnings.includes("IDENTITY_CONFLICT")
  ) {
    throw new Error(
      "Funding rejected: device passport has an IDENTITY_CONFLICT warning."
    );
  }
  if (passport.compliance.status === "NON_COMPLIANT") {
    throw new Error(
      "Funding rejected: device passport compliance status is NON_COMPLIANT."
    );
  }
  const hasVerifiedInspection = passport.inspections.some(
    (insp) => insp.verificationStatus === "VERIFIED"
  );
  if (!hasVerifiedInspection) {
    throw new Error(
      "Funding rejected: device passport must have at least one VERIFIED signed inspection in Member 2's Evidence API before funding collateral."
    );
  }
}

function mapCardanoWarranty(
  raw: Record<string, unknown>,
  meta: StoredWarrantyMeta | undefined,
  settlement?: Record<string, unknown>,
  cfgMode?: Exclude<CardanoProviderMode, "none">
): Warranty {
  const warrantyId = String(raw.warrantyId);
  const isEmulator = meta?.isEmulator ?? cfgMode === "emulator";
  const ledgerSource = meta?.ledgerSource ?? cfgMode ?? "preview";
  return {
    warrantyId,
    deviceId: String(raw.deviceId),
    buyerPkh: String(raw.buyerPkh),
    sellerPkh: String(raw.sellerPkh),
    inspectorPkh: String(raw.inspectorPkh),
    policyHash: String(raw.policyHash),
    evidenceCommitment: String(raw.evidenceCommitment),
    collateralLovelace: String(raw.collateralLovelace ?? "25000000"),
    expiryMs: Number(raw.expiryMs),
    state: String(raw.state) as Warranty["state"],
    utxoRef: String(raw.utxoRef ?? ""),
    txHash: String(raw.txHash ?? ""),
    policySummary: meta?.policySummary,
    simulated: false,
    ledgerSource,
    isEmulator,
    ...(settlement
      ? {
          settlementReceipt: {
            state: String(settlement.state) as "PAID" | "REFUNDED",
            txHash: String(settlement.txHash),
            outputIndex: Number(settlement.outputIndex),
            recipientAddress: String(settlement.recipientAddress),
            collateralLovelace: String(settlement.collateralLovelace ?? "25000000"),
            ...(typeof settlement.claimId === "string"
              ? { claimId: settlement.claimId }
              : {}),
            ...(typeof settlement.claimEvidenceCommitment === "string"
              ? { claimEvidenceCommitment: settlement.claimEvidenceCommitment }
              : {}),
          },
        }
      : {}),
  };
}

function mapCardanoClaim(
  raw: Record<string, unknown>,
  meta: StoredClaimMeta | undefined,
  isEmulator: boolean
): Claim {
  const claimId = String(raw.claimId);
  const rawStatus = String(raw.status ?? "OPEN");
  const status: Claim["status"] =
    rawStatus === "OPEN" && raw.overdue === true
      ? "OVERDUE"
      : (rawStatus as Claim["status"]);
  return {
    claimId,
    warrantyId: String(raw.warrantyId),
    evidenceId: meta?.evidenceId ?? `onchain-claim-${claimId.slice(0, 12)}`,
    status,
    openedAt: Number(raw.openedAt),
    resolutionDeadlineMs: Number(raw.resolutionDeadlineMs),
    decisionTxHash:
      typeof raw.decisionTxHash === "string"
        ? raw.decisionTxHash
        : meta?.decisionTxHash ?? null,
    decisionNote: meta?.decisionNote,
    simulated: false,
    isEmulator,
  };
}

export async function listCardanoWarrantiesAndClaims(): Promise<{
  warranties: Warranty[];
  claims: Claim[];
  isEmulator: boolean;
}> {
  const singleton = getSingleton();
  const { cfg, adapter } = await createLucidAndAdapter();
  const liveWarranties = await adapter.listWarranties();
  const liveClaims = await adapter.listClaims();

  const warrantiesById = new Map<string, Warranty>();
  for (const w of liveWarranties) {
    const id = String(w.warrantyId);
    singleton.knownWarrantyIds.add(id);
    warrantiesById.set(
      id,
      mapCardanoWarranty(w, singleton.warrantyMeta.get(id), undefined, cfg.providerMode)
    );
  }

  for (const knownId of singleton.knownWarrantyIds) {
    if (warrantiesById.has(knownId)) continue;
    try {
      const settled = await adapter.getWarrantyState(knownId);
      if (settled) {
        warrantiesById.set(
          knownId,
          mapCardanoWarranty(
            settled.warranty,
            singleton.warrantyMeta.get(knownId),
            settled.settlement as unknown as Record<string, unknown> | undefined,
            cfg.providerMode
          )
        );
      }
    } catch {
      // Ignore unreachable historical record
    }
  }

  const claimsById = new Map<string, Claim>();
  for (const c of liveClaims) {
    const id = String(c.claimId);
    claimsById.set(id, mapCardanoClaim(c, singleton.claimMeta.get(id), cfg.isEmulator));
  }
  for (const [claimId, meta] of singleton.claimMeta.entries()) {
    if (claimsById.has(claimId)) continue;
    if (meta.statusOverride === "REJECTED") {
      claimsById.set(claimId, {
        claimId,
        warrantyId: meta.warrantyId,
        evidenceId: meta.evidenceId,
        status: "REJECTED",
        openedAt: meta.openedAtMs,
        resolutionDeadlineMs: meta.openedAtMs + 60_000,
        decisionTxHash: meta.decisionTxHash ?? null,
        decisionNote: meta.decisionNote,
        simulated: false,
        isEmulator: cfg.isEmulator,
      });
    } else if (meta.decisionTxHash) {
      claimsById.set(claimId, {
        claimId,
        warrantyId: meta.warrantyId,
        evidenceId: meta.evidenceId,
        status: "APPROVED",
        openedAt: meta.openedAtMs,
        resolutionDeadlineMs: meta.openedAtMs + 60_000,
        decisionTxHash: meta.decisionTxHash,
        decisionNote: meta.decisionNote,
        simulated: false,
        isEmulator: cfg.isEmulator,
      });
    }
  }

  return {
    warranties: Array.from(warrantiesById.values()),
    claims: Array.from(claimsById.values()),
    isEmulator: cfg.isEmulator,
  };
}

export async function getCardanoWarrantyDetails(warrantyId: string): Promise<{
  warranty: Warranty;
  claims: Claim[];
} | null> {
  if (!HEX_64.test(warrantyId)) {
    return null;
  }
  const singleton = getSingleton();
  const { cfg, adapter } = await createLucidAndAdapter();
  const details = await adapter.getWarrantyState(warrantyId);
  if (!details) return null;

  singleton.knownWarrantyIds.add(warrantyId);
  const warranty = mapCardanoWarranty(
    details.warranty,
    singleton.warrantyMeta.get(warrantyId),
    details.settlement as unknown as Record<string, unknown> | undefined,
    cfg.providerMode
  );

  const mappedClaims = details.claims.map((c) =>
    mapCardanoClaim(c, singleton.claimMeta.get(String(c.claimId)), cfg.isEmulator)
  );
  for (const meta of singleton.claimMeta.values()) {
    if (
      meta.warrantyId === warrantyId &&
      meta.statusOverride === "REJECTED" &&
      !mappedClaims.some((c) => c.claimId === meta.claimId)
    ) {
      mappedClaims.push({
        claimId: meta.claimId,
        warrantyId,
        evidenceId: meta.evidenceId,
        status: "REJECTED",
        openedAt: meta.openedAtMs,
        resolutionDeadlineMs: meta.openedAtMs + 60_000,
        decisionTxHash: meta.decisionTxHash ?? null,
        decisionNote: meta.decisionNote,
        simulated: false,
        isEmulator: cfg.isEmulator,
      });
    }
  }

  return { warranty, claims: mappedClaims };
}

async function selectBrowserWalletOnLucid(
  lucid: LucidInstance,
  walletAddress: string
) {
  const utxos = await lucid.utxosAt(walletAddress);
  lucid.selectWallet.fromAddress(walletAddress, utxos);
}

export async function fundCardanoWarranty(input: {
  deviceId: string;
  actorPkh: string;
  buyerPkh: string;
  sellerPkh: string;
  inspectorPkh: string;
  policyHash: string;
  evidenceCommitment: string;
  collateralLovelace: string;
  expiryMs: number;
  resolutionWindowMs?: number;
  policySummary?: string;
  walletAddress?: string;
}): Promise<
  | { mode: "executed"; tx: TxResult; warrantyId: string }
  | {
      mode: "needs_signature";
      unsignedTxCborHex: string;
      warrantyId: string;
      resultingState: "ACTIVE";
    }
> {
  const singleton = getSingleton();
  for (const existing of singleton.warrantyMeta.values()) {
    if (existing.deviceId === input.deviceId) {
      throw new Error(
        `Device "${input.deviceId}" already has warranty "${existing.warrantyId}". Only one warranty per device is allowed.`
      );
    }
  }

  await verifyDeviceEligibleInEvidenceApi(input.deviceId);

  if (input.actorPkh !== input.sellerPkh) {
    throw new Error("Only the named seller wallet can fund this warranty.");
  }

  const { cfg, lucid, adapter, emu, cardanoMod } = await createLucidAndAdapter(
    input.actorPkh
  );

  if (!cfg.isEmulator) {
    if (!input.walletAddress) {
      throw new Error("Connect a Cardano testnet wallet address before funding.");
    }
    await selectBrowserWalletOnLucid(lucid, input.walletAddress);
  }

  const nowMs = emu ? emu.emulator.now() : lucid.slotToUnixTime(lucid.currentSlot());
  const resolutionWindowMs = Math.min(
    Math.max(Number(input.resolutionWindowMs ?? 600_000), 1),
    604_800_000
  );
  if (!Number.isSafeInteger(input.expiryMs) || input.expiryMs <= nowMs) {
    throw new Error("Warranty expiry must be in the future relative to ledger time.");
  }

  const prepared = await adapter.fundWarranty({
    deviceId: input.deviceId,
    sellerPkh: input.sellerPkh,
    buyerPkh: input.buyerPkh,
    inspectorPkh: input.inspectorPkh,
    policyHash: input.policyHash,
    evidenceCommitment: input.evidenceCommitment,
    expiryMs: input.expiryMs,
    resolutionWindowMs,
    collateralLovelace: "25000000",
    complianceStatus: "DOCUMENTED",
  });

  singleton.knownWarrantyIds.add(prepared.warrantyId);
  singleton.warrantyMeta.set(prepared.warrantyId, {
    warrantyId: prepared.warrantyId,
    deviceId: input.deviceId,
    policySummary: input.policySummary?.trim(),
    createdAtMs: Date.now(),
    isEmulator: cfg.isEmulator,
    ledgerSource: cfg.providerMode,
  });

  if (!cfg.isEmulator || !emu) {
    return {
      mode: "needs_signature",
      unsignedTxCborHex: prepared.transaction.toCBOR(),
      warrantyId: prepared.warrantyId,
      resultingState: "ACTIVE",
    };
  }

  const submitted = await cardanoMod.signAndSubmit(prepared);
  emu.emulator.awaitBlock(1);
  const confirmed = await cardanoMod.getTransactionStatus(lucid, submitted);
  if (confirmed.state !== "confirmed") {
    return {
      mode: "executed",
      warrantyId: prepared.warrantyId,
      tx: {
        txHash: confirmed.txHash,
        state: confirmed.state,
        error: confirmed.error,
        warrantyId: prepared.warrantyId,
        isEmulator: true,
        ledgerSource: "emulator",
      },
    };
  }

  return {
    mode: "executed",
    warrantyId: prepared.warrantyId,
    tx: {
      txHash: confirmed.txHash,
      state: "confirmed",
      warrantyId: prepared.warrantyId,
      isEmulator: true,
      ledgerSource: "emulator",
    },
  };
}

export async function openCardanoClaim(input: {
  warrantyId: string;
  actorPkh: string;
  baselineEvidenceId?: string;
  faultCode?: "POWER_FAILURE" | "DISPLAY_FAILURE";
  faultSummary: string;
  walletAddress?: string;
}): Promise<
  | { mode: "executed"; tx: TxResult; warrantyId: string; claimId: string; privateEvidenceId: string }
  | {
      mode: "needs_signature";
      unsignedTxCborHex: string;
      warrantyId: string;
      claimId: string;
      resultingState: "CLAIM_OPEN";
      privateEvidenceId: string;
    }
> {
  if (!HEX_64.test(input.warrantyId)) {
    throw new Error("Warranty ID must be 64 lowercase hex characters.");
  }
  if (!input.faultSummary || input.faultSummary.trim().length < 10) {
    throw new Error("Private fault summary must be at least 10 characters.");
  }

  const singleton = getSingleton();
  const { cfg, lucid, adapter, emu, cardanoMod } = await createLucidAndAdapter(
    input.actorPkh
  );

  const live = await adapter.getWarrantyState(input.warrantyId);
  if (!live || live.warranty.state !== "ACTIVE") {
    throw new Error("Claims can only be opened on ACTIVE warranties.");
  }
  const deviceId = String(live.warranty.deviceId);
  if (input.baselineEvidenceId) {
    const passport = await fetchEvidencePassport(deviceId);
    if (!passport.inspections.some((i) => i.evidenceId === input.baselineEvidenceId)) {
      throw new Error(
        `Baseline evidence "${input.baselineEvidenceId}" does not belong to device "${deviceId}".`
      );
    }
  }

  if (!cfg.isEmulator) {
    if (!input.walletAddress) {
      throw new Error("Connect the named buyer Cardano testnet wallet first.");
    }
    await selectBrowserWalletOnLucid(lucid, input.walletAddress);
  }

  const prepared = await adapter.openClaim({ warrantyId: input.warrantyId });
  const privateEvidenceId = `claim-ev-${prepared.claimId.slice(0, 12)}-${randomBytes(3).toString("hex")}`;

  singleton.claimMeta.set(prepared.claimId, {
    claimId: prepared.claimId,
    warrantyId: input.warrantyId,
    deviceId,
    baselineEvidenceId: input.baselineEvidenceId,
    evidenceId: privateEvidenceId,
    faultCode: input.faultCode ?? "POWER_FAILURE",
    faultSummary: input.faultSummary.trim(),
    openedAtMs: Date.now(),
    isEmulator: cfg.isEmulator,
  });

  if (!cfg.isEmulator || !emu) {
    return {
      mode: "needs_signature",
      unsignedTxCborHex: prepared.transaction.toCBOR(),
      warrantyId: input.warrantyId,
      claimId: prepared.claimId,
      resultingState: "CLAIM_OPEN",
      privateEvidenceId,
    };
  }

  const submitted = await cardanoMod.signAndSubmit(prepared);
  emu.emulator.awaitBlock(1);
  const confirmed = await cardanoMod.getTransactionStatus(lucid, submitted);

  return {
    mode: "executed",
    warrantyId: input.warrantyId,
    claimId: prepared.claimId,
    privateEvidenceId,
    tx: {
      txHash: confirmed.txHash,
      state: confirmed.state,
      error: confirmed.error,
      warrantyId: input.warrantyId,
      claimId: prepared.claimId,
      isEmulator: true,
      ledgerSource: "emulator",
    },
  };
}

async function getOrCreateDemoAdjudicator(
  upstream: string,
  adminToken: string
): Promise<DemoServerAdjudicator> {
  const singleton = getSingleton();
  if (singleton.demoAdjudicator) {
    const check = await fetch(
      `${upstream}/v1/inspectors/${encodeURIComponent(singleton.demoAdjudicator.issuerId)}`,
      { redirect: "error", signal: AbortSignal.timeout(5_000) }
    );
    if (check.ok) {
      const pub = (await check.json()) as { status: string };
      if (pub.status === "ACTIVE") {
        return singleton.demoAdjudicator;
      }
    }
    singleton.demoAdjudicator = undefined;
  }

  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const publicKeyPem = publicKey.export({ type: "spki", format: "pem" }).toString();
  const privateKeyPem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();

  const res = await fetch(`${upstream}/v1/inspectors`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      name: "TrueCircuit Adjudicator Bridge (Demo)",
      publicKey: publicKeyPem,
    }),
    redirect: "error",
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) {
    throw new Error(`Failed to enroll demo claim adjudicator in Member 2 (HTTP ${res.status}).`);
  }
  const enrolled = (await res.json()) as {
    id: string;
    keyId: string;
    accessToken: string;
  };
  singleton.demoAdjudicator = {
    issuerId: enrolled.id,
    keyId: enrolled.keyId,
    accessToken: enrolled.accessToken,
    privateKeyPem,
    publicKeyPem,
  };
  return singleton.demoAdjudicator;
}

function canonicalizeForClaimDigest(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalizeForClaimDigest).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalizeForClaimDigest(v)}`).join(",")}}`;
}

async function computeClaimDigestBuffer(report: Record<string, unknown>): Promise<Buffer> {
  const { createHash } = await import("node:crypto");
  return createHash("sha256")
    .update("trustnexus.claim-evidence.v1\0", "utf8")
    .update(canonicalizeForClaimDigest(report), "utf8")
    .digest();
}

/**
 * Connects Member 2's Claim Assignment + Private Claim Evidence + Verified
 * ClaimEvidenceExport to Member 1's Cardano claim workflow.
 */
async function ensureVerifiedClaimExport(input: {
  claimId: string;
  warrantyId: string;
  deviceId: string;
  evidenceId?: string;
  faultCode?: "POWER_FAILURE" | "DISPLAY_FAILURE";
  signedSubmission?: Record<string, unknown>;
  inspectorToken?: string;
  issuerId?: string;
}): Promise<ClaimEvidenceExport> {
  const singleton = getSingleton();
  const meta = singleton.claimMeta.get(input.claimId);
  if (meta?.claimExport) {
    return meta.claimExport;
  }

  const upstream = getEvidenceUpstream();
  const adminToken = (process.env.EVIDENCE_ADMIN_TOKEN ?? "").trim();
  const integrationToken = (process.env.EVIDENCE_INTEGRATION_TOKEN ?? "").trim();
  if (!HEX_64.test(integrationToken)) {
    throw new Error(
      "Server configuration requires EVIDENCE_INTEGRATION_TOKEN (64 lowercase hex) to retrieve verified ClaimEvidenceExport from Member 2."
    );
  }

  const { cardanoMod } = await loadCardanoModules();
  const resolvedEvidenceId =
    input.evidenceId?.trim() || meta?.evidenceId || `claim-ev-${input.claimId.slice(0, 12)}`;

  // If external signed submission + inspectorToken were provided, assign & submit directly;
  // otherwise use the server's enrolled demo adjudicator keypair when EVIDENCE_ADMIN_TOKEN is present.
  const usedEvidenceId = resolvedEvidenceId;

  if (input.signedSubmission && input.inspectorToken && input.issuerId) {
    if (!HEX_64.test(adminToken)) {
      throw new Error("EVIDENCE_ADMIN_TOKEN is required on server to register claim assignment.");
    }
    const assignRes = await fetch(`${upstream}/v1/claims/assignments`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        claimId: input.claimId,
        warrantyId: input.warrantyId,
        passportId: input.deviceId,
        issuerId: input.issuerId,
      }),
      redirect: "error",
      signal: AbortSignal.timeout(8_000),
    });
    if (!assignRes.ok && assignRes.status !== 409) {
      throw new Error(`Member 2 claim assignment failed (HTTP ${assignRes.status}).`);
    }

    const subRes = await fetch(`${upstream}/v1/claims/evidence`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${input.inspectorToken.trim()}`,
      },
      body: JSON.stringify(input.signedSubmission),
      redirect: "error",
      signal: AbortSignal.timeout(8_000),
    });
    if (!subRes.ok && subRes.status !== 409) {
      throw new Error(`Member 2 claim evidence submission failed (HTTP ${subRes.status}).`);
    }
  } else {
    // Check if Member 2 already has this verified export; otherwise assign & sign via demo adjudicator
    let alreadyExported: ClaimEvidenceExport | null = null;
    try {
      alreadyExported = await cardanoMod.getClaimEvidence({
        baseUrl: upstream,
        token: integrationToken,
        claimId: input.claimId,
        evidenceId: usedEvidenceId,
      });
    } catch {
      alreadyExported = null;
    }

    if (!alreadyExported) {
      if (!HEX_64.test(adminToken)) {
        throw new Error(
          "Configure EVIDENCE_ADMIN_TOKEN and EVIDENCE_INTEGRATION_TOKEN on the Next.js server (or submit signed claim evidence first) before deciding Cardano claims."
        );
      }
      const adj = await getOrCreateDemoAdjudicator(upstream, adminToken);
      const assignRes = await fetch(`${upstream}/v1/claims/assignments`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          claimId: input.claimId,
          warrantyId: input.warrantyId,
          passportId: input.deviceId,
          issuerId: adj.issuerId,
        }),
        redirect: "error",
        signal: AbortSignal.timeout(8_000),
      });
      if (!assignRes.ok && assignRes.status !== 409) {
        throw new Error(`Member 2 claim assignment failed (HTTP ${assignRes.status}).`);
      }

      const report = {
        claimId: input.claimId,
        warrantyId: input.warrantyId,
        passportId: input.deviceId,
        evidenceId: usedEvidenceId,
        observedAtMs: Date.now(),
        faultCode: input.faultCode ?? meta?.faultCode ?? "POWER_FAILURE",
        saltHex: randomBytes(32).toString("hex"),
      };
      const digest = await computeClaimDigestBuffer(report);
      const signatureBase64 = sign(null, digest, adj.privateKeyPem).toString("base64");

      const subRes = await fetch(`${upstream}/v1/claims/evidence`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adj.accessToken}`,
        },
        body: JSON.stringify({
          report,
          keyId: adj.keyId,
          signatureBase64,
        }),
        redirect: "error",
        signal: AbortSignal.timeout(8_000),
      });
      if (!subRes.ok) {
        throw new Error(`Member 2 private claim evidence submission failed (HTTP ${subRes.status}).`);
      }
    }
  }

  const exported = await cardanoMod.getClaimEvidence({
    baseUrl: upstream,
    token: integrationToken,
    claimId: input.claimId,
    evidenceId: usedEvidenceId,
  });

  if (meta) {
    meta.claimExport = exported;
    meta.evidenceId = exported.evidenceId;
  }
  return exported;
}

export async function getPrivateClaimForInspector(
  claimId: string,
  actorPkh: string
): Promise<{
  claimId: string;
  warrantyId: string;
  deviceId: string;
  evidenceId: string;
  faultCode: string;
  faultSummary: string;
  baselineEvidenceId?: string;
} | null> {
  if (!HEX_64.test(claimId) || !HEX_56.test(actorPkh)) {
    throw new Error("Invalid claim ID or inspector PKH.");
  }
  const details = await listCardanoWarrantiesAndClaims();
  const claim = details.claims.find((c) => c.claimId === claimId);
  if (!claim) return null;
  const warranty = details.warranties.find((w) => w.warrantyId === claim.warrantyId);
  if (!warranty || warranty.inspectorPkh !== actorPkh) {
    throw new Error("Forbidden: only the named warranty adjudicator can view private claim details.");
  }
  const meta = getSingleton().claimMeta.get(claimId);
  if (!meta) return null;
  return {
    claimId: meta.claimId,
    warrantyId: meta.warrantyId,
    deviceId: meta.deviceId,
    evidenceId: meta.evidenceId,
    faultCode: meta.faultCode,
    faultSummary: meta.faultSummary,
    baselineEvidenceId: meta.baselineEvidenceId,
  };
}

export async function decideCardanoClaim(input: {
  claimId: string;
  warrantyId: string;
  actorPkh: string;
  decision: "APPROVE" | "REJECT";
  decisionReason: string;
  walletAddress?: string;
  recipientAddress?: string;
  evidenceId?: string;
}): Promise<
  | { mode: "executed"; tx: TxResult; claimExport: ClaimEvidenceExport }
  | {
      mode: "needs_signature";
      unsignedTxCborHex: string;
      warrantyId: string;
      claimId: string;
      resultingState: "PAID" | "ACTIVE";
      claimExport: ClaimEvidenceExport;
      spentEscrowSnapshot?: EmulatorBurnRecord;
    }
> {
  if (!HEX_64.test(input.warrantyId) || !HEX_64.test(input.claimId)) {
    throw new Error("Warranty ID and Claim ID must be 64 lowercase hex characters.");
  }
  const singleton = getSingleton();
  const { cfg, lucid, adapter, emu, cardanoMod } = await createLucidAndAdapter(
    input.actorPkh
  );

  const live = await adapter.getWarrantyState(input.warrantyId);
  if (!live || live.warranty.state !== "CLAIM_OPEN") {
    throw new Error("Claim decision requires an open claim on Cardano.");
  }
  if (input.actorPkh !== String(live.warranty.inspectorPkh)) {
    throw new Error("Only the named inspector/adjudicator can decide this claim.");
  }
  const deviceId = String(live.warranty.deviceId);

  const claimExport = await ensureVerifiedClaimExport({
    claimId: input.claimId,
    warrantyId: input.warrantyId,
    deviceId,
    evidenceId: input.evidenceId,
  });

  if (!cfg.isEmulator) {
    if (!input.walletAddress) {
      throw new Error("Connect the named adjudicator Cardano testnet wallet first.");
    }
    await selectBrowserWalletOnLucid(lucid, input.walletAddress);
  }

  const recipientAddress =
    input.decision === "APPROVE"
      ? input.recipientAddress ?? (emu ? emu.accounts.buyer.address : undefined)
      : undefined;

  const escrowInputsBeforeBurn = emu
    ? await lucid.utxosAtWithUnit(
        adapter.scriptAddress,
        adapter.policyId + input.warrantyId
      )
    : [];

  const prepared = await adapter.decideClaim({
    warrantyId: input.warrantyId,
    claimId: input.claimId,
    decision: input.decision,
    evidence: claimExport,
    recipientAddress,
  });

  const claimMeta = singleton.claimMeta.get(input.claimId);
  if (claimMeta) {
    claimMeta.decisionNote = input.decisionReason.trim();
  }

  if (!cfg.isEmulator || !emu) {
    return {
      mode: "needs_signature",
      unsignedTxCborHex: prepared.transaction.toCBOR(),
      warrantyId: input.warrantyId,
      claimId: input.claimId,
      resultingState: prepared.resultingState,
      claimExport,
    };
  }

  const submitted = await cardanoMod.signAndSubmit(prepared);
  emu.emulator.awaitBlock(1);
  const confirmed = await cardanoMod.getTransactionStatus(lucid, submitted);

  if (confirmed.state === "confirmed") {
    if (claimMeta) {
      claimMeta.decisionTxHash = confirmed.txHash;
      if (input.decision === "REJECT") {
        claimMeta.statusOverride = "REJECTED";
      }
    }
    if (input.decision === "APPROVE" && recipientAddress) {
      const buyerUtxos = await lucid.utxosAt(recipientAddress);
      emu.burns.set(adapter.policyId + input.warrantyId, {
        txHash: confirmed.txHash,
        inputs: escrowInputsBeforeBurn,
        outputs: buyerUtxos,
      });
    }
  }

  return {
    mode: "executed",
    claimExport,
    tx: {
      txHash: confirmed.txHash,
      state: confirmed.state,
      error: confirmed.error,
      warrantyId: input.warrantyId,
      claimId: input.claimId,
      isEmulator: true,
      ledgerSource: "emulator",
    },
  };
}

export async function refundCardanoWarranty(input: {
  warrantyId: string;
  actorPkh: string;
  walletAddress?: string;
}): Promise<
  | { mode: "executed"; tx: TxResult }
  | {
      mode: "needs_signature";
      unsignedTxCborHex: string;
      warrantyId: string;
      resultingState: "REFUNDED";
    }
> {
  if (!HEX_64.test(input.warrantyId)) {
    throw new Error("Warranty ID must be 64 lowercase hex characters.");
  }
  const { cfg, lucid, adapter, emu, cardanoMod } = await createLucidAndAdapter(
    input.actorPkh
  );

  const live = await adapter.getWarrantyState(input.warrantyId);
  if (!live || live.warranty.state !== "ACTIVE") {
    throw new Error("Seller refund requires an ACTIVE warranty (open claims block refund).");
  }
  if (input.actorPkh !== String(live.warranty.sellerPkh)) {
    throw new Error("Only the named seller wallet can refund an expired warranty.");
  }

  if (!cfg.isEmulator) {
    if (!input.walletAddress) {
      throw new Error("Connect the named seller Cardano testnet wallet first.");
    }
    await selectBrowserWalletOnLucid(lucid, input.walletAddress);
  }

  const recipientAddress = emu ? emu.accounts.seller.address : input.walletAddress;
  const escrowInputsBeforeBurn = emu
    ? await lucid.utxosAtWithUnit(
        adapter.scriptAddress,
        adapter.policyId + input.warrantyId
      )
    : [];

  const prepared = await adapter.refundWarranty({
    warrantyId: input.warrantyId,
    recipientAddress,
  });

  if (!cfg.isEmulator || !emu) {
    return {
      mode: "needs_signature",
      unsignedTxCborHex: prepared.transaction.toCBOR(),
      warrantyId: input.warrantyId,
      resultingState: "REFUNDED",
    };
  }

  const submitted = await cardanoMod.signAndSubmit(prepared);
  emu.emulator.awaitBlock(1);
  const confirmed = await cardanoMod.getTransactionStatus(lucid, submitted);

  if (confirmed.state === "confirmed" && recipientAddress) {
    const sellerUtxos = await lucid.utxosAt(recipientAddress);
    emu.burns.set(adapter.policyId + input.warrantyId, {
      txHash: confirmed.txHash,
      inputs: escrowInputsBeforeBurn,
      outputs: sellerUtxos,
    });
  }

  return {
    mode: "executed",
    tx: {
      txHash: confirmed.txHash,
      state: confirmed.state,
      error: confirmed.error,
      warrantyId: input.warrantyId,
      isEmulator: true,
      ledgerSource: "emulator",
    },
  };
}

export async function submitSignedCardanoTx(input: {
  unsignedTxCborHex: string;
  witnessSetCborHex: string;
  warrantyId: string;
  claimId?: string;
}): Promise<TxResult> {
  const { cfg, lucid } = await createLucidAndAdapter();
  if (cfg.isEmulator) {
    throw new Error("Emulator transactions are signed locally by the emulator role.");
  }
  const signed = await lucid
    .fromTx(input.unsignedTxCborHex)
    .assemble([input.witnessSetCborHex])
    .complete();
  const txHash = await signed.submit();
  return {
    txHash,
    state: "submitted",
    warrantyId: input.warrantyId,
    claimId: input.claimId,
    isEmulator: false,
    ledgerSource: cfg.providerMode,
  };
}

export async function pollCardanoTxStatus(input: {
  txHash: string;
  warrantyId: string;
  claimId?: string;
  resultingState: string;
}): Promise<TxResult> {
  const { cfg, lucid, cardanoMod } = await createLucidAndAdapter();
  const status = await cardanoMod.getTransactionStatus(lucid, {
    txHash: input.txHash,
    warrantyId: input.warrantyId,
    claimId: input.claimId,
    resultingState: input.resultingState,
    state: "submitted",
  });
  return {
    txHash: status.txHash,
    state: status.state,
    error: status.error,
    warrantyId: status.warrantyId,
    claimId: status.claimId,
    isEmulator: cfg.isEmulator,
    ledgerSource: cfg.providerMode,
  };
}

export async function advanceEmulatorLedger(slots: number): Promise<{
  nowMs: number;
  currentSlot: number;
}> {
  const cfg = getCardanoServerConfig();
  if (!cfg.isEmulator) {
    throw new Error("Advancing slots is only available in local Cardano emulator mode.");
  }
  if (!Number.isSafeInteger(slots) || slots < 1 || slots > 100_000) {
    throw new Error("Slots to advance must be between 1 and 100,000.");
  }
  const emu = await getOrInitEmulator();
  emu.emulator.awaitSlot(slots);
  const lucid = await createLucidAndAdapter();
  return {
    nowMs: emu.emulator.now(),
    currentSlot: lucid.lucid.currentSlot(),
  };
}

export function resetCardanoEmulatorForTests() {
  const singleton = getSingleton();
  singleton.emulatorState = undefined;
  singleton.warrantyMeta.clear();
  singleton.claimMeta.clear();
  singleton.knownWarrantyIds.clear();
  singleton.demoAdjudicator = undefined;
}
