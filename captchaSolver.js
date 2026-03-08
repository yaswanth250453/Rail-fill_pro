// captchaSolver.js — IRCTC Captcha Solver (RailFill Pro)
(function () {
  if (window.__cs) return;
  window.__cs = true;

  var IRCTC_URL   = "irctc.co.in";
  var REVIEW_PATH = "reviewBooking";
  var ON_TARGET   = location.href.indexOf(IRCTC_URL) > -1 && location.href.indexOf(REVIEW_PATH) > -1;

  function alive() {
    try { return !!(chrome && chrome.runtime && chrome.runtime.id && chrome.storage && chrome.storage.local); }
    catch (e) { return false; }
  }
  function store(keys, cb) {
    if (!alive()) return cb({});
    try { chrome.storage.local.get(keys, function (r) { cb(r || {}); }); }
    catch (e) { cb({}); }
  }

  function findImg() {
    var all = document.querySelectorAll("img");
    for (var i = 0; i < all.length; i++) {
      var s = all[i].src || all[i].getAttribute("src") || "";
      if (s.indexOf("data:image") === 0 && s.length > 500) return all[i];
    }
    return null;
  }

  function findInput() {
    return document.querySelector("input#captcha") ||
      document.querySelector("input[name='captcha']") ||
      document.querySelector("input[formcontrolname='captcha']") ||
      document.querySelector("input[placeholder*='aptcha' i]");
  }

  function toClipboard(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).catch(function () { legacyCopy(text); });
      } else { legacyCopy(text); }
    } catch (e) { legacyCopy(text); }
  }
  function legacyCopy(text) {
    var t = document.createElement("textarea");
    t.value = text; t.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(t); t.focus(); t.select();
    try { document.execCommand("copy"); } catch (e) {}
    t.remove();
  }

  // ── Keyboard-like typing — fires real keydown/keypress/keyup per char ────
  // Looks like a human typing to anti-bot detection
  function typeIntoInput(el, text, onDone) {
    var proto = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value");

    // Focus and clear first
    el.focus();
    proto.set.call(el, "");
    el.dispatchEvent(new Event("input", { bubbles: true }));

    var chars = text.split("");
    var idx   = 0;

    function typeNext() {
      if (idx >= chars.length) {
        // Final change + blur after all chars typed
        el.dispatchEvent(new Event("change", { bubbles: true }));
        el.dispatchEvent(new FocusEvent("blur", { bubbles: true }));

        // Verify Angular picked it up; re-set if not
        setTimeout(function () {
          if (el.value !== text) {
            proto.set.call(el, text);
            el.dispatchEvent(new Event("input",  { bubbles: true }));
            el.dispatchEvent(new Event("change", { bubbles: true }));
          }
          if (onDone) onDone();
        }, 80);
        return;
      }

      var ch      = chars[idx];
      var keyCode = ch.charCodeAt(0);

      // keydown
      el.dispatchEvent(new KeyboardEvent("keydown", {
        key: ch, code: "Key" + ch.toUpperCase(),
        keyCode: keyCode, which: keyCode,
        bubbles: true, cancelable: true
      }));
      // keypress
      el.dispatchEvent(new KeyboardEvent("keypress", {
        key: ch, code: "Key" + ch.toUpperCase(),
        keyCode: keyCode, which: keyCode,
        charCode: keyCode, bubbles: true, cancelable: true
      }));

      // Update value char by char via native setter so Angular sees each keystroke
      proto.set.call(el, text.slice(0, idx + 1));
      el.dispatchEvent(new Event("input", { bubbles: true }));

      // keyup
      el.dispatchEvent(new KeyboardEvent("keyup", {
        key: ch, code: "Key" + ch.toUpperCase(),
        keyCode: keyCode, which: keyCode,
        bubbles: true
      }));

      idx++;
      // Random delay 40-110ms between keystrokes — human-like rhythm
      setTimeout(typeNext, 40 + Math.random() * 70);
    }

    typeNext();
  }

  // ── Image preprocessing ──────────────────────────────────────
  function preprocessImage(b64, cb) {
    var img = new Image();
    img.onload = function () {
      var c = document.createElement("canvas");
      c.width = img.width * 2; c.height = img.height * 2;
      var ctx = c.getContext("2d");
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0, c.width, c.height);
      var d = ctx.getImageData(0, 0, c.width, c.height);
      for (var i = 0; i < d.data.length; i += 4) {
        var gray = 0.299 * d.data[i] + 0.587 * d.data[i+1] + 0.114 * d.data[i+2];
        var v = gray > 128 ? 255 : 0;
        d.data[i] = d.data[i+1] = d.data[i+2] = v;
      }
      ctx.putImageData(d, 0, 0);
      cb(c.toDataURL("image/png"));
    };
    img.onerror = function () { cb(b64); };
    img.src = b64;
  }

  function runOCR(b64, cb) {
    if (typeof Tesseract === "undefined") return cb("", 0);
    preprocessImage(b64, function (processed) {
      Tesseract.recognize(processed, "eng", {
        tessedit_pageseg_mode: "8",
        tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",
        logger: function () {}
      })
        .then(function (r) {
          var text = r.data.text.replace(/[^A-Za-z0-9]/g, "").trim();
          console.log("[CS] OCR:", text, "conf:", r.data.confidence);
          cb(text, r.data.confidence);
        })
        .catch(function () { cb("", 0); });
    });
  }

  function runGemini(b64, key, cb) {
    var mime = (b64.match(/^data:(image\/[^;]+);/) || [])[1] || "image/png";
    fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=" + key,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [
            { text: "This image contains a CAPTCHA. The text is case-sensitive. Output ONLY the exact characters you see — no spaces, no explanation, nothing else. Preserve uppercase and lowercase exactly." },
            { inline_data: { mime_type: mime, data: b64.split(",")[1] } }
          ]}],
          generationConfig: { temperature: 0 }
        })
      }
    )
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var t = (((((j.candidates || [])[0] || {}).content || {}).parts || [])[0] || {}).text || "";
        var clean = t.replace(/[^A-Za-z0-9]/g, "").trim();
        console.log("[CS] Gemini:", clean);
        cb(clean);
      })
      .catch(function (e) { console.warn("[CS] Gemini error:", e); cb(""); });
  }

  function ensureTesseract(cb) {
    if (typeof Tesseract !== "undefined") return cb();
    try {
      var s = document.createElement("script");
      s.src = chrome.runtime.getURL("tesseract.min.js");
      s.onload = function () { setTimeout(cb, 200); };
      s.onerror = function () { cb(); };
      (document.head || document.documentElement).appendChild(s);
    } catch (e) { cb(); }
  }

  // ── Overlay ──────────────────────────────────────────────────
  function getOverlay() {
    var el = document.getElementById("__cs");
    if (el) return el;
    el = document.createElement("div");
    el.id = "__cs";
    el.style.cssText =
      "all:initial;position:fixed!important;bottom:18px!important;right:18px!important;" +
      "z-index:2147483647!important;background:#0a0c10;color:#e8eaf0;" +
      "font-family:'Segoe UI',sans-serif!important;font-size:13px;" +
      "border:1px solid #252a35;border-left:3px solid #f97316;" +
      "border-radius:12px;padding:14px 16px;min-width:270px;max-width:330px;" +
      "box-shadow:0 16px 48px rgba(0,0,0,.85);opacity:1;transition:opacity .3s;";
    el.innerHTML =
      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">' +
      '<div style="width:28px;height:28px;background:#f97316;border-radius:7px;display:grid;place-items:center;font-size:15px;flex-shrink:0">🤖</div>' +
      '<div><div style="font-weight:800;font-size:12px;letter-spacing:.5px">RailFill Captcha</div>' +
      '<div style="font-size:9px;color:#5a6070;letter-spacing:1px">AI SOLVER</div></div>' +
      '<button id="__cs_x" style="margin-left:auto;background:none;border:none;color:#5a6070;cursor:pointer;font-size:18px;line-height:1;padding:0">✕</button>' +
      '</div>' +
      '<div id="__cs_st" style="font-size:11px;color:#5a6070;min-height:16px;font-family:monospace"></div>' +
      '<div id="__cs_res" style="display:none;margin-top:10px;background:rgba(34,197,94,.07);border:1px solid rgba(34,197,94,.25);border-left:3px solid #22c55e;border-radius:8px;padding:10px 12px">' +
      '<div style="font-size:9px;color:#22c55e;font-weight:800;letter-spacing:1px;margin-bottom:6px">✅ SOLVED</div>' +
      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">' +
      '<span id="__cs_tx" style="font-family:monospace;font-size:22px;font-weight:700;color:#22c55e;letter-spacing:4px"></span>' +
      '<span id="__cs_en" style="font-size:9px;color:#22c55e;background:rgba(34,197,94,.1);border:1px solid rgba(34,197,94,.2);padding:2px 7px;border-radius:4px;margin-left:auto"></span>' +
      '</div>' +
      '<button id="__cs_copy" style="width:100%;padding:6px;background:rgba(34,197,94,.08);border:1px solid rgba(34,197,94,.2);border-radius:6px;color:#22c55e;font-size:11px;cursor:pointer;font-family:sans-serif;font-weight:700">📋 Copy to Clipboard</button>' +
      '</div>' +
      '<div id="__cs_iw" style="display:none;margin-top:8px;background:#111318;border-radius:6px;padding:4px;text-align:center">' +
      '<img id="__cs_im" style="max-width:100%;max-height:56px;display:block;margin:auto" alt=""/>' +
      '</div>';
    document.body.appendChild(el);
    document.getElementById("__cs_x").onclick = function () {
      el.style.opacity = "0";
      setTimeout(function () { if (el.parentNode) el.remove(); }, 300);
    };
    return el;
  }

  function st(msg, color) {
    getOverlay().style.opacity = "1";
    var el = document.getElementById("__cs_st");
    if (el) { el.textContent = msg; el.style.color = color || "#5a6070"; }
    console.log("[CS]", msg);
  }

  function dismiss(ms) {
    setTimeout(function () {
      var o = document.getElementById("__cs");
      if (o) { o.style.opacity = "0"; setTimeout(function () { if (o.parentNode) o.remove(); }, 300); }
    }, ms || 8000);
  }

  // ── Find submit button — scoped to captcha form first ───────
  function findSubmitBtn() {
    // Prefer the submit button that's closest to / inside the captcha form
    var captchaForm = (findInput() || {}).closest && (findInput() || {}).closest("form");
    if (captchaForm) {
      var formBtn = captchaForm.querySelector("button:not([disabled]), input[type='submit']:not([disabled])");
      if (formBtn) return formBtn;
    }

    // Known IRCTC captcha submit selectors
    var sbtn =
      document.querySelector("button.btnDefault.train_Search") ||
      document.querySelector("button.btnDefault") ||
      document.querySelector("button[type='submit']:not([disabled])");
    if (sbtn && !sbtn.disabled) return sbtn;

    // Last resort — find Continue/Submit/Proceed near captcha input
    var inp = findInput();
    if (inp) {
      var section = inp.closest("section, app-captcha, .captcha-container, .form-group") || inp.parentElement;
      if (section) {
        var nearby = section.querySelectorAll("button, input[type='submit']");
        for (var j = 0; j < nearby.length; j++) {
          if (!nearby[j].disabled) return nearby[j];
        }
      }
    }

    var all = document.querySelectorAll("button, input[type=submit]");
    for (var i = 0; i < all.length; i++) {
      var t = (all[i].textContent || all[i].value || "").toLowerCase();
      if (!all[i].disabled && ["continue","submit","search","proceed"].some(function (k) { return t.indexOf(k) > -1; }))
        return all[i];
    }
    return null;
  }

  var solving = false;
  var lastSrc = "";

  function solve(autoSubmit) {
    if (solving) return;
    solving = true;
    getOverlay().style.opacity = "1";
    st("🔍 Finding captcha…");

    ensureTesseract(function () {
      var deadline = Date.now() + 8000;
      function tryFind() {
        var img = findImg();
        if (img && img.src !== lastSrc) {
          doSolve(img.src, autoSubmit);
        } else if (img && img.src === lastSrc) {
          st("✅ Already solved this captcha", "#22c55e");
          solving = false;
        } else if (Date.now() < deadline) {
          setTimeout(tryFind, 300);
        } else {
          st("❌ No captcha image found", "#ef4444");
          solving = false; dismiss(4000);
        }
      }
      tryFind();
    });
  }

  function doSolve(b64, autoSubmit) {
    var im = document.getElementById("__cs_im");
    var iw = document.getElementById("__cs_iw");
    if (im) im.src = b64;
    if (iw) iw.style.display = "block";
    st("🧠 Reading captcha (local OCR)…");

    runOCR(b64, function (ocrText, ocrConf) {
      if (ocrText.length >= 3 && ocrConf >= 55) {
        finish(ocrText, "Tesseract", b64, autoSubmit);
      } else {
        st("☁️ Confidence low (" + Math.round(ocrConf) + "%) — trying Gemini…", "#f59e0b");
        store("gemini_api_key", function (s) {
          if (s.gemini_api_key) {
            runGemini(b64, s.gemini_api_key, function (geminiText) {
              if (geminiText.length >= 3)      finish(geminiText, "Gemini",  b64, autoSubmit);
              else if (ocrText.length >= 2)    finish(ocrText,   "OCR-low", b64, autoSubmit);
              else {
                st("❌ Could not read captcha — please type manually", "#ef4444");
                solving = false; dismiss(5000);
              }
            });
          } else if (ocrText.length >= 2) {
            finish(ocrText, "OCR", b64, autoSubmit);
          } else {
            st("❌ OCR failed. Add Gemini key for better results", "#ef4444");
            solving = false; dismiss(5000);
          }
        });
      }
    });
  }

  function finish(text, engine, b64, autoSubmit) {
    lastSrc = b64;
    solving = false;

    // Show overlay result
    var tx  = document.getElementById("__cs_tx");
    var en  = document.getElementById("__cs_en");
    var res = document.getElementById("__cs_res");
    var btn = document.getElementById("__cs_copy");
    if (tx)  tx.textContent    = text;
    if (en)  en.textContent    = engine;
    if (res) res.style.display = "block";

    if (btn) {
      btn.onclick = function () {
        toClipboard(text);
        btn.textContent = "✅ Copied!";
        setTimeout(function () { btn.textContent = "📋 Copy to Clipboard"; }, 2000);
      };
    }

    toClipboard(text);

    var inp = findInput();
    if (!inp) {
      st("📋 Copied — click input & press Ctrl+V", "#f59e0b");
      dismiss(9000);
      return;
    }

    // ── Type character by character (anti-bot) ───────────────
    st("⌨️ Typing captcha… [" + engine + "]", "#f97316");

    typeIntoInput(inp, text, function () {
      // Typing complete — verify value is correct
      if (inp.value !== text) {
        // One more force-set if Angular dropped something
        var proto = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value");
        proto.set.call(inp, text);
        inp.dispatchEvent(new Event("input",  { bubbles: true }));
        inp.dispatchEvent(new Event("change", { bubbles: true }));
      }

      st("✍️ Typed + copied! [" + engine + "]", "#22c55e");

      // ── Auto submit — ONLY after typing is confirmed done ───
      if (autoSubmit) {
        // Re-verify the captcha input still holds the typed value
        // before submitting (Angular may have cleared it on blur)
        var verifyAndSubmit = function () {
          var currentInp = findInput();
          if (currentInp && currentInp.value !== text) {
            // Angular cleared it — re-set once more then submit
            var proto2 = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value");
            proto2.set.call(currentInp, text);
            currentInp.dispatchEvent(new Event("input",  { bubbles: true }));
            currentInp.dispatchEvent(new Event("change", { bubbles: true }));
            console.log("[CS] Re-set captcha before submit");
            setTimeout(clickSubmit, 150);
          } else {
            clickSubmit();
          }
        };
        var clickSubmit = function () {
          var sbtn = findSubmitBtn();
          if (sbtn) {
            sbtn.click();
            st("🚀 Submitted!", "#f97316");
          } else {
            st("⚠️ Submit button not found", "#f59e0b");
          }
        };
        // Human-like pause (300-500ms) then verify value before clicking submit
        setTimeout(verifyAndSubmit, 300 + Math.random() * 200);
      }

      dismiss(9000);
    });
  }

  // ── Auto-watcher ─────────────────────────────────────────────
  var debounce;
  new MutationObserver(function () {
    clearTimeout(debounce);
    debounce = setTimeout(function () {
      if (!ON_TARGET || solving) return;
      var img = findImg();
      if (!img || img.src === lastSrc) return;
      var inp = findInput();
      if (inp && inp.value && inp.value.length >= 3) return;
      store(["auto_detect", "auto_submit"], function (s) {
        if (s.auto_detect === false) return;
        solve(s.auto_submit === true);
      });
    }, 800);
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["src"] });

  // ── SPA route change ─────────────────────────────────────────
  var lastUrl = location.href;
  new MutationObserver(function () {
    if (location.href === lastUrl) return;
    lastUrl   = location.href;
    ON_TARGET = location.href.indexOf(IRCTC_URL) > -1 && location.href.indexOf(REVIEW_PATH) > -1;
    solving   = false; lastSrc = "";
    if (!ON_TARGET) return;
    setTimeout(function () {
      var img = findImg();
      if (!img) return;
      store(["auto_detect", "auto_submit"], function (s) {
        if (s.auto_detect !== false) solve(s.auto_submit === true);
      });
    }, 1500);
  }).observe(document, { subtree: true, childList: true });

  // ── Messages from popup ──────────────────────────────────────
  try {
    chrome.runtime.onMessage.addListener(function (req, _s, res) {
      try {
        if      (req.action === "captcha")        res({ img: (findImg() || { src: null }).src });
        else if (req.action === "solve")          { solve(req.autoSubmit === true); res({ started: true }); }
        else if (req.action === "getCaptchaInfo") res({ hasImage: !!findImg(), hasInput: !!findInput(), onTarget: ON_TARGET });
      } catch (e) {}
      return true;
    });
  } catch (e) {}

  document.addEventListener("keydown", function (e) {
    if (e.altKey && e.shiftKey && e.code === "KeyC" && alive())
      store("auto_submit", function (s) { solve(s.auto_submit === true); });
  });

  if (ON_TARGET) {
    setTimeout(function () {
      if (solving || !findImg()) return;
      store(["auto_detect", "auto_submit"], function (s) {
        if (s.auto_detect !== false) solve(s.auto_submit === true);
      });
    }, 1500);
  }

  console.log("[RailFill CaptchaSolver] loaded | on-target:", ON_TARGET);
})();
