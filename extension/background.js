// Opens the side panel on icon click and keeps a badge with the number of payments waiting for you.
const API = "http://127.0.0.1:3001";

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

async function updateBadge() {
  try {
    const res = await fetch(`${API}/proposals`);
    const proposals = await res.json();
    const waiting = proposals.filter(
      (p) => p.status === "pending" && p.guardian && p.guardian.verdict !== "red" && !p.history.some((h) => h.actor === "human" && h.action === "sign"),
    ).length;
    await chrome.action.setBadgeText({ text: waiting ? String(waiting) : "" });
    await chrome.action.setBadgeBackgroundColor({ color: "#A663CC" });
  } catch {
    await chrome.action.setBadgeText({ text: "" });
  }
}

chrome.runtime.onInstalled.addListener(() => chrome.alarms.create("badge", { periodInMinutes: 0.5 }));
chrome.runtime.onStartup.addListener(() => chrome.alarms.create("badge", { periodInMinutes: 0.5 }));
chrome.alarms.onAlarm.addListener((a) => a.name === "badge" && updateBadge());
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg === "badge") return void updateBadge();
  // "Buy with Guardian" on a shop page: open the panel on that tab (the click is the user gesture) and hand over the product.
  if (msg && msg.type === "buy" && sender.tab) {
    chrome.sidePanel.open({ tabId: sender.tab.id }).catch(() => {});
    chrome.storage.session.set({ pendingBuy: { ...msg.product, tabId: sender.tab.id, at: Date.now() } });
  }
});
updateBadge();
