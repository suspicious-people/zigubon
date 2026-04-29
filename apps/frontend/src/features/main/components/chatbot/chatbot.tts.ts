"use client";

export type SpeechAdapter = {
  isSupported: () => boolean;
  speak: (text: string) => Promise<void>;
  stop: () => void;
};

type BrowserWindowWithSpeechSynthesis = Window & {
  speechSynthesis?: SpeechSynthesis;
};

function getSpeechSynthesis() {
  if (typeof window === "undefined") {
    return null;
  }

  return (window as BrowserWindowWithSpeechSynthesis).speechSynthesis ?? null;
}

export class BrowserSpeechAdapter implements SpeechAdapter {
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private activeResolve: (() => void) | null = null;

  isSupported() {
    return Boolean(
      getSpeechSynthesis() && typeof SpeechSynthesisUtterance !== "undefined",
    );
  }

  speak(text: string) {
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

        this.activeUtterance = null;
        this.activeResolve = null;
        resolve();
      };

      this.activeUtterance = utterance;
      this.activeResolve = finish;
      utterance.lang = "ko-KR";
      utterance.rate = 1;
      utterance.pitch = 1;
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

export const chatbotSpeechAdapter = new BrowserSpeechAdapter();
