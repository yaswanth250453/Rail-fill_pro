"use strict";

console.log("RAILFILL REVIEW SCRIPT LOADED");

let lastVisitedUrl = location.href;

// Detect SPA URL changes
setInterval(() => {
  if (location.href !== lastVisitedUrl) {
    lastVisitedUrl = location.href;
    console.log("URL changed to:", lastVisitedUrl);
    handlePageRoute(lastVisitedUrl);
  }
}, 500);

// Run on first load too
handlePageRoute(location.href);

function handlePageRoute(url) {
  if (url.includes("reviewBooking")) {
    console.log("REVIEW PAGE LOGIC RUNNING");
    autoClickReviewContinue();
  }
}

function autoClickReviewContinue() {
  const observer = new MutationObserver(() => {
    const button = [...document.querySelectorAll("button")].find(
      (btn) =>
        btn.innerText.includes("Continue") || btn.innerText.includes("Pay")
    );

    if (button && !button.disabled) {
      console.log("Review continue button found, clicking");
      button.click();
      observer.disconnect();
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });
}
