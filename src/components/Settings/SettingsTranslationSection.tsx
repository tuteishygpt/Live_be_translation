import {
  FREE_AVAILABLE_SOURCE_LANGS,
} from "#utils/localization.ts";
import { type JSX, mergeProps } from "solid-js";

import {
  localizationProvider,
  t,
} from "../../localization/localizationProvider";
import { setSettings, settings } from "../../stores/settings";
import type { LanguageSelectKey } from "../../types/components/select";
import type { VoiceGenderChoice } from "../../types/storage";
import { isSupportGMXhr } from "../../utils/gm";
import {
  genSelectOptionsByLangs,
  Select,
  type SelectOption,
} from "../Control/Select";
import { Slider } from "../Control/Slider";
import { SliderLabel } from "../Control/SliderLabel";
import { SliderWrapper } from "../Control/SliderWrapper";
import { Switch } from "../Control/Switch";
import { SettingsSection } from "./SettingsSection";

export type SettingsTranslationSectionProps = {
  isAudioContextSupported?: boolean;
  isCanDetectMusic?: boolean;
  onAutoTranslateChange?: (checked: boolean) => void;
  onAutoTranslateShortsChange?: (checked: boolean) => void;
  onRecognizeSpeechChange?: (checked: boolean) => void;
  onVoiceGenderSelect?: (value: VoiceGenderChoice) => void;
  onAutoPauseOnTranslateChange?: (checked: boolean) => void;
  onAutoSubtitlesChange?: (checked: boolean) => void;
  onDontTranslateLanguagesChange?: (
    selectedLanguages: LanguageSelectKey[],
    changedLanguage: LanguageSelectKey,
  ) => void;
  onDontTranslateByYTMusicChange?: (checked: boolean) => void;
  onEnabledAutoVolumeChange?: (checked: boolean) => void;
  onAutoVolumeInput?: (volume: number) => void;
  onSmartDuckingStrengthInput?: (volume: number) => void;
  onEnabledSmartDuckingChange?: (checked: boolean) => void;
  onTtsAdaptiveSpeedChange?: (checked: boolean) => void;
  onTtsSpeedUpChange?: (checked: boolean) => void;
  onTtsMaxSpeedInput?: (value: number) => void;
  onTtsLipSyncToleranceInput?: (value: number) => void;
  onTtsSlowDownVideoChange?: (checked: boolean) => void;
  onTtsMinVideoSpeedInput?: (value: number) => void;
  onTranslationSegmentMinutesInput?: (value: number) => void;
  onShowVideoSliderChange?: (checked: boolean) => void;
  onAudioBoosterChange?: (checked: boolean) => void;
  onSyncVolumeChange?: (checked: boolean) => void;
  onDownloadWithNameChange?: (checked: boolean) => void;
  onSendNotifyOnCompleteChange?: (checked: boolean) => void;
};

export function SettingsTranslationSection(
  props: SettingsTranslationSectionProps,
): JSX.Element {
  const finalProps = mergeProps(
    {
      isAudioContextSupported: false,
      isCanDetectMusic: false,
    },
    props,
  );

  const dontTranslateLanguagesOptions = genSelectOptionsByLangs(
    FREE_AVAILABLE_SOURCE_LANGS.filter(
      (l) => l !== "auto",
    ) as readonly LanguageSelectKey[],
  );

  const voiceGenderOptions: SelectOption[] = [
    { label: t("VOTVoiceGenderAuto"), value: "auto" },
    { label: t("VOTVoiceGenderMale"), value: "male" },
    { label: t("VOTVoiceGenderFemale"), value: "female" },
  ];

  const autoVolumeText = () =>
    `${settings.enabledSmartDucking ? settings.smartDuckingStrength : settings.autoVolume}%`;
  const ttsMaxSpeedText = () =>
    `${settings.ttsMaxSpeed}% (${(settings.ttsMaxSpeed / 100).toFixed(2)}x)`;
  const ttsMinVideoSpeedText = () =>
    `${settings.ttsMinVideoSpeed}% (${(settings.ttsMinVideoSpeed / 100).toFixed(2)}x)`;
  const ttsLipSyncToleranceText = () => {
    const val = settings.ttsLipSyncTolerance;
    if (val === 0) return `0% (0 ${t("VOTUnitMs")})`;
    const sign = val > 0 ? "+" : "";
    const ms = Math.round(val * 22);
    return `${sign}${val}% (${sign}${ms} ${t("VOTUnitMs")})`;
  };
  const translationSegmentMinutesText = () => {
    const mins = settings.translationSegmentMinutes || 15;
    if (mins >= 60 && mins % 60 === 0) {
      return `${mins} ${t("VOTUnitMin")} (${mins / 60} ${t("VOTUnitHour")})`;
    }
    return `${mins} ${t("VOTUnitMin")}`;
  };
  return (
    <SettingsSection isOpen={true} title={t("translationSettings")}>
      <Switch
        heading={t("VOTAutoTranslate")}
        checked={settings.autoTranslate}
        onChange={(checked) => {
          setSettings("autoTranslate", checked);
          finalProps.onAutoTranslateChange?.(checked);
        }}
      />
      <Switch
        heading={t("VOTAutoTranslateShorts")}
        checked={settings.autoTranslateShorts}
        onChange={(checked) => {
          setSettings("autoTranslateShorts", checked);
          finalProps.onAutoTranslateShortsChange?.(checked);
        }}
      />
      <Switch
        heading={t("VOTRecognizeSpeech")}
        description={t("VOTRecognizeSpeechDesc")}
        checked={settings.recognizeSpeech}
        onChange={(checked) => {
          setSettings("recognizeSpeech", checked);
          finalProps.onRecognizeSpeechChange?.(checked);
        }}
      />
      <Select
        title={t("VOTVoiceGender")}
        options={voiceGenderOptions}
        selectedValue={settings.voiceGender}
        onSelect={(option) => {
          const value = option.value as VoiceGenderChoice;
          setSettings("voiceGender", value);
          finalProps.onVoiceGenderSelect?.(value);
        }}
      >
        {t("VOTVoiceGender")}
      </Select>
      <Switch
        heading={t("VOTAutoPauseOnTranslate")}
        checked={settings.autoPauseOnTranslate}
        onChange={(checked) => {
          setSettings("autoPauseOnTranslate", checked);
          finalProps.onAutoPauseOnTranslateChange?.(checked);
        }}
      />
      <Switch
        heading={t("VOTAutoSubtitles")}
        checked={settings.autoSubtitles}
        onChange={(checked) => {
          setSettings("autoSubtitles", checked);
          finalProps.onAutoSubtitlesChange?.(checked);
        }}
      />
      <Select
        multiple={true}
        search={true}
        title={t("None")}
        options={dontTranslateLanguagesOptions}
        selectedValues={settings.dontTranslateLanguages}
        minSelected={0}
        onSelectionChange={(values, changedOption) => {
          setSettings("dontTranslateLanguages", values as LanguageSelectKey[]);
          finalProps.onDontTranslateLanguagesChange?.(
            values as LanguageSelectKey[],
            changedOption.value as LanguageSelectKey,
          );
        }}
      >
        {t("DontTranslateSelectedLanguages")}
      </Select>
      <Switch
        heading={t("DontTranslateByYTMusic")}
        description={t("VOTMusicDetectDesc")}
        checked={settings.dontTranslateByYTMusic}
        hidden={!finalProps.isCanDetectMusic}
        onChange={(checked) => {
          setSettings("dontTranslateByYTMusic", checked);
          finalProps.onDontTranslateByYTMusicChange?.(checked);
        }}
      />
      <Switch
        heading={t("VOTAutoReduceVolume")}
        checked={settings.enabledAutoVolume}
        onChange={(checked) => {
          setSettings("enabledAutoVolume", checked);
          finalProps.onEnabledAutoVolumeChange?.(checked);
        }}
      />
      <SliderWrapper>
        <SliderLabel
          value={autoVolumeText()}
          disabled={!settings.enabledAutoVolume}
        >
          {settings.enabledSmartDucking
            ? t("VOTSmartDuckingStrength")
            : t("VOTReducedVolumeLevel")}
        </SliderLabel>
        <Slider
          value={
            settings.enabledSmartDucking
              ? settings.smartDuckingStrength
              : settings.autoVolume
          }
          disabled={!settings.enabledAutoVolume}
          onInput={(val) => {
            if (settings.enabledSmartDucking) {
              setSettings("smartDuckingStrength", val);
              finalProps.onSmartDuckingStrengthInput?.(val);
              return;
            }

            setSettings("autoVolume", val);
            finalProps.onAutoVolumeInput?.(val);
          }}
        />
      </SliderWrapper>
      <Switch
        heading={t("smartDucking")}
        description={localizationProvider
          .get("VOTIncompatibleWith")
          .replace("{0}", t("VOTSyncVolume"))}
        disabled={settings.syncVolume || !settings.enabledAutoVolume}
        checked={settings.enabledSmartDucking}
        onChange={(checked) => {
          setSettings("enabledSmartDucking", checked);
          finalProps.onEnabledSmartDuckingChange?.(checked);
        }}
      />
      {/* Етап 1: Адаптивна швидкість TTS та прискорення */}
      <Switch
        heading={t("VOTTtsAdaptiveSpeed")}
        description={t("VOTTtsAdaptiveSpeedDesc")}
        checked={settings.ttsAdaptiveSpeed}
        onChange={(checked) => {
          setSettings("ttsAdaptiveSpeed", checked);
          finalProps.onTtsAdaptiveSpeedChange?.(checked);
        }}
      />
      <Switch
        heading={t("VOTTtsSpeedUp")}
        description={t("VOTTtsSpeedUpDesc")}
        checked={settings.ttsSpeedUp}
        onChange={(checked) => {
          setSettings("ttsSpeedUp", checked);
          finalProps.onTtsSpeedUpChange?.(checked);
        }}
      />
      <SliderWrapper>
        <SliderLabel
          value={ttsMaxSpeedText()}
          disabled={!settings.ttsSpeedUp && !settings.ttsAdaptiveSpeed}
        >
          {t("VOTTtsMaxSpeed")}
        </SliderLabel>
        <Slider
          min={100}
          max={200}
          step={5}
          value={settings.ttsMaxSpeed}
          disabled={!settings.ttsSpeedUp && !settings.ttsAdaptiveSpeed}
          onInput={(val) => {
            setSettings("ttsMaxSpeed", val);
            finalProps.onTtsMaxSpeedInput?.(val);
          }}
        />
      </SliderWrapper>
      {/* Етап 2 (Fallback 1): Сповільнення відео, якщо прискорення TTS не впоралось */}
      <Switch
        heading={t("VOTTtsSlowDownVideo")}
        description={t("VOTTtsSlowDownVideoDesc")}
        checked={settings.ttsSlowDownVideo}
        onChange={(checked) => {
          setSettings("ttsSlowDownVideo", checked);
          finalProps.onTtsSlowDownVideoChange?.(checked);
        }}
      />
      <SliderWrapper>
        <SliderLabel
          value={ttsMinVideoSpeedText()}
          disabled={!settings.ttsSlowDownVideo}
        >
          {t("VOTTtsMinVideoSpeed")}
        </SliderLabel>
        <Slider
          min={50}
          max={100}
          step={5}
          value={settings.ttsMinVideoSpeed}
          disabled={!settings.ttsSlowDownVideo}
          onInput={(val) => {
            setSettings("ttsMinVideoSpeed", val);
            finalProps.onTtsMinVideoSpeedInput?.(val);
          }}
        />
      </SliderWrapper>
      {/* Етап 3 (Fallback 2): Допустиме відхилення Lip-Sync (- / +), якщо сповільнення відео не вистачило */}
      <SliderWrapper>
        <SliderLabel value={ttsLipSyncToleranceText()}>
          {t("VOTTtsLipSyncTolerance")}
        </SliderLabel>
        <Slider
          min={-50}
          max={50}
          step={5}
          value={settings.ttsLipSyncTolerance}
          onInput={(val) => {
            setSettings("ttsLipSyncTolerance", val);
            finalProps.onTtsLipSyncToleranceInput?.(val);
          }}
        />
      </SliderWrapper>
      <SliderWrapper>
        <SliderLabel value={translationSegmentMinutesText()}>
          {t("VOTTranslationSegmentMinutes")}
        </SliderLabel>
        <Slider
          min={5}
          max={120}
          step={5}
          value={settings.translationSegmentMinutes}
          onInput={(val) => {
            setSettings("translationSegmentMinutes", val);
            finalProps.onTranslationSegmentMinutesInput?.(val);
          }}
        />
      </SliderWrapper>
      <Switch
        heading={t("showVideoVolumeSlider")}
        checked={settings.showVideoSlider}
        onChange={(checked) => {
          setSettings("showVideoSlider", checked);
          finalProps.onShowVideoSliderChange?.(checked);
        }}
      />
      <Switch
        heading={t("VOTAudioBooster")}
        description={
          finalProps.isAudioContextSupported
            ? undefined
            : t("VOTNeedWebAudioAPI")
        }
        checked={settings.audioBooster}
        disabled={!finalProps.isAudioContextSupported}
        onChange={(checked) => {
          setSettings("audioBooster", checked);
          finalProps.onAudioBoosterChange?.(checked);
        }}
      />
      <Switch
        heading={t("VOTSyncVolume")}
        description={t("VOTIncompatibleWith").replace("{0}", t("smartDucking"))}
        checked={settings.syncVolume}
        onChange={(checked) => {
          setSettings("syncVolume", checked);
          if (checked) {
            setSettings("enabledSmartDucking", false);
            finalProps.onEnabledSmartDuckingChange?.(checked);
          }

          finalProps.onSyncVolumeChange?.(checked);
        }}
      />
      <Switch
        heading={t("VOTDownloadWithName")}
        description={isSupportGMXhr ? undefined : t("VOTNotSupportedByLoader")}
        disabled={!isSupportGMXhr}
        checked={settings.downloadWithName}
        onChange={(checked) => {
          setSettings("downloadWithName", checked);
          finalProps.onDownloadWithNameChange?.(checked);
        }}
      />
      <Switch
        heading={t("VOTSendNotifyOnComplete")}
        checked={settings.sendNotifyOnComplete}
        onChange={(checked) => {
          setSettings("sendNotifyOnComplete", checked);
          finalProps.onSendNotifyOnCompleteChange?.(checked);
        }}
      />
    </SettingsSection>
  );
}
