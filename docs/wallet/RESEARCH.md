# Wallet module: research notes for agents

Owner: Rodi (Wallet). Written 18.12.2026, before the build.
Read this before writing wallet code. Facts marked **verified** were checked on Fuji or against the installed SDK types. Do not re-research them; use the "How to look things up" section only for things this file does not cover.

## 1. Scope

The wallet module owns:
- the Safe on Avalanche Fuji (owners Human + Guardian, threshold 2; the Shopper is **never** an owner),
- loading keys from `.env` (agent keys only; the Human key lives in the browser in the real app),
- the proposal store and the helpers below.

Interface offered to the Agents and the App (names are the plan, keep them stable):

| Function | Used by | Does |
|---|---|---|
| `createSafe()` | setup script | deploys the Safe once, prints the address for `SAFE_ADDRESS` |
| `proposePayment({ to, amountUsdc, memo, proposer })` | Shopper, App | builds a Safe tx (USDC `transfer`), stores a proposal, returns `{ id, safeTxHash }` |
| `getProposal(id)` | Guardian, App | proposal with tx data, decoded call, signatures, status |
| `decode(id)` | Guardian | decoded calldata plus risk flags (see Recipe 5) |
| `simulate(id)` | Guardian | `eth_call` result: ok / revert reason |
| `addSignature(id, signer)` | Guardian, App | signs the `safeTxHash` with that owner's key and stores the signature |
| `execute(id)` | backend | when 2 owner signatures exist: `execTransaction`, returns the tx hash and a Snowtrace link |

## 2. Verified facts

| Item | Value | Status |
|---|---|---|
| Chain | Avalanche Fuji C-Chain, chain ID `43113`, viem chain `avalancheFuji` | verified |
| RPC | `https://api.avax-test.network/ext/bc/C/rpc` | verified |
| Explorer | `https://testnet.snowtrace.io/tx/<hash>` | verified |
| USDC (Circle test) | `0x5425890298aed601595a70AB815c96711a31Bc65`, **6 decimals** | verified |
| SafeL2 v1.4.1 | `0x29fcB43b46531BcA003ddC8FCB67FFE91900C762` | deployed |
| SafeProxyFactory v1.4.1 | `0x4e1DCf7AD4e460CfD30791CCC4F9c8a4f820ec67` | deployed |
| CompatibilityFallbackHandler v1.4.1 | `0xfd0732Dc9E303f09fCEf3a7388Ad10A83459Ec99` | deployed |
| MultiSendCallOnly v1.4.1 | `0x9641d764fc13c8B624c04430C7356C1C7C8102e2` | deployed |
| Safe v1.3.0 set | all present | deployed |
| Zodiac ModuleProxyFactory | `0x000000000000aDdB49795b0f9bA5BC298cDda236` | deployed |
| Zodiac Delay mastercopy v1.0.1 | `0xd54895B1121A2eE3f37b502F507631FA1331BED6` | deployed |
| Safe Singleton Factory | `0x914d7Fec6aaC8cd542e72Bca78B30650d45643d7` | deployed |
| Multicall3 | `0xcA11bde05977b3631167028862bE2a173976CA11` | deployed |
| Safe Allowance Module | none on 43113 | **missing**: no spending limits; every payment goes through the Guardian |

Protocol Kit finds the Safe contracts on 43113 by itself; no `contractNetworks` config needed.

Test addresses (public, keys only in `.env`): Human `0xB30EF394358a1EBE70C37281Bd5cb27b001927b8`, Shopper `0x033d100734BF92Caae813b54B0Fe24ab6De18Db8`, Guardian `0x63Dc7930667294b623BD6ab02BdEB94CF64De643`.

Funding:
- AVAX (gas): Builder Hub faucet at build.avax.network (account needed) or an organizer/Guild coupon. Max 2 AVAX per day. The Guardian pays gas for deploy and execute, so fund it first.
- USDC: faucet.circle.com, network Avalanche Fuji. Send it to the **Safe** address after deploy.

Explorer API (**verified**: works without an API key, Etherscan format):
`https://api.routescan.io/v2/network/testnet/evm/43113/etherscan/api?module=account&action=txlist&address=<addr>`
and `action=tokentx&contractaddress=<USDC>&address=<addr>` for USDC transfers. Use it for the Guardian's "paid this address before?" check. Free tier is about 1–5 requests per second: cache results. Etherscan's API no longer supports Fuji (since 15.11.2026).

## 2b. Proven in code (no gas): `node tools/scratch-check/wallet-proof.mjs`

The script runs the whole flow up to execution against Fuji, with the real test keys, without sending a transaction. Result on 18.12.: all PASS.
- Predicted Safe (owners Human + Guardian, threshold 2, `saltNonce: "1"`): `0x8F9EB3a1CFC2998768559225a113eF2950dD1565`. Deploying with the same config gives this address; send USDC there only **after** the deploy.
- The Shopper's key can build the proposal (`createTransaction` + `getTransactionHash`) on the undeployed Safe.
- Each owner rebuilds the tx from the stored JSON, gets the **same** `safeTxHash`, and signs. Each signature recovers to its owner with viem `recoverAddress({ hash: safeTxHash, signature })`.
- `calculateSafeTransactionHash(safe, txData, "1.4.1", 43113n)` equals the SDK hash, so the backend can verify proposals offline.
- Both stored signatures re-attach with `addSignature(new EthSafeSignature(signer, data))` (130 bytes encoded). Only `executeTransaction` is untested: it needs the deployed Safe, USDC and Guardian gas.
- Decode: a USDC `transfer` decodes cleanly. `approve(attacker, maxUint256)` is flagged RED. An unknown selector throws.
- **Simulation alone does not catch a drainer.** `eth_call` of `approve(attacker, MAX)` from the Safe **succeeds** (returns `true`). The payment from the empty Safe reverts ("transfer amount exceeds balance"). Decoding catches drainers; simulation catches "will it fail". Good demo talking point: the Guardian uses different tools for different risks.
- Zodiac: the Delay mastercopy bytecode contains `setUp(bytes)`, `enableModule`, `execTransactionFromModule`, `executeNextTx`, `setTxCooldown`, `setTxExpiration`, `setTxNonce`, `txCooldown`, `txNonce`, `queueNonce`, `skipExpired`. The factory contains `deployModule(address,bytes,uint256)`.

Rebuild pattern (proven):
```js
const { to, value, data, operation, ...options } = stored.txData; // options: nonce, safeTxGas, baseGas, gasPrice, gasToken, refundReceiver
const tx = await sdk.createTransaction({ transactions: [{ to, value, data, operation }], options });
```

## 3. API cheat sheet (installed: `@safe-global/protocol-kit` 8.0.13, `viem` 2.58.14)

Protocol Kit (`import Safe, { EthSafeSignature } from '@safe-global/protocol-kit'`):
- `Safe.init({ provider: RPC_URL, signer: PRIVATE_KEY, safeAddress })`: connect to the existing Safe.
- `Safe.init({ provider, signer, predictedSafe: { safeAccountConfig: { owners, threshold: 2 }, safeDeploymentConfig: { saltNonce } } })`: Safe not deployed yet.
- `safe.getAddress()`, `safe.isSafeDeployed()`, `safe.getOwners()`, `safe.getThreshold()`, `safe.getNonce()`, `safe.getModules()`.
- `safe.createSafeDeploymentTransaction()` returns `{ to, value, data }`: send it from a funded EOA with a viem wallet client.
- `safe.connect({ signer: OTHER_KEY })` returns a new instance for another owner, with the same Safe.
- `safe.createTransaction({ transactions: [{ to, value: '0', data }], options?: { nonce } })` returns a `SafeTransaction`.
- `safe.getTransactionHash(tx)`: the `safeTxHash`, our proposal key.
- `safe.signTransaction(tx)` returns a new tx with this signer's EIP-712 signature added.
- `tx.signatures` (a Map), `tx.addSignature(sig)`, `tx.getSignature(addr)`, `tx.encodedSignatures()`.
- `new EthSafeSignature(signerAddress, signatureHex)`: rebuild a stored signature.
- `safe.isValidTransaction(tx)`, `safe.executeTransaction(tx)` returns `{ hash }`.
- `safe.createEnableModuleTx(moduleAddress)`: for the Delay bonus.
- Helpers: `createERC20TokenTransferTransaction(token, to, amount)`, `calculateSafeTransactionHash(safe, txData, version, chainId)`, `decodeMultiSendData(data)`, `buildSignatureBytes(sigs)`.

viem (`import { ... } from 'viem'`):
- `createPublicClient({ chain: avalancheFuji, transport: http(RPC) })`, `createWalletClient({ account, chain, transport })`.
- `privateKeyToAccount(key)` from `viem/accounts`.
- `encodeFunctionData({ abi: erc20Abi, functionName: 'transfer', args: [to, amount] })`.
- `decodeFunctionData({ abi, data })` throws on an unknown selector: treat that as "unknown call".
- `parseUnits('12', 6)`, `formatUnits(x, 6)`.
- `publicClient.call({ account: safeAddress, to, data })`: simulation.
- `publicClient.readContract(...)`, `getBalance`, `getCode`, `waitForTransactionReceipt`.
- `erc20Abi` and `maxUint256` are exported by viem.

## 4. Recipes (steps; write the code from these)

1. **Deploy the Safe (once).** Use `Safe.init` with `predictedSafe` (owners `[HUMAN, GUARDIAN]`, threshold 2, fixed `saltNonce`), then `createSafeDeploymentTransaction()`. The Guardian's viem wallet client sends it. Wait for the receipt, then `Safe.init({ safeAddress })` and check `isSafeDeployed()`, the owners and the threshold. Write the address to `SAFE_ADDRESS`.
2. **Propose a USDC payment.** Build `data = encodeFunctionData(erc20 transfer, [to, parseUnits(amount, 6)])` and `createTransaction({ transactions: [{ to: USDC, value: '0', data }] })`. Store `{ id, safeTxHash, txData: tx.data, signatures: {}, proposer, status: 'pending' }`. Any key can build the tx (the Shopper too); building does not sign. Store `tx.data` as JSON with bigints as strings.
3. **Collect 2 signatures offchain.** For each owner: `Safe.init` with that owner's key, rebuild the tx with the rebuild pattern in 2b, check that `getTransactionHash` equals the stored `safeTxHash` (refuse otherwise), `signTransaction`, then store `sig.signer` and `sig.data`.
4. **Execute.** Rebuild the tx as in step 3, `addSignature(new EthSafeSignature(signer, data))` for both, then `executeTransaction(tx)` with the Guardian as the sender (it pays gas). Wait for the receipt and store the hash and the Snowtrace link.
5. **Detect a drainer (Guardian `decode`).** Use `decodeFunctionData` against `erc20Abi` plus the extra fragments. Flag as RED:
   - `approve` or `increaseAllowance` with a large amount or `maxUint256`, or to an unknown spender;
   - `permit`, `setApprovalForAll(_, true)`, `transferFrom`;
   - any call whose `to` is the Safe itself (`addOwnerWithThreshold`, `removeOwner`, `changeThreshold`, `enableModule`, `setGuard`, `setFallbackHandler`);
   - `operation = 1` (delegatecall);
   - an unknown selector to a non-USDC contract.
   For `multiSend`: `decodeMultiSendData` and check every inner call. GREEN: USDC `transfer` to a known shop within budget. YELLOW: a new recipient or over budget.
6. **Simulate (Guardian `simulate`).** `publicClient.call({ account: SAFE_ADDRESS, to, data, value })`, the inner call as if the Safe sent it. It shows revert or success and the return data only; there is no balance diff. **Proven: a drainer `approve` simulates as success**, so never treat "simulation OK" as "safe". Decoding catches the drainer, the simulation shows "would it work".
7. **Bonus: 7-day exit (Zodiac Delay).**
   - Deploy a Delay proxy via ModuleProxyFactory `deployModule(mastercopy, initializer, saltNonce)`.
   - The initializer is `setUp(abi.encode(owner = Safe, avatar = Safe, target = Safe, cooldown = 604800, expiration = 0))`.
   - Enable it on the Safe with `createEnableModuleTx` (2-of-2 signs).
   - On the Delay, call `enableModule(HUMAN)` (a Safe tx, because the Safe owns the Delay).
   - The Human then calls `execTransactionFromModule` on the Delay to queue the exit. After 7 days anyone calls `executeNextTx`. The owners can veto with `setTxNonce`.
   - For the demo, use a short cooldown (60 s) and say "7 days in production".
   - Check every selector against the repo `gnosisguild/zodiac-modifier-delay` before coding.

## 5. Pitfalls

- The GitHub repo uses **SHA-256** objects. A local `git init` (SHA-1) cannot fetch it: clone instead.
- Node ESM ignores `NODE_PATH`. Run scripts from a folder with its own `node_modules`, or use absolute `file:///` imports.
- USDC has 6 decimals, not 18.
- When rebuilding a tx to sign or execute, the nonce and all fields must match the stored ones, or the hash changes and signatures are invalid. Always compare `safeTxHash` first.
- Two pending proposals cannot both use the same nonce: queue them and execute in nonce order, or rebuild later ones after execution.
- `eth_call` gives no balance diff (unlike Solana's simulate).
- Real x402 needs an EIP-3009 signature from the payer. A Safe payer needs ERC-1271: out of scope. Demo: a 402 JSON response plus a normal Safe USDC transfer.
- GoPlus `address_security` supports Avalanche mainnet (43114), not Fuji. Demo: our own JSON blocklist containing the phishing shop's address. GoPlus only in the pitch.
- Faucet cap: 2 AVAX per day per account.
- **Never** put private keys, seed phrases or `.env` contents into a Grok prompt, a log line or a commit.

## 6. How to look things up (cheapest and most reliable first)

1. **Installed types**: the primary source for our exact versions.
   - `grep -n "<name>" tools/scratch-check/node_modules/@safe-global/protocol-kit/dist/src/Safe.d.ts`
   - other exports: `.../protocol-kit/dist/src/index.d.ts`; viem: `node_modules/viem/_types/`.
2. **Chain facts**: a small viem script next to `tools/scratch-check/check.mjs` (`getCode`, `getBalance`, `readContract`). Run it from the repo root: `node tools/scratch-check/<file>.mjs`.
3. **Docs**:
   - Avalanche: `https://build.avax.network/llms.txt` (index) and `llms-full.txt`.
   - Safe: `https://docs.safe.global/reference-sdk-protocol-kit/...` and the guide `https://docs.safe.global/sdk/protocol-kit/guides/signatures/transactions`.
   - Zodiac Delay: the GitHub repo `gnosisguild/zodiac-modifier-delay`.
4. **Real usage**: `gh search code "<symbol>" --language typescript --limit 10`.
5. **WebSearch**: last, `mode: standard`. Use `extended` only for fresh event, faucet or deadline info.

Record anything new and verified back in this file, on your branch.

## 7. Open questions

- `executeTransaction` on the real Safe: run it once the Guardian has AVAX (Recipes 1 and 4).
- Exact Team1 / Builder Hub submission page for this event (ask the organizers). Known: team, GitHub repo and slides, judged on value proposition, technical complexity and use of Avalanche.
- Organizer faucet coupons for Fuji AVAX?
- Stack decision (all-TS vs. Java/Python plus a TS chain service) is still open in `README.md`. The wallet module is TypeScript either way.

## 8. Grok CLI as an agent runtime (verified 18.12., grok 2.0.21)

- Project MCP servers (`./.grok/config.toml`) start only in a **trusted** folder: pass `--trust`, or run `grok --trust mcp list-tools <name>`. Without it Grok silently falls back to its other tools.
- `--tools` is an **allow-list of built-ins**. `--tools none` is ignored (warning), and `--disallowed-tools` did not remove everything. `--tools TodoWrite` leaves only TodoWrite plus MCP tools. Check with: ask Grok "list your tool names".
- `--system-prompt-override` is ignored on Cursor-managed inference: put the instructions in the prompt.
- Grok also loads the user's global `~/.claude/CLAUDE.md` and skills (e.g. caveman). Tell the agent to ignore style rules.
- `grok inspect` shows what Grok discovers for a folder. `grok mcp doctor` diagnoses MCP servers.
