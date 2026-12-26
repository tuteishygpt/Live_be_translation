import type { Plugin } from "vite";

type Edit = readonly [pattern: RegExp, replacement: string];

const drop = (pattern: RegExp): Edit => [pattern, ""];

/**
 * Site helpers, hosts and browser rules bundled by dependencies that this build
 * does not support. Patterns match by prefix.
 */
const EDITS: Readonly<Record<string, readonly Edit[]>> = {
  "@vot.js/core/dist/types/service.js": [
    drop(/^ *VideoService\["(?:yan|kinop)\w*"\].*\n/gm),
  ],
  "@vot.js/ext/dist/data/sites.js": [
    drop(/^import \{ parseKinop[^}]*\} from .*\n/gm),
    drop(/^ {4}\{\n {8}host: CoreVideoService\.(?:yan|kinop)[\s\S]*?^ {4}\},\n/gm),
  ],
  "@vot.js/ext/dist/helpers/index.js": [
    drop(/^.*\b(?:Yan|Kinop)\w*Helper\b.*\n/gm),
  ],
  "@vot.js/shared/dist/index.js": [drop(/^export \* as protos .*\n/gm)],
  "@vot.js/shared/dist/data/config.js": [
    [/^( *(?:host|hostWorker|mediaProxy|userAgent): )".*"/gm, '$1""'],
  ],
  "bowser/bowser.mjs": [
    drop(/^ *(?:"Yan[^"]*"|Yan\w*|yan\w*): "[^"]*",\n/gm),
    drop(/, \{\n {2}test: \[\/ya(?:n|b)[\s\S]*?^\}(?=, \{|\])/gm),
  ],
};

export function stripVendorServicesPlugin(): Plugin {
  return {
    name: "vot:strip-vendor-services",
    transform(code, id) {
      const file = id.replaceAll("\\", "/").split("?")[0];
      const entry = Object.entries(EDITS).find(([suffix]) =>
        file.endsWith(`/node_modules/${suffix}`),
      );
      if (!entry) return null;

      let result = code;
      for (const [pattern, replacement] of entry[1]) {
        const next = result.replace(pattern, replacement);
        if (next === result) {
          this.error(`${entry[0]} no longer matches ${pattern}`);
        }
        result = next;
      }
      return { code: result, map: null };
    },
  };
}
