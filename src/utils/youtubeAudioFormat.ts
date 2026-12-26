type YouTubeAudioFormat = {
  itag?: unknown;
  bitrate?: unknown;
  averageBitrate?: unknown;
  contentLength?: unknown;
  approxDurationMs?: unknown;
};

const ITAG_BITRATES: Readonly<Record<number, number>> = {
  599: 31_000,
  600: 35_000,
  249: 50_000,
  250: 70_000,
  139: 48_000,
  140: 128_000,
  251: 160_000,
};

function positiveNumber(value: unknown): number | undefined {
  if (typeof value !== "number" && typeof value !== "string") return;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : undefined;
}

function getYouTubeAudioBitrate(
  format: YouTubeAudioFormat,
): number | undefined {
  const measured =
    positiveNumber(format.averageBitrate) ?? positiveNumber(format.bitrate);
  if (measured) return measured;
  const size = positiveNumber(format.contentLength);
  const duration = positiveNumber(format.approxDurationMs);
  if (size && duration) {
    const derived = positiveNumber((size / duration) * 8_000);
    if (derived) return derived;
  }
  const itag = positiveNumber(format.itag);
  return itag ? ITAG_BITRATES[itag] : undefined;
}

function getYouTubeAudioSize(
  format: YouTubeAudioFormat,
  durationMs?: number,
): number | undefined {
  const size = positiveNumber(format.contentLength);
  if (size) return size;
  const duration =
    positiveNumber(format.approxDurationMs) ?? positiveNumber(durationMs);
  const bitrate = getYouTubeAudioBitrate(format);
  return duration && bitrate
    ? positiveNumber((bitrate / 8_000) * duration)
    : undefined;
}

type YoutubeAudioFormatLike = {
  languageCode?: unknown;
  language?: unknown;
  audioTrackId?: unknown;
  url?: unknown;
  signatureCipher?: unknown;
  audioTrack?: {
    id?: unknown;
    languageCode?: unknown;
    language?: unknown;
  };
};

function normalizeAudioLanguageTag(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim().toLowerCase().replaceAll("_", "-");
}

// Invalid candidates fall through to later metadata sources.
export function getYoutubeAudioFormatLanguage(
  format: YoutubeAudioFormatLike | null | undefined,
  isValid?: (tag: string) => boolean,
): string {
  const accept = (value: unknown): string | undefined => {
    const tag = normalizeAudioLanguageTag(value);
    if (!tag) return undefined;
    if (isValid && !isValid(tag)) return undefined;
    return tag;
  };

  const direct =
    accept(format?.languageCode) ??
    accept(format?.language) ??
    accept(format?.audioTrack?.languageCode) ??
    accept(format?.audioTrack?.language);
  if (direct) return direct;

  const trackId = format?.audioTrack?.id ?? format?.audioTrackId;
  if (typeof trackId === "string" && trackId) {
    const idLanguage = accept(trackId.split(".")[0]);
    if (idLanguage) return idLanguage;
  }

  try {
    const cipher =
      typeof format?.signatureCipher === "string"
        ? new URLSearchParams(format.signatureCipher)
        : undefined;
    const rawUrl = format?.url ?? cipher?.get("url");
    if (typeof rawUrl === "string") {
      const xtags = new URL(rawUrl).searchParams.get("xtags") ?? "";
      const match = /(?:^|:)lang=([^:]+)/i.exec(xtags);
      const fromUrl = accept(match?.[1]);
      if (fromUrl) return fromUrl;
    }
  } catch {
    // Optional URL metadata is not required for language selection.
  }

  return "";
}

export function selectSmallestAudioFormat<T extends YouTubeAudioFormat>(
  candidates: T[],
): T | undefined {
  const duration = candidates
    .map((format) => Number(format.approxDurationMs))
    .find((value) => Number.isFinite(value) && value > 0);
  const sizes = candidates.map((format) =>
    getYouTubeAudioSize(format, duration),
  );
  const useSizes = sizes.every((size) => size !== undefined);
  let selected: T | undefined;
  let best = Infinity;
  let bestSecondary = Infinity;
  candidates.forEach((format, index) => {
    const size = sizes[index] ?? Infinity;
    const bitrate = getYouTubeAudioBitrate(format) ?? Infinity;
    const cost = useSizes ? size : bitrate;
    const secondary = useSizes ? bitrate : size;
    if (
      !selected ||
      cost < best ||
      (cost === best && secondary < bestSecondary)
    ) {
      selected = format;
      best = cost;
      bestSecondary = secondary;
    }
  });
  return selected;
}
