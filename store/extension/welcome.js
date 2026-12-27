const TEXT = {
  be: {
    lang: "English",
    allow: "Згодны, уключыць пераклад",
    stop: "Адклікаць згоду і выключыць",
    on: "Пераклад уключаны. Перазагрузіце старонку з відэа, і над ім з'явіцца кнопка «Перакласці відэа».",
    off: "Пераклад выключаны. Пакуль вы не згодзіцеся, пашырэнне нічога не робіць і не адпраўляе.",
  },
  en: {
    lang: "Беларуская",
    allow: "I agree, turn translation on",
    stop: "Withdraw consent and turn off",
    on: "Translation is on. Reload the page with the video, and the translate button appears over it.",
    off: "Translation is off. Until you agree, the extension does nothing and sends nothing.",
  },
};

const root = document.documentElement;
const toggle = document.getElementById("toggle");
const status = document.getElementById("status");
const lang = document.getElementById("lang");
let isOn = false;

function render() {
  const text = TEXT[root.lang];
  lang.textContent = text.lang;
  toggle.textContent = isOn ? text.stop : text.allow;
  toggle.dataset.on = String(isOn);
  status.textContent = isOn ? text.on : text.off;
  for (const link of document.querySelectorAll("a[data-be]")) {
    link.textContent = link.dataset[root.lang];
  }
}

async function send(value) {
  toggle.disabled = true;
  isOn = await chrome.runtime.sendMessage({ type: "consent", value });
  toggle.disabled = false;
  render();
}

lang.addEventListener("click", () => {
  root.lang = root.lang === "be" ? "en" : "be";
  render();
});
toggle.addEventListener("click", () => send(!isOn));

root.lang = navigator.language.startsWith("en") ? "en" : "be";
render();
send();
