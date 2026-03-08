# 🚆 RailFill Pro

IRCTC Semi-Automated Booking Chrome Extension  
Chrome Manifest V3 Extension for assisting IRCTC ticket booking.

---

# ⚠️ SEMI-AUTOMATED TOOL (NOT FULL AUTO)

This extension **does NOT start the booking process automatically.**

The script only activates **after the user manually performs the initial steps**.

### User must manually:

1. Login to IRCTC
2. Search train
3. Select quota / class
4. Click **Check Availability**
5. Click **Book Now**

Only **after reaching the passenger details page** does the script start working.

---


# ⚡ 45-Second IRCTC Delay Logic

IRCTC normally delays booking submission during high-traffic booking periods (especially Tatkal).

Because of this:

- The script **waits 45 seconds before submitting the passenger form**
- This matches IRCTC's internal delay mechanism
- When the delay expires, the form is submitted **instantly**

This means the booking request can be sent **exactly when the IRCTC timer allows submission**, which can be faster than manual clicking.

---

# 📌 What RailFill Pro Does

RailFill Pro is a **Chrome Manifest V3 extension** that assists in the IRCTC booking flow by automating repetitive form interactions.

It runs **entirely client-side inside the browser** using injected content scripts.

Main capabilities include:

- Passenger auto-fill
- Payment method auto selection
- Auto submit after delay
- Multi-gateway payment handling
- Automatic captcha solving
- Review page automation

---

# ✨ Core Features

## Passenger Auto-Fill
Automatically fills passenger information:

- Name
- Age
- Gender
- Berth preference

Supports **up to 6 passengers**.

---

## Payment Auto Selection

Automatically selects the configured payment method.

Supported flows:

- Card / E-Wallet
- UPI Paytm
- UPI iPay
- UPI PhonePe

---

## Auto Submit

After filling passenger details:

- Script waits **45 seconds**
- Automatically presses **Continue / Submit**

---

## CAPTCHA Solver

IRCTC captcha is solved using a **two-stage system**:

1️⃣ Local OCR using **Tesseract**  
2️⃣ AI fallback using **Google Gemini Vision API**

The solver:

- Detects captcha automatically
- Reads characters
- Fills input field
- Copies result to clipboard
- Optionally auto-submits the form

---

# 🧠 How the Extension Works

The extension uses **Chrome Manifest V3 architecture**.

Main components:

| File | Role |
|-----|-----|
| manifest.json | Extension configuration |
| popup.html | Extension popup interface |
| popup.js | Popup logic |
| background.js | MV3 service worker |
| filler.js | Passenger form automation |
| paymentHandler.js | Payment gateway automation |
| captchaSolver.js | Captcha recognition system |
| review.js | Review page auto continue |
| confirmPay.js | E-wallet confirmation |

All scripts run as **content scripts inside IRCTC pages**.

---

# 🗂 File Structure

```
irctc-extension/
│
├ manifest.json
├ background.js
├ popup.js
├ index.html
│
├ filler.js
├ paymentHandler.js
├ captchaSolver.js
├ review.js
├ confirmPay.js
│
└ tesseract.min.js (optional)
```

---

# 💾 Data Storage

All user configuration is stored locally using:

```
chrome.storage.local
```

Stored items include:

- Passenger list
- Payment method
- UPI IDs
- Booking settings
- Captcha solver configuration
- Gemini API key

No booking data is sent to any server except when using **Gemini AI fallback**.

---

# ⚙️ Installation

### 1. Download the extension

Clone or download this repository.

---

### 2. Load extension in Chrome

Open:

```
chrome://extensions
```

Enable:

```
Developer Mode
```

Click:

```
Load Unpacked
```

Select the extension folder.

---

### 3. Configure Extension

Open the extension popup and configure:

#### Passengers
Add passenger details.

#### Booking
Enable options such as:

- Auto upgrade
- Confirm berth only
- Auto confirm payment

#### Payment
Select payment method and add UPI ID if required.

#### Captcha
(Optional)

Add Gemini API key for AI fallback captcha solving.

---

# 🚄 Booking Flow

Typical usage flow:

1. Login to IRCTC
2. Search train
3. Click **Check Availability**
4. Click **Book Now**
5. Extension auto fills passenger details
6. Waits **45 seconds**
7. Submits form automatically
8. Selects payment method
9. Handles payment gateway
10. Solves captcha automatically

---

# ⚠️ Known Limitations

### IRCTC DOM changes
IRCTC frequently changes page structure.  
Selectors may break and require updates.

### Akamai Bot Detection
IRCTC uses **Akamai anti-bot protection** which may:

- Block requests
- Delay submission
- Detect automation

### Captcha Accuracy
OCR accuracy varies depending on captcha distortion.

### Payment Gateway Changes
Payment pages (Paytm, PhonePe, iPay) may update their UI which can break selectors.

---

# 🔐 Privacy

- All data is stored locally
- No personal data is transmitted externally
- Only captcha images may be sent to Gemini API if enabled

---

# 📚 Educational Purpose

This project demonstrates:

- Chrome Extension development
- Browser automation
- Angular DOM interaction
- OCR based captcha solving
- Payment gateway interaction

---

# 📄 License

This project is provided **for educational and research purposes only**.

Use responsibly.

---
# ⚠️ IMPORTANT WARNING

**THIS PROJECT IS FOR EDUCATIONAL PURPOSES ONLY.**

IRCTC uses **Akamai Bot Detection and Anti-Automation systems**. Because of this:

- This script **will NOT work 100% of the time**
- Behaviour may change anytime if **IRCTC updates their site or anti-bot system**
- Use of automation tools on IRCTC **may violate their terms of service**

Use this project **only for learning, experimentation, and understanding browser automation techniques.**

The author **is not responsible for account blocks, IP bans, or booking failures.**

---

🚆 RailFill Pro  
Chrome MV3 IRCTC Automation Extension