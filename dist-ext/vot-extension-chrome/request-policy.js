// Любая старонка можа паслаць падзею мосту, таму фонавы скрыпт ходзіць толькі
// па гэтых адрасах, а не па тых, якія папросіць старонка.
const ALLOWED_PATHS = {
  "translate.googleapis.com": ["/translate_a/single", "/translate_a/t"],
  "translate.google.com": [
    "/translate_tts",
    "/_/TranslateWebserverUi/data/batchexecute"
  ],
  "clients5.google.com": ["/translate_tts"],
  "edge.microsoft.com": ["/translate/translatetext"],
  "fonts.googleapis.com": ["/css2"],
  "fonts.google.com": ["/metadata/fonts"],
  "music.youtube.com": ["/youtubei/v1/player"]
};
const ALLOWED_METHODS = ["GET", "POST"];
const ALLOWED_HEADERS = [
  "accept",
  "content-type",
  "x-youtube-client-name",
  "x-youtube-client-version"
];

export function buildAllowedRequest(payload) {
  const { url, method = "GET", headers, body } = payload ?? {};
  if (typeof url !== "string" || !URL.canParse(url)) return null;

  const { protocol, hostname, port, pathname, href } = new URL(url);
  if (protocol !== "https:" || port) return null;
  if (!Object.hasOwn(ALLOWED_PATHS, hostname)) return null;
  if (!ALLOWED_PATHS[hostname].includes(pathname)) return null;
  if (!ALLOWED_METHODS.includes(method)) return null;

  const init = {
    method,
    headers: Object.fromEntries(
      Object.entries(headers ?? {}).filter(([name]) =>
        ALLOWED_HEADERS.includes(name.toLowerCase())
      )
    ),
    credentials: "omit",
    // Перанакіраванне магло б вывесці за межы спіса.
    redirect: "error"
  };
  if (method === "POST" && typeof body === "string") init.body = body;
  return { url: href, init };
}
