import { getAddressDetails } from "@lucid-evolution/lucid";
import { checkHex, collateral, decodeReceipt } from "./data.js";

/**
 * Read the unique state token's burn and the transaction that spent it.
 * Keep the project ID on the server or in the local CLI process.
 */
export function createBlockfrostSettlementHistory({ network, projectId }) {
  if (network !== "Preview" && network !== "Preprod") {
    throw new Error("Blockfrost settlement history requires Cardano Preview or Preprod");
  }
  if (typeof projectId !== "string" || !projectId.trim()) {
    throw new Error("A testnet Blockfrost project ID is required for settlement history");
  }
  const baseUrl = `https://cardano-${network.toLowerCase()}.blockfrost.io/api/v0`;

  async function read(path, allowUnknownAsset = false) {
    const response = await fetch(baseUrl + path, {
      headers: { project_id: projectId },
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (allowUnknownAsset && response.status === 404) return null;
    if (!response.ok) throw new Error(`Blockfrost settlement lookup failed (HTTP ${response.status})`);
    return response.json();
  }

  return {
    network,
    async getBurn(unit) {
      checkHex(unit, 60, "Warranty state asset");
      const history = await read(`/assets/${unit}/history?order=desc&count=1`, true);
      if (history === null) return null;
      if (!Array.isArray(history)) throw new Error("Blockfrost returned invalid asset history");
      const [latest] = history;
      if (!latest || latest.action === "minted") return null;
      if (latest.action !== "burned" || latest.amount !== "1") {
        throw new Error("Unexpected warranty state token burn");
      }
      const txHash = latest.tx_hash;
      checkHex(txHash, 32, "Settlement transaction hash");
      const [transaction, tx] = await Promise.all([
        read(`/txs/${txHash}`),
        read(`/txs/${txHash}/utxos`),
      ]);
      if (transaction.hash !== txHash || transaction.valid_contract !== true) {
        throw new Error("Blockfrost did not confirm a valid warranty settlement transaction");
      }
      if (tx.hash !== txHash || !Array.isArray(tx.inputs) || !Array.isArray(tx.outputs)) {
        throw new Error("Blockfrost returned invalid settlement transaction outputs");
      }

      return {
        txHash,
        inputs: tx.inputs
          .filter((input) => !input.collateral && !input.reference)
          .map((input) => toOutput(input, input.tx_hash)),
        outputs: tx.outputs
          .filter((output) => !output.collateral)
          .map((output) => toOutput(output, txHash)),
      };
    },
  };
}

function toOutput(row, txHash) {
  return {
    txHash,
    outputIndex: row.output_index,
    address: row.address,
    datum: row.inline_datum ?? undefined,
    assets: Object.fromEntries(row.amount.map(({ unit, quantity }) => [unit, BigInt(quantity)])),
    scriptRef: row.reference_script_hash ?? undefined,
  };
}

export function findPayoutReceipt(outputs, warranty, claim) {
  const state = claim ? "PAID" : "REFUNDED";
  const payee = claim ? warranty.buyerPkh : warranty.sellerPkh;

  for (const output of outputs) {
    if (output.assets.lovelace !== collateral || Object.keys(output.assets).length !== 1) continue;
    const receipt = decodeReceipt(output.datum);
    if (receipt?.warrantyId !== warranty.warrantyId || receipt.state !== state ||
        receipt.claimId !== claim?.claimId) continue;
    const { paymentCredential } = getAddressDetails(output.address);
    if (paymentCredential?.type !== "Key" || paymentCredential.hash !== payee) continue;

    return {
      ...receipt,
      txHash: output.txHash,
      outputIndex: output.outputIndex,
      recipientAddress: output.address,
      collateralLovelace: collateral.toString(),
    };
  }
  throw new Error("Settlement transaction is missing the verified warranty payout receipt");
}
