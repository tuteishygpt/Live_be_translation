import type { JSX } from "solid-js";
import { t } from "../../localization/localizationProvider";
import { getEnvironmentInfo } from "../../utils/environment";
import { getGMInfo } from "../../utils/gm";
import { AboutItem } from "./AboutItem";

export type AboutSectionProps = {
  ref?: (element: HTMLElement) => void;
};

export function AboutSection(props: AboutSectionProps): JSX.Element {
  const envInfo = getEnvironmentInfo();
  const scriptVersion =
    envInfo.scriptVersion === "unknown"
      ? getGMInfo()?.script?.version || t("notFound")
      : envInfo.scriptVersion;

  return (
    <vot-block ref={props.ref} class="vot-about-section">
      <AboutItem label={t("VOTVersion")}>{scriptVersion}</AboutItem>
      <AboutItem label={t("VOTLoader")}>{envInfo.loader}</AboutItem>
      <AboutItem label={t("VOTBrowser")}>
        {`${envInfo.browser} (${envInfo.os})`}
      </AboutItem>
    </vot-block>
  );
}
