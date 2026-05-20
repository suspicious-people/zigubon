"use client";

import { API_BASE_URL } from "@/lib/constants";
import { CHATBOT_TTS_DEFAULT_VOLUME } from "@/features/main/components/chatbot/tts/chatbot.tts-settings";
export {
  CHATBOT_TTS_DEFAULT_VOICE,
  CHATBOT_TTS_DEFAULT_VOLUME,
  CHATBOT_TTS_VOICE_OPTIONS,
  type ChatbotTtsVoiceOption,
} from "@/features/main/components/chatbot/tts/chatbot.tts-settings";

export type SpeechAdapter = {
  isSupported: () => boolean;
  speak: (text: string, options?: SpeechPlaybackOptions) => Promise<void>;
  stop: () => void;
};

export type SpeechPlaybackOptions = {
  onAudioLevelChange?: (level: number) => void;
  onPlaybackEnd?: () => void;
  onPlaybackStart?: () => void;
  voice?: string | null;
  volume?: number | null;
};

type BrowserWindowWithSpeechSynthesis = Window & {
  speechSynthesis?: SpeechSynthesis;
};
type BrowserWindowWithWebAudio = Window & {
  webkitAudioContext?: typeof AudioContext;
};

function getSpeechSynthesis() {
  if (typeof window === "undefined") {
    return null;
  }

  return (window as BrowserWindowWithSpeechSynthesis).speechSynthesis ?? null;
}

function clampVolume(volume: number | null | undefined) {
  if (typeof volume !== "number" || Number.isNaN(volume)) {
    return CHATBOT_TTS_DEFAULT_VOLUME;
  }

  return Math.min(1, Math.max(0, volume));
}

export class BrowserSpeechAdapter implements SpeechAdapter {
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private activeResolve: (() => void) | null = null;
  private activePlaybackStarted = false;

  isSupported() {
    return Boolean(
      getSpeechSynthesis() && typeof SpeechSynthesisUtterance !== "undefined",
    );
  }

  speak(text: string, options?: SpeechPlaybackOptions) {
    const speechSynthesis = getSpeechSynthesis();
    if (!speechSynthesis || typeof SpeechSynthesisUtterance === "undefined") {
      console.info("[chatbot][tts] unsupported");
      return Promise.resolve();
    }

    const trimmedText = text.trim();
    if (!trimmedText) {
      console.info("[chatbot][tts] empty_text");
      return Promise.resolve();
    }

    this.stop();

    return new Promise<void>((resolve) => {
      const utterance = new SpeechSynthesisUtterance(trimmedText);
      const finish = () => {
        console.info("[chatbot][tts] finished");
        if (this.activeUtterance !== utterance) {
          resolve();
          return;
        }

        if (this.activePlaybackStarted) {
          options?.onAudioLevelChange?.(0);
          options?.onPlaybackEnd?.();
        }

        this.activeUtterance = null;
        this.activeResolve = null;
        this.activePlaybackStarted = false;
        resolve();
      };

      this.activeUtterance = utterance;
      this.activeResolve = finish;
      this.activePlaybackStarted = false;
      utterance.lang = "ko-KR";
      utterance.rate = 1;
      utterance.pitch = 1;
      utterance.volume = clampVolume(options?.volume);
      utterance.onstart = () => {
        if (this.activeUtterance !== utterance) {
          return;
        }

        this.activePlaybackStarted = true;
        options?.onPlaybackStart?.();
        options?.onAudioLevelChange?.(0.56);
      };
      utterance.onend = finish;
      utterance.onerror = finish;
      speechSynthesis.resume();
      console.info("[chatbot][tts] speak", {
        text: trimmedText,
      });
      speechSynthesis.speak(utterance);
    });
  }

  stop() {
    const resolve = this.activeResolve;
    this.activeUtterance = null;
    this.activeResolve = null;
    getSpeechSynthesis()?.cancel();
    resolve?.();
  }
}

class OpenAiSpeechAdapter implements SpeechAdapter {
  private readonly fallbackAdapter = new BrowserSpeechAdapter();
  private activeAbortController: AbortController | null = null;
  private activeAudio: HTMLAudioElement | null = null;
  private activeAudioLevelFrameId: number | null = null;
  private activeAudioContext: AudioContext | null = null;
  private activeObjectUrl: string | null = null;
  private activeResolve: (() => void) | null = null;
  private activePlaybackOptions: SpeechPlaybackOptions | null = null;
  private activePlaybackStarted = false;

  isSupported() {
    if (typeof window === "undefined") {
      return false;
    }

    return (
      (typeof Audio !== "undefined" &&
        typeof URL !== "undefined" &&
        typeof fetch !== "undefined") ||
      this.fallbackAdapter.isSupported()
    );
  }

  async speak(text: string, options?: SpeechPlaybackOptions) {
    const trimmedText = text.trim();
    if (!trimmedText) {
      console.info("[chatbot][tts] empty_text");
      return;
    }

    if (
      typeof Audio === "undefined" ||
      typeof URL === "undefined" ||
      typeof fetch === "undefined"
    ) {
      return this.fallbackAdapter.speak(trimmedText, options);
    }

    this.stop();

    try {
      const abortController = new AbortController();
      this.activeAbortController = abortController;
      console.info("[chatbot][tts] ai_speech_request", {
        textLength: trimmedText.length,
      });
      const response = await fetch(`${API_BASE_URL}/api/ai/chat/speech`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "audio/mpeg, application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          input: trimmedText,
          voice: options?.voice || undefined,
        }),
        cache: "no-store",
        signal: abortController.signal,
      });

      if (!response.ok) {
        throw new Error(`AI speech request failed: ${response.status}`);
      }

      const audioBlob = await response.blob();
      if (audioBlob.size === 0) {
        throw new Error("AI speech response is empty");
      }

      if (this.activeAbortController !== abortController) {
        return;
      }

      const objectUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(objectUrl);
      audio.volume = clampVolume(options?.volume);
      this.activeAudio = audio;
      this.activeObjectUrl = objectUrl;
      this.activePlaybackOptions = options ?? null;
      this.activePlaybackStarted = false;

      await new Promise<void>((resolve, reject) => {
        const finish = () => {
          if (this.activeAudio !== audio) {
            resolve();
            return;
          }

          console.info("[chatbot][tts] ai_speech_finished");
          this.cleanupActivePlayback({ resolvePromise: false });
          resolve();
        };
        const fail = (error?: unknown) => {
          if (this.activeAudio !== audio) {
            resolve();
            return;
          }

          reject(
            error instanceof Error
              ? error
              : new Error("AI speech playback failed"),
          );
        };

        this.activeResolve = resolve;
        audio.onplay = () => {
          if (this.activeAudio !== audio) {
            return;
          }

          this.activePlaybackStarted = true;
          options?.onPlaybackStart?.();
          this.startAudioLevelTracking(audio, options);
        };
        audio.onended = finish;
        audio.onerror = () => fail();
        void audio.play().catch(fail);
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }

      console.warn("[chatbot][tts] ai_speech_failed_fallback", error);
      this.cleanupActivePlayback();
      await this.fallbackAdapter.speak(trimmedText, options);
    }
  }

  stop() {
    this.activeAbortController?.abort();
    this.activeAbortController = null;
    this.cleanupActivePlayback();
    this.fallbackAdapter.stop();
  }

  private cleanupActivePlayback(options?: { resolvePromise?: boolean }) {
    const resolve = this.activeResolve;
    const audio = this.activeAudio;
    const playbackOptions = this.activePlaybackOptions;
    const objectUrl = this.activeObjectUrl;

    this.activeAbortController = null;
    this.activeResolve = null;
    this.activeAudio = null;
    this.activePlaybackOptions = null;
    this.activeObjectUrl = null;
    this.stopAudioLevelTracking();

    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }

    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }

    if (this.activePlaybackStarted) {
      playbackOptions?.onAudioLevelChange?.(0);
      playbackOptions?.onPlaybackEnd?.();
    }
    this.activePlaybackStarted = false;

    if (options?.resolvePromise !== false) {
      resolve?.();
    }
  }

  private startAudioLevelTracking(
    audio: HTMLAudioElement,
    options?: SpeechPlaybackOptions,
  ) {
    this.stopAudioLevelTracking();

    if (typeof window === "undefined") {
      return;
    }

    const AudioContextConstructor =
      window.AudioContext ??
      (window as BrowserWindowWithWebAudio).webkitAudioContext;

    if (!AudioContextConstructor) {
      options?.onAudioLevelChange?.(0.56);
      return;
    }

    try {
      const audioContext = new AudioContextConstructor();
      const source = audioContext.createMediaElementSource(audio);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.78;
      const dataArray = new Uint8Array(analyser.fftSize);
      source.connect(analyser);
      analyser.connect(audioContext.destination);
      this.activeAudioContext = audioContext;
      void audioContext.resume();

      const tick = () => {
        if (this.activeAudio !== audio) {
          return;
        }

        analyser.getByteTimeDomainData(dataArray);

        let sumSquares = 0;
        for (const value of dataArray) {
          const centered = (value - 128) / 128;
          sumSquares += centered * centered;
        }

        const rms = Math.sqrt(sumSquares / dataArray.length);
        const level = Math.min(1, Math.max(0, rms * 5.4));
        options?.onAudioLevelChange?.(level);
        this.activeAudioLevelFrameId = window.requestAnimationFrame(tick);
      };

      tick();
    } catch {
      options?.onAudioLevelChange?.(0.56);
    }
  }

  private stopAudioLevelTracking() {
    if (
      this.activeAudioLevelFrameId !== null &&
      typeof window !== "undefined"
    ) {
      window.cancelAnimationFrame(this.activeAudioLevelFrameId);
    }

    this.activeAudioLevelFrameId = null;
    void this.activeAudioContext?.close().catch(() => undefined);
    this.activeAudioContext = null;
  }
}

export const chatbotSpeechAdapter = new OpenAiSpeechAdapter();
