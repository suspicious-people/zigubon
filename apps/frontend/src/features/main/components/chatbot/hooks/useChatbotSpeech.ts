"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const playbackOptionsRef = useRef(playbackOptions);
  const speakingPlaybackCountRef = useRef(0);

  useEffect(() => {
    playbackOptionsRef.current = playbackOptions;
  }, [playbackOptions]);

  useEffect(() => {
    setIsSupported(adapter.isSupported());
  }, [adapter]);

  useEffect(() => {
    if (!enabled) {
      adapter.stop();
      speakingPlaybackCountRef.current = 0;
      setIsSpeaking(false);
      setAudioLevel(0);
    }
  }, [adapter, enabled]);

  useEffect(() => {
    return () => {
      adapter.stop();
    };
  }, [adapter]);

  const stop = useCallback(() => {
    adapter.stop();
    speakingPlaybackCountRef.current = 0;
    setIsSpeaking(false);
    setAudioLevel(0);
  }, [adapter]);

  const mergedPlaybackOptions = useMemo<SpeechPlaybackOptions>(
    () => ({
      onAudioLevelChange: (level) => {
        playbackOptionsRef.current?.onAudioLevelChange?.(level);
        setAudioLevel((current) =>
          Math.abs(current - level) < 0.015 ? current : level,
        );
      },
      onPlaybackEnd: () => {
        playbackOptionsRef.current?.onPlaybackEnd?.();
        speakingPlaybackCountRef.current = Math.max(
          0,
          speakingPlaybackCountRef.current - 1,
        );

        if (speakingPlaybackCountRef.current === 0) {
          setIsSpeaking(false);
          setAudioLevel(0);
        }
      },
      onPlaybackStart: () => {
        playbackOptionsRef.current?.onPlaybackStart?.();
        speakingPlaybackCountRef.current += 1;
        setIsSpeaking(true);
      },
      get voice() {
        return playbackOptionsRef.current?.voice;
      },
      get volume() {
        return playbackOptionsRef.current?.volume;
      },
    }),
    [],
  );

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

      return adapter.speak(text ?? "", mergedPlaybackOptions);
    },
    [adapter, enabled, mergedPlaybackOptions],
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

      return adapter.speak(text ?? "", mergedPlaybackOptions);
    },
    [adapter, mergedPlaybackOptions],
  );

  return {
    audioLevel,
    forceSpeak,
    isSpeaking,
    isSupported,
    speak,
    stop,
  };
}
