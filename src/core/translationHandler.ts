import type { RequestLang, ResponseLang } from "@vot.js/shared/types/data";
import {
  buildFreeTtsUrl,
  getFreeLipSyncController,
} from "#modules/freePipeline/freeLipSyncPlayer.ts";
import { resolveFreeTranslatedSubtitlesForVideo } from "#modules/freePipeline/freeStt.ts";
import { getLiveSpeech } from "#modules/freePipeline/liveSpeech.ts";
import { unlockFreeTtsAudioContext } from "#modules/freePipeline/freeTts.ts";
import { warmUpLocalSpeech } from "#modules/freePipeline/localTts.ts";
import { isLocalTtsLang, sanitizeTargetLang } from "#utils/localization.ts";
import logger from "#utils/logger.ts";
import { t } from "../localization/localizationProvider";
import type { VideoData } from "../types/videoHandler";
import { NEVER_ABORTED_SIGNAL, throwIfAborted } from "../utils/abort";
import { isAbortError } from "../utils/errors";
import type { VideoHandler } from "../VideoHandler";
import VOTLocalizedError from "../VOTLocalizedError";

type TranslateVideoOptions = {
  /** Викликається один раз, коли почалася підготовка перекладу. */
  onTranslationWaiting?: () => void;
};

type TranslatedVideo = { url: string; usedLivelyVoice: boolean };

export class VOTTranslationHandler {
  constructor(private readonly videoHandler: VideoHandler) {}

  /**
   * Перекладає субтитри та озвучує їх синхронно з відео. Без субтитрів
   * перекладати нічого, тому `null` тут означає, що їх не знайдено.
   */
  private async translateFromSubtitles(
    videoData: VideoData,
    requestLang: RequestLang,
    responseLang: ResponseLang,
    signal: AbortSignal,
  ): Promise<TranslatedVideo | null> {
    if (isLocalTtsLang(responseLang)) warmUpLocalSpeech(responseLang);
    const subtitles = await resolveFreeTranslatedSubtitlesForVideo(
      this.videoHandler,
      requestLang,
      responseLang,
    );
    throwIfAborted(signal);
    if (!subtitles) return null;
    if (subtitles.subtitles.length === 0 && !getLiveSpeech(subtitles)) {
      return null;
    }

    this.videoHandler.activeSubtitles = subtitles;

    const usedLivelyVoice =
      this.videoHandler.isLivelyVoiceAllowed(responseLang) &&
      this.videoHandler.data?.useLivelyVoice !== false;
    const url = buildFreeTtsUrl({
      videoId: videoData.videoId,
      requestLang,
      responseLang,
      useLivelyVoice: usedLivelyVoice,
    });
    const activated = await getFreeLipSyncController(
      this.videoHandler,
    ).activate(url, subtitles);
    if (!activated) throw new Error(t("requestTranslationFailed"));
    return { url, usedLivelyVoice };
  }

  async translateVideoImpl(
    videoData: VideoData,
    requestLang: RequestLang,
    responseLang: ResponseLang,
    signal = NEVER_ABORTED_SIGNAL,
    options: TranslateVideoOptions = {},
  ): Promise<TranslatedVideo | null> {
    // Браузер дозволяє звук лише під час кліку, тож до першого запиту
    unlockFreeTtsAudioContext(this.videoHandler.getAudioContext());
    // Гарантуємо, що цільова мова ніколи не є російською ('ru')
    const safeResponseLang = sanitizeTargetLang(responseLang, "uk");

    logger.log(
      `Translate video (requestLang: ${requestLang}, responseLang: ${safeResponseLang})`,
      videoData,
    );

    try {
      throwIfAborted(signal);
      options.onTranslationWaiting?.();
      const translated = await this.translateFromSubtitles(
        videoData,
        requestLang,
        safeResponseLang,
        signal,
      );
      if (!translated) {
        await this.videoHandler.updateTranslationErrorMsg(
          this.videoHandler.data?.recognizeSpeech
            ? new VOTLocalizedError("VOTNothingToVoice")
            : new Error(`${t("VOTSubtitles")}: ${t("notFound")}`),
          signal,
        );
      }
      return translated;
    } catch (err) {
      if (isAbortError(err)) return null;

      logger.error("[Translation] translation failed", {
        videoId: videoData.videoId,
        error: err,
      });
      await this.videoHandler.updateTranslationErrorMsg(err, signal);
      return null;
    }
  }
}
