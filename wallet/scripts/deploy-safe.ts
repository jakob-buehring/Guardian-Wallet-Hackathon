import Safe from "@safe-global/protocol-kit";
import { createWalletClient, http, isAddressEqual } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { avalancheFuji } from "viem/chains";
import { ADDR, KEYS, PREDICTED_SAFE, publicClient, RPC_URL, snowtraceTx } from "../src/config.ts";

const EXPECTED_SAFE = "0x8F9EB3a1CFC2998768559225a113eF2950dD1565";

const safe = await Safe.init({ provider: RPC_URL, signer: KEYS.guardian, predictedSafe: PREDICTED_SAFE });
const predicted = await safe.getAddress();
if (!isAddressEqual(predicted, EXPECTED_SAFE)) {
  throw new Error(`Predicted Safe ${predicted} does not match expected ${EXPECTED_SAFE}`);
}

if (await safe.isSafeDeployed()) {
  console.log(predicted);
  process.exit(0);
}

const guardianAvax = await publicClient.getBalance({ address: ADDR.guardian });
if (guardianAvax === 0n) {
  throw new Error(
    `Guardian ${ADDR.guardian} has 0 AVAX. Fund it at the Builder Hub faucet (build.avax.network) or with an organizer coupon.`,
  );
}

const deploymentTx = await safe.createSafeDeploymentTransaction();
const account = privateKeyToAccount(KEYS.guardian);
const walletClient = createWalletClient({ account, chain: avalancheFuji, transport: http(RPC_URL) });
const hash = await walletClient.sendTransaction({
  to: deploymentTx.to,
  value: BigInt(deploymentTx.value),
  data: deploymentTx.data,
});
const receipt = await publicClient.waitForTransactionReceipt({ hash });
if (receipt.status !== "success") throw new Error(`Safe deploy failed: ${snowtraceTx(hash)}`);

const deployed = await Safe.init({ provider: RPC_URL, signer: KEYS.guardian, safeAddress: predicted });
if (!(await deployed.isSafeDeployed())) throw new Error(`Safe ${predicted} is not deployed after tx ${hash}`);

const owners = await deployed.getOwners();
const threshold = await deployed.getThreshold();
const ownersOk =
  owners.length === 2 &&
  owners.some((o) => isAddressEqual(o, ADDR.human)) &&
  owners.some((o) => isAddressEqual(o, ADDR.guardian));
if (!ownersOk) throw new Error(`Unexpected owners: ${owners.join(", ")}`);
if (threshold !== 2) throw new Error(`Unexpected threshold: ${threshold}`);

console.log(predicted);
console.log(snowtraceTx(hash));
console.log(`Add to .env: SAFE_ADDRESS=${predicted}`);
