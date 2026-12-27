import { CONTENT_SCRIPTS } from "./content-scripts.js";

const PAGE = "welcome.html";
const KEY = "consent";

async function hasConsent() {
  return (await chrome.storage.local.get(KEY))[KEY] === true;
}

// One at a time: two registrations in parallel would fail on the same ids.
let queue = Promise.resolve();

function applyConsent() {
  queue = queue
    .catch(() => {})
    .then(async () => {
      const isAllowed = await hasConsent();
      const active = await chrome.scripting.getRegisteredContentScripts();
      if (isAllowed && active.length === 0) {
        await chrome.scripting.registerContentScripts(CONTENT_SCRIPTS);
      } else if (!isAllowed && active.length > 0) {
        await chrome.scripting.unregisterContentScripts();
      }
    });
  return queue;
}

const openPage = () => chrome.tabs.create({ url: chrome.runtime.getURL(PAGE) });

chrome.runtime.onInstalled.addListener(async () => {
  await applyConsent();
  if (!(await hasConsent())) await openPage();
});
chrome.runtime.onStartup.addListener(applyConsent);
chrome.action.onClicked.addListener(openPage);

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type !== "consent") return;
  if (sender.url?.split(/[?#]/u)[0] !== chrome.runtime.getURL(PAGE)) return;
  (async () => {
    if (typeof msg.value === "boolean") {
      await chrome.storage.local.set({ [KEY]: msg.value });
      await applyConsent();
    }
    sendResponse(await hasConsent());
  })();
  return true;
});
