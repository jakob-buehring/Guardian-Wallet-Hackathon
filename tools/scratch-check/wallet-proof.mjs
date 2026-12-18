// Wallet research proof: runs the risky parts of the wallet flow on Fuji WITHOUT spending gas.
// Run from repo root: node tools/scratch-check/wallet-proof.mjs   (needs .env with the 3 test keys; prints addresses only)
import "dotenv/config";
import Safe, { EthSafeSignature, calculateSafeTransactionHash } from "@safe-global/protocol-kit";
import {
  createPublicClient, http, encodeFunctionData, decodeFunctionData, erc20Abi, maxUint256,
  parseUnits, recoverAddress, toFunctionSelector, isAddressEqual,
} from "viem";
import { avalancheFuji } from "viem/chains";
import { privateKeyToAddress } from "viem/accounts";

const RPC = process.env.AVAX_RPC_URL;
const USDC = process.env.USDC_ADDRESS;
const K = { human: process.env.HUMAN_PRIVATE_KEY, guardian: process.env.GUARDIAN_PRIVATE_KEY, shopper: process.env.SHOPPER_PRIVATE_KEY };
const A = Object.fromEntries(Object.entries(K).map(([k, v]) => [k, privateKeyToAddress(v)]));
const SHOP = "0x000000000000000000000000000000000000bEEF";
const ATTACKER = "0x00000000000000000000000000000000DeaDBeef";
const client = createPublicClient({ chain: avalancheFuji, transport: http(RPC) });
const ok = (c, m) => console.log(c ? "PASS" : "FAIL", m);

// 1. Predicted Safe (owners Human + Guardian, threshold 2). Not deployed: no gas.
const predictedSafe = { safeAccountConfig: { owners: [A.human, A.guardian], threshold: 2 }, safeDeploymentConfig: { saltNonce: "1" } };
const asShopper = await Safe.init({ provider: RPC, signer: K.shopper, predictedSafe });
const safeAddress = await asShopper.getAddress();
console.log("predicted Safe:", safeAddress, "deployed:", await asShopper.isSafeDeployed());

// 2. Shopper proposes 12 USDC to the shop (Shopper is not an owner; building does not sign).
const data = encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [SHOP, parseUnits("12", 6)] });
const proposed = await asShopper.createTransaction({ transactions: [{ to: USDC, value: "0", data }] });
const safeTxHash = await asShopper.getTransactionHash(proposed);
const stored = JSON.parse(JSON.stringify({ safeTxHash, txData: proposed.data })); // what the backend keeps
console.log("safeTxHash:", safeTxHash, "nonce:", stored.txData.nonce);

// 3. Each owner rebuilds from the stored JSON, checks the hash, signs.
async function rebuild(sdk, txData) {
  const { to, value, data, operation, ...options } = txData;
  return sdk.createTransaction({ transactions: [{ to, value, data, operation }], options });
}
const sigs = {};
for (const who of ["human", "guardian"]) {
  const sdk = await Safe.init({ provider: RPC, signer: K[who], predictedSafe });
  const tx = await rebuild(sdk, stored.txData);
  ok((await sdk.getTransactionHash(tx)) === stored.safeTxHash, `${who}: rebuilt tx has the same safeTxHash`);
  const signed = await sdk.signTransaction(tx);
  const sig = signed.getSignature(A[who]);
  sigs[who] = { signer: sig.signer, data: sig.data };
  ok(isAddressEqual(await recoverAddress({ hash: safeTxHash, signature: sig.data }), A[who]), `${who}: signature recovers to owner`);
}

// 4. Offline hash = SDK hash (backend can verify without RPC).
const offline = calculateSafeTransactionHash(safeAddress, stored.txData, "1.4.1", 43113n);
ok(offline === safeTxHash, "calculateSafeTransactionHash matches getTransactionHash");

// 5. Executor rebuilds with both stored signatures.
const exec = await Safe.init({ provider: RPC, signer: K.guardian, predictedSafe });
const final = await rebuild(exec, stored.txData);
for (const s of Object.values(sigs)) final.addSignature(new EthSafeSignature(s.signer, s.data));
ok(final.signatures.size === 2, `2 signatures attached, encoded length ${(final.encodedSignatures().length - 2) / 2} bytes`);
console.log("  (executeTransaction needs the deployed + funded Safe and Guardian gas: not run here)");

// 6. Decode: drainer vs. normal payment.
const drainer = encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [ATTACKER, maxUint256] });
for (const [name, d] of [["payment", data], ["drainer", drainer]]) {
  const { functionName, args } = decodeFunctionData({ abi: erc20Abi, data: d });
  const red = functionName === "approve" && args[1] === maxUint256;
  console.log(`decode ${name}: ${functionName}(${args.map(String).join(", ")}) -> ${red ? "RED" : "ok"}`);
}
try { decodeFunctionData({ abi: erc20Abi, data: "0xdeadbeef" }); } catch { ok(true, "unknown selector throws -> treat as unknown call"); }

// 7. Simulate as the Safe (eth_call with from = Safe).
for (const [name, d] of [["payment", data], ["drainer", drainer]]) {
  try { const r = await client.call({ account: safeAddress, to: USDC, data: d }); console.log(`simulate ${name}: success, returns ${r.data}`); }
  catch (e) { console.log(`simulate ${name}: REVERT -> ${e.shortMessage ?? e.message}`.split("\n")[0]); }
}

// 8. Zodiac Delay + factory: are the functions we need in the deployed bytecode?
const DELAY = "0xd54895B1121A2eE3f37b502F507631FA1331BED6";
const FACTORY = "0x000000000000aDdB49795b0f9bA5BC298cDda236";
const want = {
  [DELAY]: ["setUp(bytes)", "enableModule(address)", "execTransactionFromModule(address,uint256,bytes,uint8)",
    "executeNextTx(address,uint256,bytes,uint8)", "setTxCooldown(uint256)", "setTxExpiration(uint256)", "setTxNonce(uint256)",
    "txCooldown()", "txNonce()", "queueNonce()", "skipExpired()"],
  [FACTORY]: ["deployModule(address,bytes,uint256)"],
};
for (const [addr, fns] of Object.entries(want)) {
  const code = (await client.getCode({ address: addr })).toLowerCase();
  for (const f of fns) ok(code.includes("63" + toFunctionSelector(f).slice(2)), `${addr === DELAY ? "Delay" : "Factory"} has ${f} (${toFunctionSelector(f)})`);
}
