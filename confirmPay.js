"use strict";

// Auto-confirm logic: runs after review.js
(function () {
  let lastVisitedUrl = location.href;

  function handleAutoConfirmPage(url) {
    if (url.includes("ewallet-confirm")) {
      console.log("E-wallet confirm page detected");

      chrome.storage.local.get("autoConfirm", (data) => {
        if (data.autoConfirm === true) {
          let cancelBtn = document.querySelector(".mob-bot-btn.search_btn");
          if (cancelBtn) {
            cancelBtn.click();
            cancelBtn.dispatchEvent(new Event("change", { bubbles: true }));
          }
        } else {
          console.log("autoConfirm is not enabled, skipping auto-click");
        }
      });
    }
  }

  setInterval(() => {
    if (location.href !== lastVisitedUrl) {
      lastVisitedUrl = location.href;
      handleAutoConfirmPage(lastVisitedUrl);
    }
  }, 500);

  // First load
  handleAutoConfirmPage(location.href);
})();
