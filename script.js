"use strict";

const header = document.querySelector(".site-header");
const menu = document.getElementById("mobile-menu");
const menuToggle = document.getElementById("menu-toggle");
const desktop = window.matchMedia("(min-width: 1024px)");

function setMenu(open) {
  menu.hidden = !open;
  menuToggle.setAttribute("aria-expanded", String(open));
  if (open) menu.querySelector("a").focus();
}

header.classList.add("interactive");
menuToggle.hidden = false;
setMenu(false);
menuToggle.addEventListener("click", () => setMenu(menu.hidden));
desktop.addEventListener("change", () => setMenu(false));
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !menu.hidden) {
    setMenu(false);
    menuToggle.focus();
  }
});
document.addEventListener("click", event => {
  if (!menu.hidden && !header.contains(event.target)) setMenu(false);
});
document.addEventListener("focusin", event => {
  if (!menu.hidden && !header.contains(event.target)) setMenu(false);
});

const heroAsk = document.getElementById("hero-ask");
if (heroAsk) {
  let scheduled = false;
  const updateHeaderAction = () => {
    scheduled = false;
    if (!desktop.matches) {
      header.classList.toggle("past-hero", heroAsk.getBoundingClientRect().bottom <= header.offsetHeight);
    }
  };
  const scheduleUpdate = () => {
    if (!scheduled) {
      scheduled = true;
      requestAnimationFrame(updateHeaderAction);
    }
  };
  updateHeaderAction();
  window.addEventListener("scroll", scheduleUpdate, { passive: true });
  window.addEventListener("resize", scheduleUpdate);
  window.addEventListener("pageshow", scheduleUpdate);
  document.fonts?.ready.then(scheduleUpdate);
}

// Keep the original storage key so a recent choice survives the redesign.
const consentKey = "webys_cookie_consent";
const consentBar = document.getElementById("consent");
const settings = document.querySelectorAll("[data-settings]");
let settingsOpener = null;

function unexpired(choice) {
  if (typeof choice?.analytics !== "boolean") return false;
  const since = new Date(choice.timestamp);
  const end = new Date(since);
  end.setUTCFullYear(since.getUTCFullYear() + 1);
  return since.getTime() <= Date.now() && Date.now() < end.getTime();
}

function readConsent() {
  try {
    const stored = JSON.parse(localStorage.getItem(consentKey));
    return unexpired(stored) ? stored : null;
  } catch {
    return null;
  }
}

let choice = readConsent();
window.webyssBeforeSend = (type, payload) => unexpired(choice) && choice.analytics ? payload : false;

function loadAnalytics() {
  if (!unexpired(choice) || !choice.analytics) return;
  if (!["webyss.cz", "www.webyss.cz"].includes(location.hostname)) return;
  if (document.getElementById("umami-tracker")) return;
  try {
    if (localStorage.getItem("umami.disabled")) return;
  } catch { /* Umami still has to pass the consent check before each send. */ }
  const tracker = document.createElement("script");
  tracker.id = "umami-tracker";
  tracker.src = "https://cloud.umami.is/script.js";
  tracker.async = true;
  tracker.dataset.websiteId = "0339814b-e0af-4d9e-b5ec-0728bd22f00a";
  tracker.dataset.beforeSend = "webyssBeforeSend";
  tracker.dataset.excludeSearch = "true";
  tracker.dataset.excludeHash = "true";
  document.head.append(tracker);
}

function measureBars() {
  document.documentElement.style.setProperty("--consent-height", consentBar.offsetHeight + "px");
  document.documentElement.style.setProperty("--header-offset", header.offsetHeight + "px");
}

function showConsent(show) {
  consentBar.hidden = !show;
  const label = document.getElementById("consent-state");
  if (unexpired(choice)) {
    label.textContent = choice.analytics ? "Měření návštěvnosti je povolené." : "Měření návštěvnosti je vypnuté.";
  } else {
    label.textContent = "Povolit měření návštěvnosti?";
  }
  for (const button of consentBar.querySelectorAll("[data-choice]")) {
    if (unexpired(choice)) {
      button.setAttribute("aria-pressed", String((button.dataset.choice === "yes") === choice.analytics));
    } else {
      button.removeAttribute("aria-pressed");
    }
  }
  measureBars();
}

settings.forEach(button => {
  button.hidden = false;
  button.addEventListener("click", () => {
    settingsOpener = button;
    showConsent(true);
    const current = consentBar.querySelector('[aria-pressed="true"]');
    (current || consentBar.querySelector("button")).focus({ preventScroll: true });
  });
});

consentBar.querySelectorAll("[data-choice]").forEach(button => {
  button.addEventListener("click", () => {
    choice = { version: 2, analytics: button.dataset.choice === "yes", timestamp: new Date().toISOString() };
    try {
      localStorage.setItem(consentKey, JSON.stringify(choice));
    } catch { /* The choice still applies to this page when storage is unavailable. */ }
    showConsent(false);
    loadAnalytics();
    (settingsOpener || document.getElementById("obsah")).focus({ preventScroll: true });
    settingsOpener = null;
  });
});

window.addEventListener("storage", event => {
  if (event.key === consentKey || event.key === null) {
    choice = readConsent();
    showConsent(!choice);
    loadAnalytics();
  }
});
window.addEventListener("pageshow", event => {
  if (event.persisted) {
    choice = readConsent();
    showConsent(!choice);
    loadAnalytics();
    setMenu(false);
  }
});
showConsent(!choice);
loadAnalytics();
if ("ResizeObserver" in window) {
  const observer = new ResizeObserver(measureBars);
  observer.observe(header);
  observer.observe(consentBar);
} else {
  window.addEventListener("resize", measureBars);
}

// Tab navigation must clear both the sticky header and the measurement bar.
document.addEventListener("focusin", event => {
  const item = event.target;
  if (header.contains(item) || consentBar.contains(item) || item.matches("main, .skip-link")) return;
  if (!item.matches("a[href], button, input, textarea, summary, [tabindex]")) return;
  const rect = item.getBoundingClientRect();
  const topLimit = header.offsetHeight + 8;
  const bottomLimit = window.innerHeight - consentBar.offsetHeight - 8;
  if (rect.top < topLimit || rect.height > bottomLimit - topLimit) {
    window.scrollBy(0, rect.top - topLimit);
  } else if (rect.bottom > bottomLimit) {
    window.scrollBy(0, rect.bottom - bottomLimit);
  }
});

function prepareContactForm(form) {
  const fields = ["jmeno", "email", "zprava"].map(name => form.elements.namedItem(name));
  const send = form.querySelector('[type="submit"]');
  const failure = document.getElementById("send-error");
  const emailLink = document.getElementById("email-fallback");
  const sent = document.getElementById("sent-message");
  let sending = false;

  function validate(field) {
    const valid = Boolean(field.value.trim()) && field.validity.valid;
    document.getElementById(field.name + "-error").hidden = valid;
    if (valid) field.removeAttribute("aria-invalid");
    else field.setAttribute("aria-invalid", "true");
    return valid;
  }

  function updateEmailLink() {
    const body = "Jméno: " + fields[0].value + "\nE-mail: " + fields[1].value + "\n\n" + fields[2].value;
    const shortened = Array.from(body).slice(0, 1500).join("");
    document.getElementById("email-length-note").hidden = shortened === body;
    emailLink.href = "mailto:webyswebys@gmail.com?subject=Popt%C3%A1vka%20webu&body=" + encodeURIComponent(shortened);
  }

  function confirm(address) {
    document.getElementById("sent-address").textContent = address;
    form.hidden = true;
    sent.hidden = false;
    sent.focus();
    form.reset();
  }

  form.addEventListener("input", event => {
    if (event.target.getAttribute("aria-invalid") === "true") validate(event.target);
    if (!failure.hidden) updateEmailLink();
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (sending || form.hidden) return;
    const invalid = fields.filter(field => !validate(field));
    if (invalid.length) {
      invalid[0].focus();
      return;
    }
    const data = new FormData(form);
    const address = String(data.get("email")).trim();
    if (data.get("_gotcha")) {
      confirm(address);
      return;
    }
    sending = true;
    failure.hidden = true;
    send.disabled = true;
    send.textContent = "Odesílám…";
    form.setAttribute("aria-busy", "true");
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(form.action, {
        method: "POST", body: data, headers: { Accept: "application/json" }, signal: controller.signal
      });
      if (!response.ok) throw new Error("Formspree rejected the submission");
      confirm(address);
    } catch {
      updateEmailLink();
      failure.hidden = false;
      failure.focus();
    } finally {
      window.clearTimeout(timeout);
      form.removeAttribute("aria-busy");
      send.textContent = "Odeslat poptávku";
      send.disabled = false;
      sending = false;
    }
  });
  // Native validation and POST remain available with JavaScript switched off.
  form.noValidate = true;
}

const contact = document.getElementById("contact-form");
if (contact && window.fetch && window.AbortController) prepareContactForm(contact);
