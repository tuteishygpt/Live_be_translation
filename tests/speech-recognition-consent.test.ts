import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  resolveFreeTranslatedSubtitlesForVideo,
  stopSpeechRecognition,
} from "../src/modules/freePipeline/freeStt";
import { getLiveSpeech } from "../src/modules/freePipeline/liveSpeech";
import { isSpeechSentToGoogle } from "../src/utils/edgeBrowser";
import type { VideoHandler } from "../src/VideoHandler";

const startSession = vi.fn();
class FakeRecognition {
  start = startSession;
  stop() {}
  abort() {}
}
const track = { kind: "audio", readyState: "live" };
const captureStream = vi.fn(() => ({ getAudioTracks: () => [track] }));

function createHandler(recognizeSpeech?: boolean): VideoHandler {
  const video = Object.assign(new EventTarget(), {
    paused: false,
    currentTime: 0,
    closest: () => null,
    captureStream,
  });
  return {
    video,
    site: { host: "vimeo" },
    videoData: { videoId: "1", subtitles: [] },
    subtitles: [],
    data: { recognizeSpeech },
  } as unknown as VideoHandler;
}

const resolve = (handler: VideoHandler) =>
  resolveFreeTranslatedSubtitlesForVideo(handler, "en", "uk");

describe("sending the sound of a video to the recognizer", () => {
  beforeEach(() => {
    vi.stubGlobal("navigator", { userAgent: "Chrome/159.0.0.0" });
    vi.stubGlobal("webkitSpeechRecognition", FakeRecognition);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  test.each([
    ["Chrome", "other", true],
    ["Edge that calls itself Chrome", "edge", false],
    ["an unknown browser", null, false],
  ])("the default for %s", async (_name, answer, expected) => {
    vi.useFakeTimers();
    vi.stubGlobal("__VOT_EXT_BG_BRIDGE__", true);
    let current: string | null = null;
    vi.stubGlobal("document", {
      documentElement: { getAttribute: () => current },
    });
    const isOn = isSpeechSentToGoogle();
    await vi.advanceTimersByTimeAsync(300);
    current = answer;
    await vi.advanceTimersByTimeAsync(2000);
    expect(await isOn).toBe(expected);
    vi.useRealTimers();
  });

  test.each([false, undefined])(
    "does not happen while the setting is %s",
    async (recognizeSpeech) => {
      expect(await resolve(createHandler(recognizeSpeech))).toBeNull();
      expect(captureStream).not.toHaveBeenCalled();
      expect(startSession).not.toHaveBeenCalled();
    },
  );

  test("starts when it is on and stops at once", async () => {
    const handler = createHandler(true);
    const speech = getLiveSpeech(await resolve(handler));
    speech?.retain("voice");
    speech?.retain("captions");
    expect(startSession).toHaveBeenCalledTimes(1);

    handler.data.recognizeSpeech = false;
    expect(stopSpeechRecognition(handler)).toBe(true);
    handler.video.dispatchEvent(new Event("timeupdate"));
    expect(startSession).toHaveBeenCalledTimes(1);
    expect(await resolve(handler)).toBeNull();
    expect(stopSpeechRecognition(handler)).toBe(false);
  });
});
