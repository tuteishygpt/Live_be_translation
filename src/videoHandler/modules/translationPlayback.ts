import type { RequestLang, ResponseLang } from "@vot.js/shared/types/data";
import {
  getFreeLipSyncController,
  isFreeTtsUrl,
} from "#modules/freePipeline/freeLipSyncPlayer.ts";
import { sanitizeTargetLang } from "#utils/localization.ts";
import { t } from "../../localization/localizationProvider";
import type { VideoData } from "../../types/videoHandler";
import debug from "../../utils/debug";
import { toErrorMessage } from "../../utils/errors";
import type { VideoHandler } from "../../VideoHandler";
import VOTLocalizedError from "../../VOTLocalizedError";
import { applyTranslationPlaybackVolume } from "../translationVolume";
import {
  getIndexedSubtitleDescriptors,
  pickBestSubtitlesIndex,
} from "./subtitlesShared";
import {
  requestTranslationAudio,
  setTranslationCacheValue,
  type TranslationAudioResult,
  updateTranslationIfFresh,
  withStaleGuard,
} from "./translationShared";
import type {
  ActionContext,
  ApplyTranslationSourceResult,
} from "./translationTypes";

async function resumePlayerAudioContextIfNeeded(
  handler: VideoHandler,
): Promise<"not-needed" | "resumed" | "timeout" | "failed"> {
  const ctx = handler.audioPlayer?.audioContext;
  if (ctx?.state !== "suspended") return "not-needed";

  const RESUME_TIMEOUT_MS = 1500;

  const resumePromise = (async (): Promise<"resumed" | "failed"> => {
    try {
      await ctx.resume();
      return "resumed";
    } catch (err) {
      debug.log("[updateTranslation] Failed to resume AudioContext", err);
      return "failed";
    }
  })();

  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<"timeout">((resolve) => {
    timeoutId = setTimeout(() => resolve("timeout"), RESUME_TIMEOUT_MS);
  });

  const result = await Promise.race([resumePromise, timeoutPromise]);
  if (timeoutId !== undefined) {
    clearTimeout(timeoutId);
  }

  return result;
}

const translationSourceOwners = new WeakMap<object, ActionContext | undefined>();

async function rollbackStaleAppliedSourceIfStillCurrent(
  handler: VideoHandler,
  appliedSourceUrl: string | null,
  actionContext?: ActionContext,
): Promise<void> {
  if (!appliedSourceUrl || !handler.audioPlayer) return;

  if (isFreeTtsUrl(appliedSourceUrl)) {
    const freeCtrl = getFreeLipSyncController(handler);
    if (freeCtrl.src === appliedSourceUrl) {
      freeCtrl.stop();
    }
    return;
  }

  const player = handler.audioPlayer.player;
  if (translationSourceOwners.get(player) !== actionContext) return;
  const currentSource = String(player.currentSrc || player.src || "");
  if (currentSource !== appliedSourceUrl) return;

  try {
    await player.clear();
    player.src = "";
  } catch (err) {
    debug.log("[updateTranslation] failed to clear stale source", err);
  }
}

export async function handlePlaybackResumedTranslationRefresh(
  this: VideoHandler,
): Promise<void> {
  if (!this.videoData || this.videoData.isStream) {
    return;
  }
  if (
    !this.hasActiveSource() ||
    this.activeTranslation ||
    this.isRefreshingTranslation
  ) {
    return;
  }

  const videoId = this.videoData.videoId;
  if (!videoId) {
    return;
  }

  const cacheKey = this.getTranslationCacheKey(
    videoId,
    this.translateFromLang,
    this.translateToLang,
  );
  const cachedEntry = this.cacheManager.getTranslation(cacheKey);

  if (!cachedEntry?.url) {
    await this.refreshTranslationAudio();
  }
}

export function pauseVideoForTranslation(
  handler: VideoHandler,
): (() => void) | undefined {
  if (!handler.data?.autoPauseOnTranslate) return;
  if (handler.pausedByTranslation) return;
  if (handler.video.paused || handler.video.ended) return;

  handler.pausedByTranslation = true;
  const onPlay = () => {
    handler.pausedByTranslation = false;
  };
  handler.video.addEventListener("play", onPlay, { once: true });
  handler.video.pause();
  return () => handler.video.removeEventListener("play", onPlay);
}

function isPageHidden(): boolean {
  return (
    typeof document !== "undefined" && document.visibilityState === "hidden"
  );
}

function isVideoInPictureInPicture(handler: VideoHandler): boolean {
  return (
    typeof document !== "undefined" &&
    document.pictureInPictureElement === handler.video
  );
}

function playVideoAfterTranslation(handler: VideoHandler): void {
  handler.pausedByTranslation = false;
  if (!handler.hasActiveSource()) return;
  handler.video.play().catch((playErr) => {
    debug.log("[translateFunc] Failed to resume video", playErr);
  });
}

function deferResumeUntilPageVisible(handler: VideoHandler): void {
  const controller = new AbortController();
  const { signal } = controller;
  const cancel = () => {
    controller.abort();
    if (handler.cancelDeferredTranslationResume === cancel) {
      handler.cancelDeferredTranslationResume = null;
    }
  };
  handler.cancelDeferredTranslationResume = cancel;

  handler.video.addEventListener(
    "play",
    () => {
      handler.pausedByTranslation = false;
      cancel();
    },
    { signal },
  );
  document.addEventListener(
    "visibilitychange",
    () => {
      if (isPageHidden()) return;
      cancel();
      playVideoAfterTranslation(handler);
    },
    { signal },
  );
}

export function cancelDeferredTranslationResume(handler: VideoHandler): void {
  if (!handler.cancelDeferredTranslationResume) return;
  handler.cancelDeferredTranslationResume();
  handler.pausedByTranslation = false;
}

export function resumeVideoAfterTranslation(handler: VideoHandler): void {
  if (!handler.pausedByTranslation) return;
  handler.cancelDeferredTranslationResume?.();
  if (
    handler.hasActiveSource() &&
    isPageHidden() &&
    !isVideoInPictureInPicture(handler)
  ) {
    deferResumeUntilPageVisible(handler);
    return;
  }
  playVideoAfterTranslation(handler);
}

async function requestApplyAndCacheTranslation(
  self: VideoHandler,
  options: {
    videoData: VideoData;
    requestLang: RequestLang;
    responseLang: ResponseLang;
    actionContext: ActionContext;
    cacheKey: string;
    cacheVideoId: string;
    cacheRequestLang: string;
    cacheResponseLang: string;
    onBeforeCache?: (result: TranslationAudioResult) => Promise<void> | void;
    onTranslationWaiting?: () => void;
  },
): Promise<TranslationAudioResult | null> {
  const safeResponseLang = sanitizeTargetLang(options.responseLang, "uk");
  const translateRes = await requestTranslationAudio(self.translationHandler, {
    videoData: options.videoData,
    requestLang: options.requestLang,
    responseLang: safeResponseLang,
    signal: self.actionsAbortController.signal,
    onTranslationWaiting: options.onTranslationWaiting,
  });
  if (!translateRes) return null;

  const updated = await updateTranslationIfFresh({
    url: translateRes.url,
    actionContext: options.actionContext,
    usedLivelyVoice: translateRes.usedLivelyVoice,
    isActionStale: (ctx) => self.isActionStale(ctx),
    updateTranslation: (url, ctx, usedLivelyVoice) =>
      self.updateTranslation(url, ctx, usedLivelyVoice),
  });
  if (!updated) return null;

  if (options.onBeforeCache) {
    await options.onBeforeCache(translateRes);
  }

  setTranslationCacheValue({
    cacheKey: options.cacheKey,
    setTranslation: (key, value) =>
      self.cacheManager.setTranslation(key, value),
    videoId: options.cacheVideoId,
    requestLang: options.cacheRequestLang,
    responseLang: safeResponseLang,
    fallbackUrl: translateRes.url,
    downloadTranslationUrl: self.downloadTranslation?.url,
    usedLivelyVoice: translateRes.usedLivelyVoice,
  });

  return translateRes;
}

export async function refreshTranslationAudio(
  this: VideoHandler,
): Promise<void> {
  if (!this.videoData || this.videoData.isStream) {
    return;
  }
  if (!this.hasActiveSource()) return;
  if (this.isRefreshingTranslation) return;
  const videoId = this.videoData.videoId;
  if (!videoId) return;
  if (this.actionsAbortController?.signal?.aborted) {
    this.resetActionsAbortController("refreshTranslationAudio");
  }
  this.isRefreshingTranslation = true;
  const actionContext: ActionContext = { gen: this.actionsGeneration, videoId };
  const safeToLang = sanitizeTargetLang(this.translateToLang, "uk");
  try {
    await requestApplyAndCacheTranslation(this, {
      videoData: this.videoData,
      requestLang: this.translateFromLang,
      responseLang: safeToLang,
      actionContext,
      cacheKey: this.getTranslationCacheKey(
        videoId,
        this.translateFromLang,
        safeToLang,
      ),
      cacheVideoId: videoId,
      cacheRequestLang: this.translateFromLang,
      cacheResponseLang: safeToLang,
    });
  } finally {
    this.isRefreshingTranslation = false;
  }
}

async function applyTranslationSource(
  handler: VideoHandler,
  sourceUrl: string,
  actionContext?: ActionContext,
): Promise<ApplyTranslationSourceResult> {
  // Обробка безкоштовного WebSpeech (Chrome <-> Edge) Lip-Sync джерела
  if (isFreeTtsUrl(sourceUrl)) {
    const freeCtrl = getFreeLipSyncController(handler);
    const didSetSource = freeCtrl.src !== sourceUrl;
    try {
      if (!freeCtrl.isActive || didSetSource) {
        const ok = await freeCtrl.activate(sourceUrl, handler.activeSubtitles);
        if (!ok) {
          return {
            status: "error",
            didSetSource: true,
            appliedSourceUrl: sourceUrl,
            error: new Error("Failed to initialize Free WebSpeech TTS"),
          };
        }
      }
      if (handler.isActionStale(actionContext)) {
        freeCtrl.stop();
        return {
          status: "stale",
          didSetSource: true,
          appliedSourceUrl: sourceUrl,
        };
      }
      if (!handler.video.paused) {
        freeCtrl.syncToVideoTime("playing");
      }
      return {
        status: "success",
        didSetSource: true,
        appliedSourceUrl: sourceUrl,
      };
    } catch (error) {
      return {
        status: "error",
        didSetSource: true,
        appliedSourceUrl: sourceUrl,
        error,
      };
    }
  }

  // Зупиняємо контролер безкоштовного TTS, якщо переходимо на звичайний аудіопотік
  getFreeLipSyncController(handler).stop();

  const currentSrc = handler.audioPlayer.player.src;
  const didSetSource = currentSrc !== sourceUrl;
  translationSourceOwners.set(handler.audioPlayer.player, actionContext);
  let appliedSourceUrl: string | null = null;

  if (didSetSource) {
    handler.audioPlayer.player.src = sourceUrl;
    appliedSourceUrl = sourceUrl;
  }

  try {
    if (didSetSource) {
      await handler.audioPlayer.init();
    }
    if (handler.isActionStale(actionContext)) {
      await rollbackStaleAppliedSourceIfStillCurrent(
        handler,
        appliedSourceUrl,
        actionContext,
      );
      return {
        status: "stale",
        didSetSource,
        appliedSourceUrl,
      };
    }

    await resumePlayerAudioContextIfNeeded(handler);

    if (handler.isActionStale(actionContext)) {
      await rollbackStaleAppliedSourceIfStillCurrent(
        handler,
        appliedSourceUrl,
        actionContext,
      );
      return {
        status: "stale",
        didSetSource,
        appliedSourceUrl,
      };
    }

    if (!handler.video.paused && handler.audioPlayer.player.src) {
      handler.audioPlayer.player.lipSync("play");
    }

    return {
      status: "success",
      didSetSource,
      appliedSourceUrl,
    };
  } catch (error: unknown) {
    return {
      status: "error",
      didSetSource,
      appliedSourceUrl,
      error,
    };
  }
}

function getTranslationActiveVoiceLabel(usedLivelyVoice?: boolean): string {
  return t(usedLivelyVoice ? "VOTLiveVoicesTitle" : "VOTStandardVoicesTitle");
}

export async function updateTranslation(
  this: VideoHandler,
  audioUrl: string,
  actionContext?: ActionContext,
  usedLivelyVoice = this.data?.useLivelyVoice !== false,
): Promise<void> {
  await this.waitForPendingStopTranslate();
  if (this.isActionStale(actionContext)) return;
  if (!this.audioPlayer) {
    this.createPlayer();
  }
  if (this.audioPlayer.audioContext?.state === "closed") {
    this.createPlayer();
  }

  const applyResult = await applyTranslationSource(
    this,
    audioUrl,
    actionContext,
  );
  const appliedSourceUrl = applyResult.appliedSourceUrl;

  if (applyResult.status === "stale") return;

  if (applyResult.status === "error") {
    await rollbackStaleAppliedSourceIfStillCurrent(
      this,
      appliedSourceUrl,
      actionContext,
    );
    const msg = toErrorMessage(applyResult.error);
    this.transformBtn("error", msg);
    return;
  }

  this.clearVolumeLinkState();
  this.setupAudioSettings();
  this.transformBtn("success", getTranslationActiveVoiceLabel(usedLivelyVoice));
  this.afterUpdateTranslation(audioUrl);
}

export function syncTranslationPlaybackVolume(this: VideoHandler): void {
  const player = this.audioPlayer?.player;
  const overlayViewControls =
    this.uiManager.votOverlayView?.overlayViewControls;
  const nextVolume = overlayViewControls?.getTranslationVolume();
  applyTranslationPlaybackVolume(player, nextVolume, this.data?.defaultVolume);
  const resolvedVol =
    typeof nextVolume === "number"
      ? nextVolume
      : (this.data?.defaultVolume ?? 100);
  getFreeLipSyncController(this).volume = resolvedVol / 100;
}

export async function translateFunc(
  this: VideoHandler,
  VIDEO_ID: string,
  _isStream: boolean,
  requestLang: string,
  responseLang: string,
): Promise<void> {
  await this.waitForPendingStopTranslate();
  await this.videoValidator();

  if (this.actionsAbortController?.signal?.aborted) {
    this.resetActionsAbortController("translateFunc");
  }
  const overlayView = this.uiManager.votOverlayView;
  if (!overlayView?.overlayViewControls) {
    return;
  }
  overlayView.overlayViewControls.setIsLoading(true);
  this.volumeOnStart = this.getVideoVolume();
  if (!VIDEO_ID) {
    await this.updateTranslationErrorMsg(
      new VOTLocalizedError("VOTNoVideoIDFound"),
      this.actionsAbortController.signal,
    );
    return;
  }
  const videoData = this.videoData;
  if (!videoData) {
    await this.updateTranslationErrorMsg(
      new VOTLocalizedError("VOTNoVideoIDFound"),
      this.actionsAbortController.signal,
    );
    return;
  }

  const safeResponseLang = sanitizeTargetLang(responseLang, "uk");
  const cacheKey = this.getTranslationCacheKey(
    VIDEO_ID,
    requestLang,
    safeResponseLang,
  );
  const activeKey = `video_${cacheKey}`;

  if (this.activeTranslation?.key === activeKey) {
    await this.activeTranslation.promise;
    return;
  }

  const actionContext: ActionContext = {
    gen: this.actionsGeneration,
    videoId: VIDEO_ID,
  };

  let cleanupPauseListener: (() => void) | undefined;

  const translationPromise = (async () => {
    if (this.isActionStale(actionContext)) {
      return;
    }
    const reqLang = requestLang as RequestLang;
    const resLang = safeResponseLang as ResponseLang;
    const applyTranslationUrl = async (
      url: string,
      usedLivelyVoice?: boolean,
    ) => await this.updateTranslation(url, actionContext, usedLivelyVoice);
    const cachedEntry = this.cacheManager.getTranslation(cacheKey);
    if (cachedEntry?.url) {
      const applied = await withStaleGuard(
        actionContext,
        (ctx) => this.isActionStale(ctx),
        () => applyTranslationUrl(cachedEntry.url, cachedEntry.useLivelyVoice),
      );
      if (!applied) return;
      return;
    }

    await requestApplyAndCacheTranslation(this, {
      videoData,
      requestLang: reqLang,
      responseLang: resLang,
      actionContext,
      cacheKey,
      cacheVideoId: VIDEO_ID,
      cacheRequestLang: requestLang,
      cacheResponseLang: safeResponseLang,
      onTranslationWaiting: () => {
        cleanupPauseListener = pauseVideoForTranslation(this);
      },
      onBeforeCache: () => {
        const preferredSubtitleLanguage = this.getPreferredSubtitlesLanguage(
          videoData.detectedLanguage,
          safeResponseLang,
        );
        if (!preferredSubtitleLanguage) {
          return;
        }
        const subsCacheKey = this.videoData
          ? this.getSubtitlesCacheKey(
              VIDEO_ID,
              this.videoData.detectedLanguage,
              preferredSubtitleLanguage,
            )
          : null;
        const cachedSubs = subsCacheKey
          ? this.cacheManager.getSubtitles(subsCacheKey)
          : null;
        const hasMatchingSubtitle =
          Array.isArray(cachedSubs) &&
          pickBestSubtitlesIndex(
            getIndexedSubtitleDescriptors(cachedSubs),
            videoData.detectedLanguage,
            preferredSubtitleLanguage,
          ) != null;
        if (!hasMatchingSubtitle) {
          if (subsCacheKey) this.cacheManager.deleteSubtitles(subsCacheKey);
          this.subtitles = [];
          this.subtitlesCacheKey = null;
        }
      },
    });
  })();

  this.activeTranslation = {
    key: activeKey,
    promise: translationPromise,
  };

  try {
    return await translationPromise;
  } finally {
    if (this.activeTranslation?.promise === translationPromise) {
      this.activeTranslation = null;
    }
    if (!this.activeTranslation) {
      cleanupPauseListener?.();
      resumeVideoAfterTranslation(this);
    }

    const isLoading =
      this.uiManager.votOverlayView.overlayViewControls?.getIsLoading();
    if (!this.activeTranslation && isLoading && !this.hasActiveSource()) {
      this.transformBtn("none", t("translateVideo"));
    }
  }
}
