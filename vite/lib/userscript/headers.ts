import { getAllMatches } from "../extension/manifest-helpers.ts";
import { getReleaseDownloadBase } from "../paths.ts";
import { getHeaders, type UserscriptHeader } from "./grants.ts";
import type { LocaleHeadersFile } from "./locales.ts";

type HeaderFieldValue = string | readonly string[] | undefined;

function buildUserscriptMeta(
  filename: string,
  version: string,
  localeEntries: Array<[string, LocaleHeadersFile]>,
): UserscriptHeader {
  const baseMeta = getHeaders<UserscriptHeader>();
  const downloadBase = getReleaseDownloadBase(version);
  const finalUrl = downloadBase && `${downloadBase}/${filename}.user.js`;
  const baseMatch = Array.isArray(baseMeta.match)
    ? baseMeta.match
    : [baseMeta.match];
  const match = getAllMatches({ match: baseMatch });
  const userscript: UserscriptHeader = {
    ...baseMeta,
    match,
    updateURL: finalUrl,
    downloadURL: finalUrl,
  };

  for (const [locale, headers] of localeEntries) {
    userscript[`name:${locale}`] = headers.name;
    userscript[`description:${locale}`] = headers.description;
  }

  return userscript;
}

export function formatUserscriptHeader(options: {
  filename: string;
  version: string;
  localeEntries: Array<[string, LocaleHeadersFile]>;
  grants: readonly string[];
}): string {
  const meta = buildUserscriptMeta(
    options.filename,
    options.version,
    options.localeEntries,
  );
  const grants = [...options.grants];
  const orderedEntries: Array<[string, HeaderFieldValue]> = [
    ["name", meta.name],
    ...options.localeEntries.map(([locale, value]): [string, string] => [
      `name:${locale}`,
      value.name,
    ]),
    ["namespace", meta.namespace],
    ["version", meta.version],
    ["description", meta.description],
    ...options.localeEntries.map(([locale, value]): [string, string] => [
      `description:${locale}`,
      value.description,
    ]),
    ["license", "MIT"],
    ["icon", meta.icon],
    ["downloadURL", meta.downloadURL],
    ["updateURL", meta.updateURL],
    ["match", meta.match],
    ["exclude", meta.exclude],
    ["require", meta.require],
    ["connect", meta.connect],
    ["grant", grants],
  ];

  let maxKeyLength = 0;
  for (const [key] of orderedEntries) {
    if (key.length > maxKeyLength) maxKeyLength = key.length;
  }
  maxKeyLength += 1;

  const lines = ["// ==UserScript=="];

  for (const [key, value] of orderedEntries) {
    if (value === undefined) continue;

    const pad = " ".repeat(maxKeyLength - key.length);
    if (Array.isArray(value)) {
      for (const item of value) {
        lines.push(`// @${key}${pad}${item}`);
      }
    } else {
      lines.push(`// @${key}${pad}${value}`);
    }
  }

  lines.push("// ==/UserScript==\n");
  return lines.join("\n");
}
