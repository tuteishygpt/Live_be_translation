// CONFIGURATION

import type { CompatibilityVersion } from "../types/storage.ts";

export const EXT_NAME_FALLBACK = "Live BE Translation";

/**
 * 0% - 100% - default volume of the video with the translation
 */
export const DEFAULT_AUTO_VOLUME = 15;

/**
 * 0% - 100% - default strength of Smart Auto-Volume ducking.
 * The original track is lowered relative to its baseline while the translated
 * audio is audible; 0% keeps the baseline, 100% fully mutes it.
 */
export const DEFAULT_SMART_DUCKING_STRENGTH = 80;

/**
 * 100 - 3000 ms - delay before hiding button
 */
export const DEFAULT_AUTO_HIDE_DELAY = 1000;

export const ACTUAL_COMPAT_VERSION: CompatibilityVersion = "2026-12-26";
