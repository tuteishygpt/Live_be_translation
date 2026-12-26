/**
 * On YouTube and some other sites Edge calls itself Google Chrome, so the page
 * cannot tell them apart. The background worker always sees the real name, and
 * the bridge of the extension leaves it in this attribute of `<html>`.
 */
const BROWSER_ATTRIBUTE = "data-vot-browser";

function getBridgeAnswer(): string | null {
  return (
    globalThis.document?.documentElement?.getAttribute(BROWSER_ATTRIBUTE) ??
    null
  );
}

export function isEdgeBrowser(): boolean {
  return (
    /\bEdg\//u.test(globalThis.navigator?.userAgent ?? "") ||
    getBridgeAnswer() === "edge"
  );
}

const BRIDGE_TIMEOUT_MS = 1500;
const BRIDGE_CHECK_MS = 25;

/**
 * Speech recognition of Chrome belongs to Google and that of Edge to Microsoft.
 * Waits for the bridge, because Edge may look like Chrome until it answers.
 */
export async function isSpeechSentToGoogle(): Promise<boolean> {
  if (isEdgeBrowser()) return false;
  const hasBridge =
    (globalThis as { __VOT_EXT_BG_BRIDGE__?: unknown })
      .__VOT_EXT_BG_BRIDGE__ === true;
  if (!hasBridge) return true;
  const deadline = Date.now() + BRIDGE_TIMEOUT_MS;
  while (!getBridgeAnswer() && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, BRIDGE_CHECK_MS));
  }
  return getBridgeAnswer() !== null && !isEdgeBrowser();
}

/** Chrome and its relatives, which the Edge voice server refuses to serve. */
export function isChromeWithoutEdgeVoices(): boolean {
  return (
    /\bChrome\//u.test(globalThis.navigator?.userAgent ?? "") &&
    !isEdgeBrowser()
  );
}
