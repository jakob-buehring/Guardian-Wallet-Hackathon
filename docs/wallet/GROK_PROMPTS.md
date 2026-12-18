# Wallet: prompts for Grok Build

Paste each prompt into Grok Build (`grok` in the repo folder), **in order**. Each one builds on the branch before it.
Grok reads the repo itself, so the prompts point at files instead of repeating them.
After each prompt, run that prompt's test (see `TESTING` at the bottom). Only ask Claude if a test fails: paste just the failing output.

---

## Prompt 1: package, config, deploy and balances

```text
Read AGENTS.md, docs/wallet/RESEARCH.md and tools/scratch-check/wallet-proof.mjs first. wallet-proof.mjs is proven working code: copy its patterns, do not invent other Safe APIs.

Git: run `git switch -c wallet/deploy-safe wallet/research`. Commit at the end. Do NOT push.
Security: never open, cat or print .env or any private key. Only run scripts that load it.

Build a new folder `wallet/` (TypeScript, ESM, run with tsx, no build step):
1. wallet/package.json: type module; deps @safe-global/protocol-kit@^8.0.13, viem@^2.58.14, dotenv; devDeps tsx, typescript, @types/node. Scripts: "balances": "tsx scripts/balances.ts", "deploy": "tsx scripts/deploy-safe.ts", "test": "tsx --test test/*.test.ts". Run npm install.
2. wallet/.gitignore: node_modules/, data/proposals.json
3. wallet/src/config.ts: load the repo-root .env (dotenv with path ../.env relative to this file). Export RPC_URL, USDC (address), CHAIN_ID 43113, KEYS {human, guardian, shopper}, ADDR (derived with privateKeyToAddress), SAFE_ADDRESS (may be empty), publicClient (viem, avalancheFuji), PREDICTED_SAFE = { safeAccountConfig: { owners: [ADDR.human, ADDR.guardian], threshold: 2 }, safeDeploymentConfig: { saltNonce: "1" } } (must match wallet-proof.mjs exactly), snowtraceTx(hash) => https://testnet.snowtrace.io/tx/<hash>. Throw a clear error if a key is missing.
4. wallet/scripts/balances.ts: print the AVAX balance of human, guardian, shopper, and the predicted Safe address (Safe.init with PREDICTED_SAFE), whether it is deployed, and its USDC balance (6 decimals).
5. wallet/scripts/deploy-safe.ts: Safe.init({ provider: RPC_URL, signer: KEYS.guardian, predictedSafe: PREDICTED_SAFE }). If already deployed: print the address and stop. Else check guardian AVAX > 0 (clear error naming the faucet if 0), createSafeDeploymentTransaction(), send it with a viem wallet client from the guardian account, wait for the receipt, re-init with safeAddress, assert owners = [human, guardian] and threshold = 2, print the address, the Snowtrace link and the line "Add to .env: SAFE_ADDRESS=<address>". Expected address: 0x8F9EB3a1CFC2998768559225a113eF2950dD1565.
Keep it minimal. Run `npm run balances` (it must work without gas) and commit.
```

## Prompt 2: proposals, signatures, execute

```text
Read docs/wallet/RESEARCH.md (sections 1, 2b and 4) and tools/scratch-check/wallet-proof.mjs. Reuse wallet/src/config.ts.

Git: run `git switch -c wallet/core wallet/deploy-safe`. Commit at the end. Do NOT push. Never open or print .env or keys.

1. wallet/src/store.ts: proposals in wallet/data/proposals.json (create the folder and file if missing). Type Proposal = { id (crypto.randomUUID), safeTxHash, txData (SafeTransactionData with all bigint/number values as strings), signatures: Record<address, signatureHex>, proposer: "shopper"|"human", to, amountUsdc, memo, status: "pending"|"rejected"|"executed"|"stale", rejectReason?, executedTxHash?, createdAt }. Functions: listProposals, getProposal(id), saveProposal(p).
2. wallet/src/safe.ts. Use the rebuild pattern from RESEARCH.md 2b exactly.
   - getSafe(key): Safe.init with SAFE_ADDRESS. Throw if SAFE_ADDRESS is empty.
   - proposePayment({ to, amountUsdc, memo, proposer }): USDC transfer data with parseUnits(amount, 6). createTransaction with the shopper's or human's key. Store the proposal. Return { id, safeTxHash }.
   - addSignature(id, role: "human"|"guardian"): rebuild with that owner's key. REFUSE if the rebuilt safeTxHash differs from the stored one. signTransaction, store sig.data under sig.signer.
   - reject(id, reason).
   - execute(id): require status pending and signatures from BOTH owners. Require the stored nonce to equal safe.getNonce(); otherwise set status "stale" and throw. Rebuild with the guardian key, addSignature(new EthSafeSignature(...)) for each, executeTransaction, wait for the receipt, store executedTxHash, status executed. Return the Snowtrace link.
3. wallet/scripts/demo-pay.ts (npm script "demo-pay"): argv amount (default 1), recipient (default ADDR.shopper). propose as shopper, sign human, sign guardian, execute, print each step and the link.
4. wallet/test/store.test.ts (node:test, offline): a proposal round-trips through the store; addSignature refuses when the stored safeTxHash was tampered with (mock or a predicted Safe from config, no RPC writes).
Run `npm test` and commit.
```

## Prompt 3: Guardian checks (decode, simulate, recipient)

```text
Read docs/wallet/RESEARCH.md sections 4.5, 4.6 and 5 and tools/scratch-check/wallet-proof.mjs. Reuse wallet/src/config.ts and store.ts.

Git: run `git switch -c wallet/guardian-checks wallet/core`. Commit at the end. Do NOT push. Never open or print .env or keys.

1. wallet/data/blocklist.json: ["0x00000000000000000000000000000000DeaDBeef"] (the phishing shop). wallet/data/shops.json: [{ "name": "Demo Shop", "address": "0x000000000000000000000000000000000000bEEF" }]. Both are committed.
2. wallet/src/checks.ts:
   - decode(txData, safeAddress) => { calls: [{ to, functionName|null, args }], risk: "green"|"yellow"|"red", reasons: string[] }. Use viem decodeFunctionData with erc20Abi plus fragments for permit, increaseAllowance, setApprovalForAll, transferFrom, and the Safe owner/module functions (addOwnerWithThreshold, removeOwner, swapOwner, changeThreshold, enableModule, disableModule, setGuard, setFallbackHandler). Unwrap multiSend with decodeMultiSendData from protocol-kit and check every inner call.
     RED: approve or increaseAllowance >= 1e30 or maxUint256, permit, setApprovalForAll(true), transferFrom, any call with to == safeAddress, operation == 1 (delegatecall), a recipient on the blocklist, an unknown selector.
     YELLOW: a USDC transfer to a recipient not in shops.json.
     GREEN: a USDC transfer to a known shop.
     Reasons are short plain-English sentences (shown to the user).
   - simulate(txData, safeAddress) => { ok, revertReason?, returnData? } via publicClient.call({ account: safeAddress, to, data, value }). Add the comment: "success does NOT mean safe: approve(MAX) simulates as success".
   - checkRecipient(address) => { blocklisted, knownShop, paidBefore }. paidBefore = number of USDC transfers from SAFE_ADDRESS to that address via GET https://api.routescan.io/v2/network/testnet/evm/43113/etherscan/api?module=account&action=tokentx&contractaddress=<USDC>&address=<SAFE_ADDRESS>. Cache 30 s. On a network error return paidBefore: null, never throw.
3. wallet/test/checks.test.ts (offline, decode only): a transfer to the shop is green; a transfer to a new address is yellow; approve(x, maxUint256) is red; setApprovalForAll is red; addOwnerWithThreshold to the Safe is red; delegatecall is red; an unknown selector is red; a multiSend hiding an approve(MAX) is red.
4. wallet/scripts/check-demo.ts (npm script "check-demo"): print decode + simulate + checkRecipient for a 12 USDC shop payment and for approve(phishing, MAX), using the predicted Safe address when SAFE_ADDRESS is empty.
Run `npm test` and `npm run check-demo`, then commit.
```

---

## TESTING (manual, by Rodi)

Before Prompt 1:
1. Get Fuji AVAX for the **Guardian** `0x63Dc7930667294b623BD6ab02BdEB94CF64De643` (it pays all gas). Builder Hub faucet at build.avax.network, or an organizer coupon. 0.5 AVAX is plenty.

After Prompt 1:
2. In `wallet/`, run `npm run balances`. It shows the Guardian's AVAX and Safe `0x8F9E…1565`, not deployed.
3. Run `npm run deploy`. It prints `0x8F9EB3a1CFC2998768559225a113eF2950dD1565`. Open the Snowtrace link.
4. Put `SAFE_ADDRESS=0x8F9EB3a1CFC2998768559225a113eF2950dD1565` into the root `.env`.
5. faucet.circle.com, Avalanche Fuji: send test USDC **to the Safe address**. Run `npm run balances` again: the Safe has USDC.

After Prompt 2:
6. `npm test` passes.
7. `npm run demo-pay -- 1`: four steps, then a Snowtrace link. On Snowtrace you see a 1 USDC transfer from the Safe. Run `npm run balances`: the Safe has 1 USDC less.
8. Open `wallet/data/proposals.json`: status `executed`, 2 signatures.

After Prompt 3:
9. `npm test` passes (all decode cases).
10. `npm run check-demo`: the shop payment is GREEN, simulation ok. The phishing approve is RED with reasons, and the simulation shows success. That is expected and a demo point.

Each prompt leaves a branch (`wallet/deploy-safe` → `wallet/core` → `wallet/guardian-checks`). Check with `git log --oneline -3`. Do not push until you decide to. The devops person merges.

At the end, one short review by Claude, on **Sonnet** (`/model`) to save usage: "review wallet/src/safe.ts and wallet/src/checks.ts against docs/wallet/RESEARCH.md". This is the only Claude step.
