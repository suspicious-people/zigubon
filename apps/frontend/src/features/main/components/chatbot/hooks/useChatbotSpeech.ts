"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  chatbotSpeechAdapter,
  type SpeechPlaybackOptions,
} from "@/features/main/components/chatbot/tts/chatbot.tts";

export function useChatbotSpeech(
  enabled: boolean,
  playbackOptions?: SpeechPlaybackOptions,
) {
  const adapter = useMemo(() => chatbotSpeechAdapter, []);
  const [isSupported, setIsSupported] = useState(false);

  useEffect(() => {
    setIsSupported(adapter.isSupported());
  }, [adapter]);

  useEffect(() => {
    if (!enabled) {
      adapter.stop();
    }
  }, [adapter, enabled]);

  useEffect(() => {
    return () => {
      adapter.stop();
    };
  }, [adapter]);

  const stop = useCallback(() => {
    adapter.stop();
  }, [adapter]);

  const speak = useCallback(
    (text: string | null | undefined) => {
      if (!enabled || !adapter.isSupported()) {
        console.info("[chatbot][tts] skipped", {
          enabled,
          supported: adapter.isSupported(),
          hasText: Boolean(text?.trim()),
        });
        return Promise.resolve();
      }

      return adapter.speak(text ?? "", playbackOptions);
    },
    [adapter, enabled, playbackOptions],
  );

  const forceSpeak = useCallback(
    (text: string | null | undefined) => {
      if (!adapter.isSupported()) {
        console.info("[chatbot][tts] force_skipped", {
          supported: adapter.isSupported(),
          hasText: Boolean(text?.trim()),
        });
        return Promise.resolve();
      }

      return adapter.speak(text ?? "", playbackOptions);
    },
    [adapter, playbackOptions],
  );

  return {
    forceSpeak,
    isSupported,
    speak,
    stop,
  };
}
