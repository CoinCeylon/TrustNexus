import {
  Emulator, Lucid, generateEmulatorAccountFromPrivateKey,
} from "@lucid-evolution/lucid";

export async function makeEmulator() {
  const account = () => generateEmulatorAccountFromPrivateKey({ lovelace: 150_000_000n });
  const accounts = [account(), account(), account()];
  const emulator = new Emulator(accounts);
  const wallets = await Promise.all(accounts.map(async ({ privateKey }) => {
    const lucid = await Lucid(emulator, "Custom");
    lucid.selectWallet.fromPrivateKey(privateKey);
    return lucid;
  }));
  const [seller, buyer, adjudicator] = wallets;
  return { emulator, seller, buyer, adjudicator };
}
