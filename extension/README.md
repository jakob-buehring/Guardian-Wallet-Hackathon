# Guardian Wallet: Chrome extension

A Phantom-style side panel for the Guardian Wallet. You type what you want to buy. The Shopping agent finds the product and buys a gift card for it (most shops don't take crypto). The Guardian agent checks the payment, and you approve it. Avalanche Fuji testnet, test USDC only.

## Run it

1. Start the wallet API (needs the root `.env`):
   ```powershell
   cd wallet
   npm run api
   ```
2. In Chrome open `chrome://extensions`, switch on **Developer mode** (top right), click **Load unpacked** and choose this `extension/` folder.
3. Pin the Guardian Wallet icon, click it: the side panel opens.
4. Type "travel mug" (or click an example) and **Find it**.

## What you see

- **Approval card:** item, shop, gift card, store, what you pay, and the Guardian's verdict (green: approved, yellow: it asks you, red: blocked). Approve signs as the human and executes the Safe transaction on Fuji.
- **Order delivered:** the gift card code (click to show), what was left on the card, and the Snowtrace link.
- **Red demo:** "video game". The cheapest card store, CardsCheap24, asks for an unlimited token approval. The Guardian blocks it and nothing is paid.
- **Activity:** all gift card orders and payments. The icon badge counts payments waiting for you.

## Buy from any real shop page

On a product page (any site with standard product data: JSON-LD `Product` or `og`/`itemprop` price tags) a **Buy with Guardian** button appears bottom-right. It reads the real name and price and opens the side panel with that product. Demo scale: 1 € = 0.10 test USDC (up to 250 €, so the test wallet can pay). The shop takes no crypto, so the agent buys a gift card for that site from GiftHub; the purchase itself is simulated.

When the Guardian blocks a payment, that tab shows a full-screen red "Guardian blocked this payment" screen with its reasons.

The panel explains itself: a 5-step progress bar (Find, Gift card, Guardian, You, On-chain), the Guardian's checks ticking in live (decode, recipient, dry run, budget), and after paying an on-chain proof card (block, gas in AVAX, signed by You and Guardian, 2 of 2).

## How it works

- Plain HTML/CSS/JS, Manifest V3, no build step. `panel.*` is the side panel, `background.js` opens it and keeps the badge.
- It only calls the local wallet API (`http://127.0.0.1:3001`). It holds no keys. The human's signature is still made by the wallet API (demo shortcut; real keys in the extension are the next step).
- All agent text is rendered as text, never as HTML.
- Preview as a web page for development: serve this folder and open `panel.html?api=http://127.0.0.1:3001`.
