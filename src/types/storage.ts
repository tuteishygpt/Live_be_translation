import type { ResponseLang } from "@vot.js/shared/types/data";
import type { RawHotkey } from "#modules/hotkeys/types.ts";
import type { LangOverride } from "../localization/localizationProvider";
import type { QuickAction } from "../ui/quickAction.ts";
import type { LanguageSelectKey } from "./components/select";
import type { Position } from "./components/votButton";
import type { SubtitleFontFamily, SubtitleFormat } from "./subtitles.ts";

export type VoiceGenderChoice = "auto" | "male" | "female";

export const AUTO_SUBTITLE_LANGUAGE_VALUE = "auto" as const;
export const ORIGINAL_SUBTITLE_LANGUAGE_VALUE = "original" as const;

export type SubtitleResponseLanguageMode =
  | typeof AUTO_SUBTITLE_LANGUAGE_VALUE
  | typeof ORIGINAL_SUBTITLE_LANGUAGE_VALUE;
export type ResponseLanguageSubtitles =
  | SubtitleResponseLanguageMode
  | Exclude<LanguageSelectKey, "auto">;

export const storageKeys = [
  "autoTranslate",
  "autoTranslateShorts",
  "recognizeSpeech",
  "voiceGender",
  "autoPauseOnTranslate",
  "autoSubtitles",
  "dontTranslateLanguages",
  "dontTranslateByYTMusic",
  "enabledAutoVolume",
  "enabledSmartDucking",
  "autoVolume",
  "smartDuckingStrength",
  "ttsAdaptiveSpeed",
  "ttsSpeedUp",
  "ttsMaxSpeed",
  "ttsLipSyncTolerance",
  "translationSegmentMinutes",
  "ttsSlowDownVideo",
  "ttsMinVideoSpeed",
  "buttonPos",
  "showVideoSlider",
  "syncVolume",
  "downloadWithName",
  "sendNotifyOnComplete",
  "subtitlesMaxLength",
  "subtitlesSmartLayout",
  "highlightWords",
  "subtitlesFontSize",
  "subtitlesFontFamily",
  "subtitlesOpacity",
  "subtitlesDownloadFormat",
  "responseLanguage",
  "responseLanguageSubtitles",
  "subtitlesTranslationLanguage",
  "defaultVolume",
  "onlyBypassMediaCSP",
  "newAudioPlayer",
  "quickAction1",
  "quickAction2",
  "translationHotkey",
  "subtitlesHotkey",
  "pipHotkey",
  "audioBooster",
  "useLivelyVoice",
  "autoHideButtonDelay",
  "compatVersion",
  "localeLangOverride",
] as const;

export type CompatibilityVersion =
  | ""
  | "2025-05-09"
  | "2026-08-18"
  | "2026-11-07"
  | "2026-12-26";

export type StorageData = {
  autoTranslate: boolean;
  autoTranslateShorts: boolean;
  /**
   * Розпізнавати мовлення у відео без субтитрів. Chrome надсилає його звук до
   * Google, а Edge — до Microsoft, тож в Edge це спершу вимкнено.
   */
  recognizeSpeech: boolean;
  /** Voices like those in the video or always the same one. */
  voiceGender: VoiceGenderChoice;
  autoPauseOnTranslate: boolean;
  autoSubtitles: boolean;
  dontTranslateLanguages: LanguageSelectKey[];
  dontTranslateByYTMusic: boolean;
  enabledAutoVolume: boolean;
  enabledSmartDucking: boolean;
  autoVolume: number;
  smartDuckingStrength: number;
  /**
   * Автоматичне налаштування швидкості TTS без обрізання аудіодоріжки.
   */
  ttsAdaptiveSpeed: boolean;
  /**
   * Дозволити прискорення TTS для точного накладання Lip-Sync.
   */
  ttsSpeedUp: boolean;
  /**
   * Максимальне прискорення TTS у відсотках (100..200).
   */
  ttsMaxSpeed: number;
  /**
   * Допустиме відхилення Lip-Sync у два боки (-50..+50).
   */
  ttsLipSyncTolerance: number;
  translationSegmentMinutes: number;
  /**
   * Сповільнювати відео під точне накладання TTS.
   */
  ttsSlowDownVideo: boolean;
  /**
   * Мінімальна швидкість відео при сповільненні (50..100%).
   */
  ttsMinVideoSpeed: number;
  buttonPos: Position;
  showVideoSlider: boolean;
  syncVolume: boolean;
  downloadWithName: boolean;
  sendNotifyOnComplete: boolean;
  subtitlesMaxLength: number;
  subtitlesSmartLayout: boolean;
  highlightWords: boolean;
  subtitlesFontSize: number;
  subtitlesFontFamily: SubtitleFontFamily;
  subtitlesOpacity: number;
  subtitlesDownloadFormat: SubtitleFormat;
  responseLanguage: ResponseLang;
  responseLanguageSubtitles: ResponseLanguageSubtitles;
  subtitlesTranslationLanguage: LangOverride;
  defaultVolume: number;
  onlyBypassMediaCSP: boolean;
  newAudioPlayer: boolean;
  quickAction1: QuickAction;
  quickAction2: QuickAction;
  // hotkey block
  translationHotkey: RawHotkey;
  subtitlesHotkey: RawHotkey;
  pipHotkey: RawHotkey;
  // other
  audioBooster: boolean;
  useLivelyVoice: boolean;
  autoHideButtonDelay: number;
  compatVersion: CompatibilityVersion;
  localeLangOverride: string;
};

export type StorageKey = keyof StorageData extends (typeof storageKeys)[number]
  ? (typeof storageKeys)[number]
  : never;
