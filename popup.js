"use strict";

// ── Tab switching ──
document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById("tab-" + tab.dataset.tab).classList.add("active");
  });
});

// ── Toast ──
function showToast(msg = "✓ Settings saved", isError = false) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.style.background = isError ? "#ef4444" : "#22c55e";
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2200);
}

// ── Berth options ──
const BERTH_OPTIONS = [
  { value: "", label: "No Preference" },
  { value: "LB", label: "Lower" },
  { value: "MB", label: "Middle" },
  { value: "UB", label: "Upper" },
  { value: "SL", label: "Side Lower" },
  { value: "SU", label: "Side Upper" },
];

// ── Build a passenger card ──
function buildPassengerCard(passenger = {}, index) {
  const card = document.createElement("div");
  card.className = "passenger-card";
  card.dataset.index = index;

  const berthOpts = BERTH_OPTIONS.map(
    (b) => `<option value="${b.value}" ${passenger.berth === b.value ? "selected" : ""}>${b.label}</option>`
  ).join("");

  card.innerHTML = `
    <div class="card-header">
      <span class="card-num">PAX ${index + 1}</span>
      <button class="btn-remove" title="Remove">✕</button>
    </div>
    <div class="grid-2" style="margin-bottom:8px">
      <div>
        <label>Full Name</label>
        <input type="text" class="f-name" placeholder="e.g. RAHUL SHARMA" value="${passenger.name || ""}"/>
      </div>
      <div>
        <label>Age</label>
        <input type="number" class="f-age" placeholder="25" min="1" max="120" value="${passenger.age || ""}"/>
      </div>
    </div>
    <div class="grid-2">
      <div>
        <label>Gender</label>
        <select class="f-gender">
          <option value="male"   ${passenger.gender === "male"   ? "selected" : ""}>Male</option>
          <option value="female" ${passenger.gender === "female" ? "selected" : ""}>Female</option>
          <option value="other"  ${passenger.gender === "other"  ? "selected" : ""}>Other</option>
        </select>
      </div>
      <div>
        <label>Berth Preference</label>
        <select class="f-berth">${berthOpts}</select>
      </div>
    </div>`;

  card.querySelector(".btn-remove").addEventListener("click", () => {
    card.remove();
    reindexCards();
  });

  return card;
}

function reindexCards() {
  document.querySelectorAll(".passenger-card").forEach((c, i) => {
    c.dataset.index = i;
    c.querySelector(".card-num").textContent = `PAX ${i + 1}`;
  });
}

function readPassengers() {
  return Array.from(document.querySelectorAll(".passenger-card")).map((c) => ({
    name:   c.querySelector(".f-name").value.trim(),
    age:    c.querySelector(".f-age").value.trim(),
    gender: c.querySelector(".f-gender").value,
    berth:  c.querySelector(".f-berth").value,
  }));
}

// ── Load saved data on open ──
chrome.storage.local.get(
  ["passengerList", "autoUpgrade", "confirmBerth", "autoConfirm", "paymentMethod", "paytm_upi_local_v7", "upi"],
  (data) => {
    const list = data.passengerList || [];
    const container = document.getElementById("passenger-list");
    if (list.length === 0) {
      container.appendChild(buildPassengerCard({}, 0));
    } else {
      list.forEach((p, i) => container.appendChild(buildPassengerCard(p, i)));
    }

    document.getElementById("chk-auto-upgrade").checked  = !!data.autoUpgrade;
    document.getElementById("chk-confirm-berth").checked = !!data.confirmBerth;
    document.getElementById("chk-auto-confirm").checked  = !!data.autoConfirm;

    if (data.paymentMethod) {
      document.querySelectorAll(".pay-option").forEach((el) => el.classList.remove("selected"));
      const target = document.querySelector(`.pay-option[data-method="${data.paymentMethod}"]`);
      if (target) target.classList.add("selected");
      toggleUpiSections();
    }

    if (data.paytm_upi_local_v7) document.getElementById("inp-paytm-upi").value   = data.paytm_upi_local_v7;
    if (data.upi)                 document.getElementById("inp-ipay-upi").value    = data.upi;
    if (data.upi)                 document.getElementById("inp-phonepe-upi").value = data.upi;
  }
);

// ── Add Passenger ──
document.getElementById("btn-add-passenger").addEventListener("click", () => {
  const cards = document.querySelectorAll(".passenger-card");
  if (cards.length >= 6) { showToast("Max 6 passengers", true); return; }
  document.getElementById("passenger-list").appendChild(buildPassengerCard({}, cards.length));
});

// ── Save Passengers ──
document.getElementById("btn-save").addEventListener("click", () => {
  chrome.storage.local.set({ passengerList: readPassengers() }, () => showToast());
});

// ── Clear All ──
document.getElementById("btn-clear").addEventListener("click", () => {
  document.getElementById("passenger-list").innerHTML = "";
  document.getElementById("passenger-list").appendChild(buildPassengerCard({}, 0));
});

// ── Booking panel ──
document.getElementById("btn-booking-save").addEventListener("click", () => {
  chrome.storage.local.set({
    autoUpgrade:  document.getElementById("chk-auto-upgrade").checked,
    confirmBerth: document.getElementById("chk-confirm-berth").checked,
    autoConfirm:  document.getElementById("chk-auto-confirm").checked,
  }, () => showToast());
});
document.getElementById("btn-booking-reset").addEventListener("click", () => {
  document.getElementById("chk-auto-upgrade").checked  = false;
  document.getElementById("chk-confirm-berth").checked = false;
  document.getElementById("chk-auto-confirm").checked  = false;
});

// ── Payment panel ──
const UPI_SECTIONS = {
  "upi-paytm":   { sectionId: "paytm-upi-section",   inputId: "inp-paytm-upi",   statusId: "paytm-upi-status",   copyId: "btn-copy-paytm-upi",   storageKey: "paytm_upi_local_v7" },
  "upi-ipay":    { sectionId: "ipay-upi-section",     inputId: "inp-ipay-upi",    statusId: "ipay-upi-status",    copyId: "btn-copy-ipay-upi",    storageKey: "upi" },
  "upi-phonepe": { sectionId: "phonepe-upi-section",  inputId: "inp-phonepe-upi", statusId: "phonepe-upi-status", copyId: "btn-copy-phonepe-upi", storageKey: "upi" },
};

function hideAllUpiSections() {
  Object.values(UPI_SECTIONS).forEach(({ sectionId }) => {
    document.getElementById(sectionId).style.display = "none";
  });
}

function toggleUpiSections() {
  hideAllUpiSections();
  const selected = document.querySelector(".pay-option.selected");
  const cfg = selected ? UPI_SECTIONS[selected.dataset.method] : null;
  if (cfg) document.getElementById(cfg.sectionId).style.display = "block";
}

document.querySelectorAll(".pay-option").forEach((el) => {
  el.addEventListener("click", () => {
    document.querySelectorAll(".pay-option").forEach((o) => o.classList.remove("selected"));
    el.classList.add("selected");
    toggleUpiSections();
  });
});

Object.values(UPI_SECTIONS).forEach(({ inputId, statusId, copyId }) => {
  document.getElementById(copyId).addEventListener("click", () => {
    const val = document.getElementById(inputId).value.trim();
    if (!val) return;
    navigator.clipboard?.writeText(val).then(() => {
      const s = document.getElementById(statusId);
      s.textContent = "Copied ✓";
      s.style.color = "var(--green)";
      setTimeout(() => { s.textContent = ""; }, 2000);
    });
  });
});

document.getElementById("btn-payment-save").addEventListener("click", () => {
  const selected = document.querySelector(".pay-option.selected");
  if (!selected) { showToast("Select a payment method", true); return; }

  const method  = selected.dataset.method;
  const saveObj = { paymentMethod: method };
  const cfg     = UPI_SECTIONS[method];

  if (cfg) {
    const upiVal = document.getElementById(cfg.inputId).value.trim();
    if (!upiVal || !upiVal.includes("@")) {
      const s = document.getElementById(cfg.statusId);
      s.textContent = "Enter a valid UPI ID (must contain @)";
      s.style.color = "var(--red)";
      return;
    }
    saveObj[cfg.storageKey] = upiVal;
  }

  chrome.storage.local.set(saveObj, () => showToast());
});

document.getElementById("btn-payment-reset").addEventListener("click", () => {
  document.querySelectorAll(".pay-option").forEach((o) => o.classList.remove("selected"));
  hideAllUpiSections();
  Object.values(UPI_SECTIONS).forEach(({ inputId, statusId }) => {
    document.getElementById(inputId).value = "";
    document.getElementById(statusId).textContent = "";
  });
});

// ══════════════════════════════════════════════════════════════
// ── Captcha panel — exact original popup.js logic
// ══════════════════════════════════════════════════════════════

var dot      = document.getElementById("dot");
var stxt     = document.getElementById("stxt");
var prevImg  = document.getElementById("prevImg");
var prevHint = document.getElementById("prevHint");
var resWrap  = document.getElementById("resWrap");
var solvedEl = document.getElementById("solved");
var etagEl   = document.getElementById("etag");
var asTog    = document.getElementById("asTog");
var solveBtn = document.getElementById("solveBtn");
var scanBtn  = document.getElementById("scanBtn");
var apiWarn  = document.getElementById("apiWarn");

// options.js vars
var apiEl  = document.getElementById("apikey");
var adEl   = document.getElementById("autoDetect");
var asEl   = document.getElementById("autoSubmit");
var saveB  = document.getElementById("saveBtn");
var testB  = document.getElementById("testBtn");
var statEl = document.getElementById("status");

function csShow(msg, color) {
  if (!statEl) return;
  statEl.textContent = msg;
  statEl.style.color = color || "#94a3b8";
}

// Load all captcha settings
chrome.storage.local.get(["gemini_api_key", "auto_detect", "auto_submit"], function (s) {
  if (asTog)   asTog.checked   = (s.auto_submit === true);
  if (apiWarn) apiWarn.style.display = s.gemini_api_key ? "none" : "block";
  if (apiEl && s.gemini_api_key) apiEl.value = s.gemini_api_key;
  if (adEl)    adEl.checked    = (s.auto_detect !== false);
  if (asEl)    asEl.checked    = (s.auto_submit === true);
  if (s.gemini_api_key) csShow("Key loaded ✓", "#4ade80");
});

if (asTog) asTog.onchange = function () {
  chrome.storage.local.set({ auto_submit: asTog.checked });
};

function setStatus(msg, type) {
  if (!dot || !stxt) return;
  stxt.textContent = msg;
  dot.className = "cs-dot";
  if (type === "ok")   dot.classList.add("ok");
  if (type === "busy") dot.classList.add("busy");
  if (type === "warn") dot.classList.add("warn");
}

function setBusy(v) {
  if (!solveBtn || !scanBtn) return;
  solveBtn.disabled = scanBtn.disabled = v;
  solveBtn.innerHTML = v ? '<span class="spin-icon"></span>Solving…' : '🔍 Solve Captcha';
}

function getTab(cb) {
  chrome.tabs.query({ active: true, currentWindow: true }, function (t) { cb(t[0]); });
}

function sendMsg(tabId, msg, cb) {
  chrome.tabs.sendMessage(tabId, msg, function (r) {
    if (chrome.runtime.lastError) {
      chrome.scripting.executeScript({ target: { tabId: tabId }, files: ["captchaSolver.js"] }, function () {
        setTimeout(function () {
          chrome.tabs.sendMessage(tabId, msg, function (r2) { if (cb) cb(r2); });
        }, 600);
      });
    } else { if (cb) cb(r); }
  });
}

// On popup open — check if captcha is present
getTab(function (tab) {
  if (!tab) return;
  chrome.storage.local.get("gemini_api_key", function (s) {
    if (!s.gemini_api_key) return;
    sendMsg(tab.id, { action: "getCaptchaInfo" }, function (r) {
      if (r && r.hasImage) setStatus("Captcha detected!", "ok");
    });
  });
});

if (solveBtn) solveBtn.onclick = function () {
  getTab(function (tab) {
    setBusy(true);
    if (resWrap) resWrap.classList.remove("show");
    setStatus("Scanning…", "busy");

    sendMsg(tab.id, { action: "captcha" }, function (r) {
      if (r && r.img) {
        if (prevImg)  { prevImg.src = r.img; prevImg.style.display = "block"; }
        if (prevHint) prevHint.style.display = "none";
        setStatus("Solving…", "busy");
      } else {
        setStatus("No captcha found on page", "warn");
        setBusy(false);
        return;
      }
      sendMsg(tab.id, { action: "solve", autoSubmit: asTog ? asTog.checked : false }, function () {
        setTimeout(function () { setBusy(false); setStatus("Done — check the page!", "ok"); }, 4000);
      });
    });
  });
};

if (scanBtn) scanBtn.onclick = function () {
  getTab(function (tab) {
    setStatus("Scanning…", "busy");
    sendMsg(tab.id, { action: "captcha" }, function (r) {
      if (r && r.img) {
        if (prevImg)  { prevImg.src = r.img; prevImg.style.display = "block"; }
        if (prevHint) prevHint.style.display = "none";
        setStatus("Captcha found!", "ok");
      } else {
        setStatus("No captcha on page", "warn");
      }
    });
  });
};

// Save button (merged from options.js)
if (saveB) saveB.addEventListener("click", function () {
  var key = apiEl ? apiEl.value.trim() : "";
  if (!key) { csShow("⚠️ Enter your API key first", "#f59e0b"); return; }
  csShow("Saving…", "#94a3b8");
  saveB.disabled = true;
  chrome.storage.local.set({
    gemini_api_key: key,
    auto_detect: adEl ? adEl.checked : true,
    auto_submit:  asEl ? asEl.checked : false
  }, function () {
    saveB.disabled = false;
    if (chrome.runtime.lastError) { csShow("❌ " + chrome.runtime.lastError.message, "#f87171"); return; }
    chrome.storage.local.get("gemini_api_key", function (r) {
      if (r.gemini_api_key === key) {
        if (apiWarn) apiWarn.style.display = "none";
        csShow("✅ Saved! Reload IRCTC tab to apply.", "#4ade80");
        showToast("Captcha settings saved");
      } else {
        csShow("❌ Save failed — try again", "#f87171");
      }
    });
  });
});

// Test button (merged from options.js)
if (testB) testB.addEventListener("click", function () {
  var key = apiEl ? apiEl.value.trim() : "";
  if (!key) { csShow("⚠️ Enter key first", "#f59e0b"); return; }
  csShow("Testing Gemini API…", "#94a3b8");
  testB.disabled = true;
  fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=" + key,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: "say hi" }] }],
        generationConfig: { maxOutputTokens: 5 }
      })
    }
  )
    .then(function (r) { return r.json(); })
    .then(function (j) {
      testB.disabled = false;
      if (j.candidates && j.candidates[0]) {
        csShow("✅ API key works!", "#4ade80");
      } else if (j.error) {
        csShow("❌ " + (j.error.message || j.error.status), "#f87171");
      } else {
        csShow("⚠️ Unexpected response — check key", "#f59e0b");
      }
    })
    .catch(function (e) {
      testB.disabled = false;
      csShow("❌ " + e.message, "#f87171");
    });
});
