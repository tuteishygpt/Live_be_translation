export type BootstrapMode = "skip" | "lazy";

export type BootstrapPolicyInput = {
  isIframe: boolean;
  href: string;
  origin: string;
};

function shouldSkipIframeBootstrap(input: BootstrapPolicyInput): boolean {
  if (!input.isIframe) return false;
  return (
    input.href === "about:blank" ||
    input.href.startsWith("about:srcdoc") ||
    (input.origin === "https://www.youtube.com" &&
      input.href.includes("#ya_iframe")) ||
    input.origin === "null"
  );
}

export function resolveBootstrapMode(
  input: BootstrapPolicyInput,
): BootstrapMode {
  if (shouldSkipIframeBootstrap(input)) {
    return "skip";
  }
  return "lazy";
}
