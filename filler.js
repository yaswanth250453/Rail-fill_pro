"use strict";

chrome.storage.local.get(
  ["passengerList", "autoUpgrade", "confirmBerth", "paymentMethod"],
  (allData) => {
    const passengers = allData.passengerList || [];
    if (!passengers.length) return;
    console.log(passengers, "Starting passenger injection");

    const fieldSelectors = {
      nameField:   'p-autocomplete[formcontrolname="passengerName"] input',
      ageField:    'input[formcontrolname="passengerAge"]',
      genderField: 'select[formcontrolname="passengerGender"]',
      berthField:  'select[formcontrolname="passengerBerthChoice"]',
    };

    function waitForElement(selector, callback, timeout = 100) {
      const interval = setInterval(() => {
        const element = document.querySelector(selector);
        if (element) {
          clearInterval(interval);
          callback(element);
        }
      }, timeout);
    }

    function clickAddPassengerButton() {
      const addBtn = Array.from(document.querySelectorAll("span.prenext")).find(
        (el) => el.textContent.includes("+ Add Passenger")
      );
      if (addBtn) addBtn.click();
    }

    function injectPassengerData(passenger, index) {
      try {
        const nameField   = document.querySelectorAll(fieldSelectors.nameField)[index];
        const ageField    = document.querySelectorAll(fieldSelectors.ageField)[index];
        const genderField = document.querySelectorAll(fieldSelectors.genderField)[index];
        const berthField  = document.querySelectorAll(fieldSelectors.berthField)[index];

        const autoUpgradeCheckbox  = document.getElementById("autoUpgradation");
        const confirmBerthCheckbox = document.getElementById("confirmberths");

        if (!nameField || !ageField || !genderField || !berthField) return;

        const inputEvent  = new Event("input",  { bubbles: true });
        const changeEvent = new Event("change", { bubbles: true });
        const blurEvent   = new Event("blur",   { bubbles: true });

        // Name
        nameField.value = passenger.name;
        nameField.dispatchEvent(inputEvent);

        // Age
        ageField.value = passenger.age;
        ageField.dispatchEvent(inputEvent);

        // Gender
        const genderMap  = { male: "M", female: "F" };
        const genderCode = genderMap[passenger.gender?.toLowerCase()] || "T";
        genderField.value = genderCode;
        genderField.dispatchEvent(changeEvent);
        genderField.dispatchEvent(blurEvent);

        // Berth — always attempt, log if no match but don't block anything
        const berthMap = { "": "", "lb": "LB", "mb": "MB", "ub": "UB", "sl": "SL", "su": "SU" };
        const berthCode = berthMap[passenger.berth?.toLowerCase().trim()] ?? "";
        const options   = Array.from(berthField.options);
        const match     = options.find((opt) => opt.value === berthCode);

        if (match) {
          berthField.value = berthCode;
          berthField.dispatchEvent(changeEvent);
          berthField.dispatchEvent(blurEvent);
        } else {
          console.warn("No matching berth option for:", berthCode,
            "| Available:", options.map((o) => [o.value, o.textContent.trim()]));
        }

        // Checkboxes — always set, not gated on berth
        if (typeof allData.autoUpgrade === "boolean" && autoUpgradeCheckbox) {
          autoUpgradeCheckbox.checked = allData.autoUpgrade;
          autoUpgradeCheckbox.dispatchEvent(changeEvent);
        }
        if (typeof allData.confirmBerth === "boolean" && confirmBerthCheckbox) {
          confirmBerthCheckbox.checked = allData.confirmBerth;
        }

        // Payment radio — only on the LAST passenger (avoids Angular resetting it mid-fill)
        if (index === passengers.length - 1) {
          const payment = allData.paymentMethod;
          // upi-paytm / upi-ipay / upi-phonepe → all click the UPI radio ([id="2"])
          // card → clicks the Card/E-Wallet radio ([id="3"])
          const cardRadio = document.querySelector('[id="3"] input[type="radio"]');
          const upiRadio  = document.querySelector('[id="2"] input[type="radio"]');

          if (payment && payment.startsWith("upi-") && upiRadio) {
            upiRadio.click();
            upiRadio.dispatchEvent(changeEvent);
            console.log("[RailFill] UPI radio clicked for:", payment);
          } else if (payment === "card" && cardRadio) {
            cardRadio.click();
            cardRadio.dispatchEvent(changeEvent);
            console.log("[RailFill] Card/E-Wallet radio clicked");
          } else {
            console.warn("[RailFill] Payment radio not found or unknown method:", payment);
          }
        }

      } catch (error) {
        console.error("Error injecting passenger data:", error);
      }
    }

    let isFormSubmitting = false;

    function clickContinueButton() {
      try {
        if (isFormSubmitting) return;
        const continueButton = document.querySelector(
          'button.mob-bot-btn.search_btn[type="submit"]'
        );
        if (
          continueButton &&
          !continueButton.disabled &&
          !continueButton.textContent.includes("process") &&
          !continueButton.textContent.includes("Please wait") &&
          !continueButton.classList.contains("loading")
        ) {
          console.log("[RailFill] Clicking continue button");
          isFormSubmitting = true;
          continueButton.click();
          setTimeout(() => { isFormSubmitting = false; }, 5000);
        } else {
          console.warn("[RailFill] Continue button not found or not ready");
        }
      } catch (error) {
        console.error("Error clicking continue button:", error);
        isFormSubmitting = false;
      }
    }

    // Start injection
    waitForElement(fieldSelectors.nameField, () => {
      const scriptStartTime   = Date.now();
      const totalPassengers   = passengers.length;
      let completedPassengers = 0;

      passengers.forEach((passenger, index) => {
        if (index > 0) {
          setTimeout(() => clickAddPassengerButton(), (index - 1) * 200);
        }
        setTimeout(() => {
          injectPassengerData(passenger, index);
          completedPassengers++;
          if (completedPassengers === totalPassengers) {
            const elapsed   = Date.now() - scriptStartTime;
            const timeToWait = Math.max(0, 45000 - elapsed);
            console.log(`[RailFill] Waiting ${timeToWait}ms before submit`);
            setTimeout(() => clickContinueButton(), timeToWait);
          }
        }, index * 300);
      });
    }, 50);
  }
);
