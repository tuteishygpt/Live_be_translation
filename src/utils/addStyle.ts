/** Greasemonkey 4 has no GM_addStyle. */
export function addStyle(css: string): void {
  if (typeof GM_addStyle === "function") {
    GM_addStyle(css);
    return;
  }
  const style = document.createElement("style");
  style.textContent = css;
  (document.head || document.documentElement).append(style);
}
