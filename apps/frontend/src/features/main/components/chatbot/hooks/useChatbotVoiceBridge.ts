import { useCallback, useEffect, useEffectEvent, useRef } from "react";
import type { MutableRefObject } from "react";
import type { ChatbotRequest } from "@/features/main/components/chatbot/core/chatbot.types";
import {
  isVoiceCloseCommand,
  isVoiceWakeCommand,
  normalizeVoiceCommand,
  playVoiceModeSound,
} from "@/features/main/components/chatbot/voice/chatbot.voice-command";
import { useVoiceConversation } from "@/features/main/components/chatbot/voice/useVoiceConversation";

const VOICE_TTS_START_DELAY_MS = 700;

type SubmitChatRequest = (request: ChatbotRequest) => Promise<void>;

type UseChatbotVoiceBridgeParams = {
  speechAnswerEnabled: boolean;
  speechAnswerPreviewRequestId: number;
  forceSpeakChatbotReply: (text: string | null | undefined) => Promise<void>;
  setChatbotPanelOpen: (open: boolean) => void;
  setVoiceModeEnabled: (enabled: boolean) => void;
  speakChatbotReply: (text: string | null | undefined) => Promise<void>;
  stopChatbotSpeech: () => void;
  submitChatRequestRef: MutableRefObject<SubmitChatRequest>;
  voiceModeEnabled: boolean;
};

function delay(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export function useChatbotVoiceBridge({
  speechAnswerEnabled,
  speechAnswerPreviewRequestId,
  forceSpeakChatbotReply,
  setChatbotPanelOpen,
  setVoiceModeEnabled,
  speakChatbotReply,
  stopChatbotSpeech,
  submitChatRequestRef,
  voiceModeEnabled,
}: UseChatbotVoiceBridgeParams) {
  const handledVoiceTranscriptVersionRef = useRef(0);
  const handledSpeechPreviewRequestIdRef = useRef(0);
  const isSpeechPlaybackActiveRef = useRef(false);
  const {
    completeVoiceTurn,
    enterVoiceMode,
    enterStandbyMode,
    errorMessage,
    exitVoiceMode,
    interimTranscript,
    isStandbyMode,
    isVoiceMode,
    pauseListeningForSpeech,
    resumeActiveMode,
    status,
    transcript,
    transcriptVersion,
  } = useVoiceConversation();

  const speakWithPlaybackTracking = useCallback(
    (
      text: string | null | undefined,
      options?: {
        force?: boolean;
      },
    ) => {
      isSpeechPlaybackActiveRef.current = true;
      const speak = options?.force ? forceSpeakChatbotReply : speakChatbotReply;
      return speak(text).finally(() => {
        isSpeechPlaybackActiveRef.current = false;
      });
    },
    [forceSpeakChatbotReply, speakChatbotReply],
  );

  const startVoiceMode = useCallback(async () => {
    stopChatbotSpeech();
    setChatbotPanelOpen(true);
    setVoiceModeEnabled(true);
  }, [setChatbotPanelOpen, setVoiceModeEnabled, stopChatbotSpeech]);

  const handleVoiceTranscriptReady = useEffectEvent(
    (nextTranscript: string) => {
      const normalizedTranscript = normalizeVoiceCommand(nextTranscript);
      const isCloseCommand = isVoiceCloseCommand(normalizedTranscript);
      const isWakeCommand = isVoiceWakeCommand(normalizedTranscript);

      console.info("[voice][wake-check]", {
        rawTranscript: nextTranscript,
        normalizedTranscript,
        isStandbyMode,
        isWakeCommand,
        isCloseCommand,
      });

      if (isStandbyMode) {
        if (isWakeCommand) {
          setChatbotPanelOpen(true);
          resumeActiveMode();
          playVoiceModeSound("/sounds/voice-on.mp3", 0.75);
          console.info("[voice][wake-check] wake command matched from standby");
          return;
        }

        console.info("[voice][wake-check] standby mode ignored transcript");
        enterStandbyMode();
        return;
      }

      if (isCloseCommand) {
        playVoiceModeSound("/sounds/voice-off.mp3", 1);
        enterStandbyMode();
        console.info("[voice][wake-check] standby command matched");
        return;
      }

      if (isWakeCommand) {
        setChatbotPanelOpen(true);
        completeVoiceTurn();
        console.info(
          "[voice][wake-check] wake command ignored while already active",
        );
        return;
      }

      console.info("[voice][wake-check] forwarding transcript to chatbot");
      void submitChatRequestRef.current({
        message: nextTranscript,
        source: "VOICE",
      });
    },
  );

  useEffect(() => {
    let isCancelled = false;

    const syncVoiceMode = async () => {
      if (voiceModeEnabled) {
        if (isVoiceMode) {
          return;
        }

        stopChatbotSpeech();
        const started = await enterVoiceMode({ startInStandby: true });
        if (!started && !isCancelled) {
          setVoiceModeEnabled(false);
        }
        return;
      }

      if (isVoiceMode) {
        exitVoiceMode();
      }
    };

    void syncVoiceMode();

    return () => {
      isCancelled = true;
    };
  }, [
    enterVoiceMode,
    exitVoiceMode,
    isVoiceMode,
    setVoiceModeEnabled,
    stopChatbotSpeech,
    voiceModeEnabled,
  ]);

  useEffect(() => {
    if (
      !isVoiceMode ||
      !transcript ||
      transcriptVersion === handledVoiceTranscriptVersionRef.current
    ) {
      return;
    }

    handledVoiceTranscriptVersionRef.current = transcriptVersion;
    handleVoiceTranscriptReady(transcript);
  }, [handleVoiceTranscriptReady, isVoiceMode, transcript, transcriptVersion]);

  useEffect(() => {
    if (status === "LISTENING") {
      if (isSpeechPlaybackActiveRef.current) {
        void pauseListeningForSpeech();
        return;
      }

      stopChatbotSpeech();
    }
  }, [pauseListeningForSpeech, status, stopChatbotSpeech]);

  useEffect(() => {
    if (
      !speechAnswerEnabled ||
      speechAnswerPreviewRequestId === 0 ||
      speechAnswerPreviewRequestId === handledSpeechPreviewRequestIdRef.current
    ) {
      return;
    }

    handledSpeechPreviewRequestIdRef.current = speechAnswerPreviewRequestId;
    let isCancelled = false;

    const playSpeechAnswerPreview = async () => {
      if (isVoiceMode) {
        await pauseListeningForSpeech();
        await delay(VOICE_TTS_START_DELAY_MS);
      }

      if (isCancelled) {
        return;
      }

      await speakWithPlaybackTracking("음성 답변이 켜졌습니다.", {
        force: true,
      });

      if (!isCancelled && isVoiceMode) {
        completeVoiceTurn();
      }
    };

    void playSpeechAnswerPreview();

    return () => {
      isCancelled = true;
    };
  }, [
    completeVoiceTurn,
    isVoiceMode,
    pauseListeningForSpeech,
    speakWithPlaybackTracking,
    speechAnswerEnabled,
    speechAnswerPreviewRequestId,
  ]);

  return {
    completeVoiceTurn,
    errorMessage,
    exitVoiceMode,
    interimTranscript,
    isVoiceMode,
    pauseListeningForSpeech,
    speakWithPlaybackTracking,
    startVoiceMode,
    status,
    transcript,
    voicePanelProps: {
      errorMessage,
      interimTranscript,
      isVoiceMode,
      onExit: exitVoiceMode,
      onStart: startVoiceMode,
      status,
      transcript,
    },
    voiceTtsStartDelayMs: VOICE_TTS_START_DELAY_MS,
  };
}
