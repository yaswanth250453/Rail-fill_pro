// background.js — RailFill Pro service worker
chrome.runtime.onInstalled.addListener(() => {
  console.log("[RailFill Pro] Installed");
});

chrome.runtime.onMessage.addListener((req, sender, sendResponse) => {
  if (req.action === "injectContent") {
    chrome.scripting.executeScript(
      { target: { tabId: req.tabId }, files: ["captchaSolver.js"] },
      () => { sendResponse({ ok: !chrome.runtime.lastError }); }
    );
    return true;
  }
});
