"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { chatbotSpeechAdapter } from "@/features/main/components/chatbot/chatbot.tts";

export function useChatbotSpeech(enabled: boolean) {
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

      return adapter.speak(text ?? "");
    },
    [adapter, enabled],
  );

  return {
    isSupported,
    speak,
    stop,
  };
}
