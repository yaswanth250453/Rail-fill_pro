"use strict";

chrome.storage.local.get(["paymentMethod", "paytm_upi_local_v7", "upi"], (data) => {
  const paymentMethod = data.paymentMethod;
  const currentUrl    = location.href;
  console.log("[RailFill] paymentMethod:", paymentMethod, "| url:", currentUrl);

  // ─── Shared helper: poll DOM until selector found, then run cb ───────────────
  function waitForEl(selector, cb, interval = 200, maxWait = 15000) {
    let waited = 0;
    const t = setInterval(() => {
      const el = document.querySelector(selector);
      if (el) { clearInterval(t); cb(el); return; }
      waited += interval;
      if (waited >= maxWait) { clearInterval(t); console.warn("[RailFill] Timeout:", selector); }
    }, interval);
  }

  // ─── Shared helper: poll DOM until XPath found, then run cb ──────────────────
  function waitForXPath(xpath, cb, interval = 200, maxWait = 15000) {
    let waited = 0;
    const t = setInterval(() => {
      const el = document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
      if (el) { clearInterval(t); cb(el); return; }
      waited += interval;
      if (waited >= maxWait) { clearInterval(t); console.warn("[RailFill] XPath timeout:", xpath); }
    }, interval);
  }

  // ════════════════════════════════════════════════════════════════
  // CARD  →  IRCTC: E-Wallet → Continue
  // Exactly mirrors the original reference script logic
  // ════════════════════════════════════════════════════════════════
  if (paymentMethod === "card" && currentUrl.includes("irctc.co.in")) {
    let lastUrl = currentUrl;
    let ewalletSelected = false;

    function selectEwallet() {
      // Use MutationObserver exactly as the reference — Angular renders bank-type divs async
      const observer = new MutationObserver(() => {
        const eWalletOption = [...document.querySelectorAll(".bank-type")].find(
          (el) => el.innerText.includes("E-Wallet")
        );
        if (eWalletOption) {
          eWalletOption.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }));
          eWalletOption.dispatchEvent(new Event("change", { bubbles: true }));
          ewalletSelected = true;
          console.log("[Card] E-Wallet clicked");

          setTimeout(() => {
            const sltbtn = document.querySelector('button.mob-bot-btn.search_btn[style*="background"]');
            if (sltbtn) {
              sltbtn.click();
              sltbtn.dispatchEvent(new Event("change", { bubbles: true }));
              console.log("[Card] Continue clicked after eWallet");
            }
          }, 100);

          observer.disconnect();
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }

    function handlePage(url) {
      if (url.includes("bkgPaymentOptions") && !ewalletSelected) {
        console.log("[Card] Payment page detected");
        selectEwallet();
      }
    }

    setInterval(() => {
      if (location.href !== lastUrl) {
        lastUrl = location.href;
        handlePage(lastUrl);
      }
    }, 500);
    handlePage(currentUrl);
  }

  // ════════════════════════════════════════════════════════════════
  // UPI-PAYTM  →  IRCTC: BHIM/UPI → Paytm sub-option → Pay & Book
  //             →  paytmpayments.com: fill UPI ID → Proceed
  // Sequential: click BHIM/UPI first, wait for Angular re-render,
  // then find Paytm, then find Pay & Book button
  // ════════════════════════════════════════════════════════════════
  else if (paymentMethod === "upi-paytm") {

    // ── IRCTC side ──────────────────────────────────────────────
    if (currentUrl.includes("irctc.co.in")) {
      let lastUrl = currentUrl;
      let irctcDone = false;

      function runPaytmStepsOnIRCTC() {
        // Step 1: wait for BHIM/UPI bank-type to appear, click it
        waitForEl("#pay-type .bank-type", () => {
          const upiOption = [...document.querySelectorAll("#pay-type .bank-type")].find(
            (el) => el.innerText.includes("BHIM/ UPI")
          );
          if (!upiOption) { console.warn("[Paytm] BHIM/UPI option not found"); return; }

          upiOption.click();
          upiOption.dispatchEvent(new Event("change", { bubbles: true }));
          console.log("[Paytm] BHIM/UPI clicked — waiting for sub-options to render...");

          // Step 2: Angular re-renders sub-options after ~500ms, then find Paytm
          setTimeout(() => {
            waitForEl("div.bank-text span", () => {
              const paytmOption = [...document.querySelectorAll("div.bank-text span")].find(
                (el) => el.innerText.includes("PAYTM")
              );
              if (!paytmOption) { console.warn("[Paytm] PAYTM sub-option not found"); return; }

              const paytmBox = paytmOption.closest(".border-all");
              if (paytmBox) paytmBox.click();
              console.log("[Paytm] Paytm box clicked");

              // Step 3: click Pay & Book
              setTimeout(() => {
                const payBookBtn = [...document.querySelectorAll("button")].find(
                  (btn) => btn.innerText.trim() === "Pay & Book"
                );
                if (payBookBtn) {
                  payBookBtn.click();
                  payBookBtn.dispatchEvent(new Event("change", { bubbles: true }));
                  console.log("[Paytm] Pay & Book clicked");
                  irctcDone = true;
                } else {
                  console.warn("[Paytm] Pay & Book button not found");
                }
              }, 400);
            });
          }, 600);
        });
      }

      function handlePaytmPage(url) {
        if (url.includes("bkgPaymentOptions") && !irctcDone) {
          runPaytmStepsOnIRCTC();
        }
      }

      setInterval(() => {
        if (location.href !== lastUrl) {
          lastUrl = location.href;
          handlePaytmPage(lastUrl);
        }
      }, 500);
      handlePaytmPage(currentUrl);
    }

    // ── Paytm payment page side ──────────────────────────────────
    if (currentUrl.includes("paytmpayments.com")) {
      let currentUpiId = data.paytm_upi_local_v7 || "";

      chrome.storage.onChanged.addListener((changes, ns) => {
        if (ns === "local" && changes.paytm_upi_local_v7)
          currentUpiId = changes.paytm_upi_local_v7.newValue;
      });

      function isVisible(el) {
        if (!el) return false;
        const s = window.getComputedStyle(el);
        return s.display !== "none" && s.visibility !== "hidden";
      }

      function processPaytmPayment() {
        let upiFilledAndConfirmed = false;

        const poll = setInterval(() => {
          if (!currentUpiId) return;

          // Select UPI mode on Paytm page
          const upiSection    = document.querySelector("#ptm-upi");
          const fallbackRadio = document.querySelector('input[name="upiMode"][value="UPI"]');
          const isMobile      = window.innerWidth <= 768 || /Mobi|Android/i.test(navigator.userAgent);

          if (isMobile && fallbackRadio) {
            if (!fallbackRadio.checked) fallbackRadio.click();
            else fallbackRadio.closest("label")?.click();
          } else if (upiSection) {
            const radio = upiSection.querySelector('input[type="radio"]');
            if (radio && !radio.checked) radio.click();
            else upiSection.click();
          } else if (fallbackRadio) {
            if (!fallbackRadio.checked) fallbackRadio.click();
            else fallbackRadio.closest("label")?.click();
          }

          // Fill UPI ID input — only proceed AFTER value is confirmed set
          const input = document.querySelector('input[type="text"]');
          if (input && isVisible(input)) {
            if (!upiFilledAndConfirmed) {
              // Step 1: fill the UPI input
              input.focus();
              const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
              nativeSetter ? nativeSetter.call(input, currentUpiId) : (input.value = currentUpiId);

              [
                { type: "keydown",  keyCode: 13 },
                { type: "keypress", keyCode: 13 },
                { type: "keyup",    keyCode: 13 },
                { type: "input" },
                { type: "change" },
                { type: "blur" },
              ].forEach((ev) => {
                const e = new Event(ev.type, { bubbles: true, cancelable: true });
                if (ev.keyCode) { e.keyCode = ev.keyCode; e.which = ev.keyCode; }
                input.dispatchEvent(e);
              });

              // Step 2: wait a tick then confirm value is set before allowing Proceed click
              setTimeout(() => {
                if (input.value === currentUpiId) {
                  upiFilledAndConfirmed = true;
                  console.log("[Paytm] UPI filled & confirmed:", currentUpiId);
                } else {
                  // Angular may have reset it — force-set once more
                  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
                  setter ? setter.call(input, currentUpiId) : (input.value = currentUpiId);
                  input.dispatchEvent(new Event("input",  { bubbles: true }));
                  input.dispatchEvent(new Event("change", { bubbles: true }));
                  upiFilledAndConfirmed = true;
                  console.log("[Paytm] UPI force-confirmed:", currentUpiId);
                }
              }, 300);

              return; // don't click Proceed this tick — wait for confirmation
            }

            // Step 3: UPI confirmed — now click Proceed / Pay button
            const proceedBtn = [...document.querySelectorAll("button")].find((b) => {
              if (!isVisible(b)) return false;
              const t = (b.innerText || b.textContent || "").toLowerCase();
              return t.includes("pay") || t.includes("proceed");
            });

            if (proceedBtn && !proceedBtn.disabled) {
              proceedBtn.querySelector("span")?.click();
              proceedBtn.click();
              clearInterval(poll);
              console.log("[Paytm] Proceed clicked after UPI confirmed");
            }
          }
        }, 80);

        setTimeout(() => clearInterval(poll), 30000);
      }

      processPaytmPayment();
    }
  }

  // ════════════════════════════════════════════════════════════════
  // UPI-IPAY  →  IRCTC: click iPay/Multiple Payment bank option
  //           →  irctcipay.com: fill #vpaCheck → click #upi-sbmt
  // ════════════════════════════════════════════════════════════════
  else if (paymentMethod === "upi-ipay") {

    // ── IRCTC side ──────────────────────────────────────────────
    if (currentUrl.includes("irctc.co.in")) {
      let lastUrl = currentUrl;
      let irctcDone = false;

      function selectIPayOnIRCTC() {
        waitForEl(".bank-type", () => {
          const iPayOption = [...document.querySelectorAll(".bank-type")].find(
            (el) => el.innerText.includes("iPay") || el.innerText.includes("Multiple Payment")
          );
          if (!iPayOption) { console.warn("[iPay] Bank option not found"); return; }
          iPayOption.click();
          iPayOption.dispatchEvent(new Event("change", { bubbles: true }));
          console.log("[iPay] Bank option clicked");
          irctcDone = true;
        });
      }

      function handleIPayPage(url) {
        if (url.includes("bkgPaymentOptions") && !irctcDone) selectIPayOnIRCTC();
      }

      setInterval(() => {
        if (location.href !== lastUrl) {
          lastUrl = location.href;
          handleIPayPage(lastUrl);
        }
      }, 500);
      handleIPayPage(currentUrl);
    }

    // ── irctcipay.com side ───────────────────────────────────────
    if (currentUrl.includes("irctcipay.com")) {
      let currentUpiId = data.upi || "";

      chrome.storage.onChanged.addListener((changes, ns) => {
        if (ns === "local" && changes.upi) currentUpiId = changes.upi.newValue;
      });

      function fillIPayUpi() {
        if (!currentUpiId) { setTimeout(fillIPayUpi, 500); return; }

        waitForEl('input[name="VPA"]#vpaCheck', (input) => {
          input.focus();
          input.value = currentUpiId;
          input.dispatchEvent(new Event("input", { bubbles: true }));
          console.log("[iPay] UPI filled:", currentUpiId);

          waitForEl("#upi-sbmt", (btn) => {
            btn.click();
            console.log("[iPay] Submit clicked");
          });
        });
      }

      if (document.readyState === "complete") fillIPayUpi();
      else window.addEventListener("load", fillIPayUpi, { once: true });
    }
  }

  // ════════════════════════════════════════════════════════════════
  // UPI-PHONEPE  →  IRCTC: XPath step-chain with angular-aware clicks
  //              →  phonepe.com: fill UPI → Verify → Proceed
  // Exactly as given in the reference 298-line script
  // ════════════════════════════════════════════════════════════════
  else if (paymentMethod === "upi-phonepe") {

    // ── IRCTC side ──────────────────────────────────────────────
    if (currentUrl.includes("irctc.co.in")) {
      let lastUrl = currentUrl;
      let irctcDone = false;

      function angularClick(element, done) {
        const rect = element.getBoundingClientRect();
        const x    = rect.left + rect.width  * (0.35 + Math.random() * 0.3);
        const y    = rect.top  + rect.height * (0.35 + Math.random() * 0.3);
        const opts = (extra = {}) => ({
          bubbles: true, cancelable: true,
          clientX: x, clientY: y,
          screenX: x + window.screenX, screenY: y + window.screenY,
          view: window, ...extra
        });
        element.scrollIntoView({ behavior: "smooth", block: "center" });
        setTimeout(() => {
          element.dispatchEvent(new MouseEvent("mouseover",  opts()));
          element.dispatchEvent(new MouseEvent("mouseenter", opts()));
          try { element.focus(); } catch(e) {}
          setTimeout(() => {
            element.dispatchEvent(new MouseEvent("mousedown", opts({ buttons: 1 })));
            setTimeout(() => {
              element.dispatchEvent(new MouseEvent("mouseup", opts({ buttons: 0 })));
              element.dispatchEvent(new MouseEvent("click",   opts()));
              element.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true, cancelable: true }));
              element.dispatchEvent(new KeyboardEvent("keyup",   { key: "Enter", code: "Enter", keyCode: 13, bubbles: true }));
              if (done) setTimeout(done, 80 + Math.random() * 100);
            }, 60 + Math.random() * 70);
          }, 50 + Math.random() * 60);
        }, 60 + Math.random() * 40);
      }

      const irctcSteps = [
        "//div[contains(@class,'bank-type') and .//span[contains(text(),'Multiple Payment Service')]]",
        "//div[contains(@class,'border-all') and contains(@class,'link') and .//img[contains(@src,'116.png')]]",
        "//button[contains(@class,'btn-primary') and contains(.,'Pay') and contains(@class,'hidden-xs')]",
        '//button[@id="submitId"]',
      ];

      function runPhonePeIRCTCSteps() {
        let idx = 0;
        function next() {
          if (idx >= irctcSteps.length) { irctcDone = true; return; }
          waitForXPath(irctcSteps[idx], (el) => {
            setTimeout(() => {
              angularClick(el, () => {
                idx++;
                setTimeout(next, 300 + Math.random() * 200);
              });
            }, 80 + Math.random() * 70);
          });
        }
        next();
      }

      function handlePhonePeIRCTCPage(url) {
        if (url.includes("bkgPaymentOptions") && !irctcDone) runPhonePeIRCTCSteps();
      }

      setInterval(() => {
        if (location.href !== lastUrl) {
          lastUrl = location.href;
          handlePhonePeIRCTCPage(lastUrl);
        }
      }, 500);
      handlePhonePeIRCTCPage(currentUrl);
    }

    // ── PhonePe payment page side ────────────────────────────────
    if (currentUrl.includes("phonepe.com")) {
      let currentUpiId = data.upi || "";

      chrome.storage.onChanged.addListener((changes, ns) => {
        if (ns === "local" && changes.upi) currentUpiId = changes.upi.newValue;
      });

      function fastSetInput(el, value) {
        const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
        nativeSetter.call(el, value);
        ["input", "change", "blur"].forEach((evt) =>
          el.dispatchEvent(new Event(evt, { bubbles: true }))
        );
      }

      function fastClick(el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        setTimeout(() => {
          ["mouseover", "mousedown", "mouseup", "click"].forEach((type) =>
            el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }))
          );
        }, 80);
      }

      const phonePeSteps = [
        { xpath: '//input[@placeholder="example@ybl"][@id="upi-collect-input"]', isInput: true },
        { xpath: '//button[@id="upi-collect-verify"]' },
        { xpath: '//button[@id="proceed-btn"]' },
      ];

      function runPhonePeSteps() {
        if (!currentUpiId) { setTimeout(runPhonePeSteps, 500); return; }
        let idx = 0;

        function next() {
          if (idx >= phonePeSteps.length) { console.log("[PhonePe] Done"); return; }
          const step = phonePeSteps[idx];

          waitForXPath(step.xpath, (el) => {
            if (step.isInput) fastSetInput(el, currentUpiId);
            else              fastClick(el);
            idx++;
            // Longer wait after Verify — PhonePe re-renders before Proceed appears
            const delay = (idx === 2) ? (1200 + Math.random() * 800) : (150 + Math.random() * 150);
            setTimeout(next, delay);
          }, 100, 10000);
        }
        next();
      }

      setTimeout(runPhonePeSteps, 800);
    }
  }
});
