import { useCallback, useEffect, useEffectEvent, useRef } from "react";
import type { MutableRefObject } from "react";
import type { ChatbotRequest } from "@/features/main/components/chatbot/core/chatbot.types";
import {
  isContextualVoiceCommandAlias,
  isVoiceCloseCommand,
  isVoiceWakeCommand,
  normalizeVoiceChatTranscript,
  normalizeVoiceCommand,
  playVoiceModeSound,
} from "@/features/main/components/chatbot/voice/chatbot.voice-command";
import { useVoiceConversation } from "@/features/main/components/chatbot/voice/useVoiceConversation";
import { readVoiceWakeStandbyPreference } from "@/store/ui-store";

const VOICE_TTS_START_DELAY_MS = 700;
const VOICE_COMMAND_DEBOUNCE_MS = 1400;

type SubmitChatRequest = (request: ChatbotRequest) => Promise<void>;

type UseChatbotVoiceBridgeParams = {
  onWakeCommand?: () => Promise<void>;
  speechAnswerEnabled: boolean;
  speechAnswerPreviewRequestId: number;
  forceSpeakChatbotReply: (text: string | null | undefined) => Promise<void>;
  setChatbotPanelOpen: (open: boolean) => void;
  setVoiceModeEnabled: (enabled: boolean) => void;
  speakChatbotReply: (text: string | null | undefined) => Promise<void>;
  stopChatbotSpeech: () => void;
  submitChatRequestRef: MutableRefObject<SubmitChatRequest>;
  voiceTranscriptCountryAliases?: string[];
  voiceModeEnabled: boolean;
};

function delay(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

async function hasGrantedMicrophonePermission() {
  if (typeof navigator === "undefined" || !navigator.permissions?.query) {
    return false;
  }

  try {
    const permission = await navigator.permissions.query({
      name: "microphone" as PermissionName,
    });
    return permission.state === "granted";
  } catch {
    return false;
  }
}

export function useChatbotVoiceBridge({
  onWakeCommand,
  speechAnswerEnabled,
  speechAnswerPreviewRequestId,
  forceSpeakChatbotReply,
  setChatbotPanelOpen,
  setVoiceModeEnabled,
  speakChatbotReply,
  stopChatbotSpeech,
  submitChatRequestRef,
  voiceTranscriptCountryAliases,
  voiceModeEnabled,
}: UseChatbotVoiceBridgeParams) {
  const handledVoiceTranscriptVersionRef = useRef(0);
  const handledSpeechPreviewRequestIdRef = useRef(0);
  const isSpeechPlaybackActiveRef = useRef(false);
  const lastVoiceCommandRef = useRef<{
    action: "close" | "wake";
    at: number;
    transcript: string;
  } | null>(null);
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

  const acknowledgeWakeCommand = useEffectEvent(async () => {
    await pauseListeningForSpeech();
    await delay(220);

    if (!onWakeCommand) {
      completeVoiceTurn();
      return;
    }

    isSpeechPlaybackActiveRef.current = true;
    try {
      await onWakeCommand();
    } finally {
      isSpeechPlaybackActiveRef.current = false;
    }

    completeVoiceTurn();
  });

  const startVoiceMode = useCallback(async () => {
    stopChatbotSpeech();
    setChatbotPanelOpen(true);
    setVoiceModeEnabled(true);
  }, [setChatbotPanelOpen, setVoiceModeEnabled, stopChatbotSpeech]);

  const stopVoiceMode = useCallback(() => {
    stopChatbotSpeech();
    setVoiceModeEnabled(false);
    exitVoiceMode();
  }, [exitVoiceMode, setVoiceModeEnabled, stopChatbotSpeech]);

  const shouldRunVoiceCommand = useEffectEvent(
    (action: "close" | "wake", normalizedTranscript: string) => {
      const now = Date.now();
      const lastCommand = lastVoiceCommandRef.current;

      if (
        lastCommand &&
        lastCommand.action === action &&
        lastCommand.transcript === normalizedTranscript &&
        now - lastCommand.at < VOICE_COMMAND_DEBOUNCE_MS
      ) {
        console.info("[voice][wake-check] command debounced", {
          action,
          normalizedTranscript,
        });
        return false;
      }

      lastVoiceCommandRef.current = {
        action,
        at: now,
        transcript: normalizedTranscript,
      };
      return true;
    },
  );

  const handleVoiceTranscriptReady = useEffectEvent(
    (nextTranscript: string) => {
      const normalizedTranscript = normalizeVoiceCommand(nextTranscript);
      const isContextualAlias =
        isContextualVoiceCommandAlias(normalizedTranscript);
      const isCloseCommand = isContextualAlias
        ? !isStandbyMode
        : isVoiceCloseCommand(normalizedTranscript);
      const isWakeCommand = isContextualAlias
        ? isStandbyMode
        : isVoiceWakeCommand(normalizedTranscript);

      console.info("[voice][wake-check]", {
        rawTranscript: nextTranscript,
        normalizedTranscript,
        isStandbyMode,
        isWakeCommand,
        isCloseCommand,
      });

      if (isStandbyMode) {
        if (isWakeCommand) {
          if (!shouldRunVoiceCommand("wake", normalizedTranscript)) {
            enterStandbyMode();
            return;
          }

          setChatbotPanelOpen(true);
          setVoiceModeEnabled(true);
          resumeActiveMode();
          playVoiceModeSound("/sounds/voice-on.mp3", 0.75);
          void acknowledgeWakeCommand();
          console.info("[voice][wake-check] wake command toggled voice mode on");
          return;
        }

        if (isCloseCommand) {
          console.info("[voice][wake-check] standby close command ignored");
          enterStandbyMode();
          return;
        }

        console.info("[voice][wake-check] standby mode ignored transcript");
        enterStandbyMode();
        return;
      }

      if (isWakeCommand) {
        if (!shouldRunVoiceCommand("wake", normalizedTranscript)) {
          completeVoiceTurn();
          return;
        }

        setChatbotPanelOpen(true);
        completeVoiceTurn();
        console.info(
          "[voice][wake-check] wake command ignored while already active",
        );
        return;
      }

      if (isCloseCommand) {
        if (!shouldRunVoiceCommand("close", normalizedTranscript)) {
          return;
        }

        playVoiceModeSound("/sounds/voice-off.mp3", 1);
        enterStandbyMode();
        console.info(
          "[voice][wake-check] close command returned to standby mode",
        );
        return;
      }

      console.info("[voice][wake-check] forwarding transcript to chatbot");
      void submitChatRequestRef.current({
        message: normalizeVoiceChatTranscript(nextTranscript, {
          countryAliases: voiceTranscriptCountryAliases,
        }),
        source: "VOICE",
      });
    },
  );

  useEffect(() => {
    let isCancelled = false;

    const restoreWakeStandby = async () => {
      if (voiceModeEnabled || !readVoiceWakeStandbyPreference()) {
        return;
      }

      const hasPermission = await hasGrantedMicrophonePermission();
      if (!isCancelled && hasPermission) {
        console.info("[voice][wake-check] restoring saved wake standby");
        setVoiceModeEnabled(true);
      }
    };

    void restoreWakeStandby();

    return () => {
      isCancelled = true;
    };
  }, [setVoiceModeEnabled, voiceModeEnabled]);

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
        stopVoiceMode();
      }
    };

    void syncVoiceMode();

    return () => {
      isCancelled = true;
    };
  }, [
    enterVoiceMode,
    isVoiceMode,
    setVoiceModeEnabled,
    stopVoiceMode,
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
    exitVoiceMode: stopVoiceMode,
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
      onExit: stopVoiceMode,
      onStart: startVoiceMode,
      status,
      transcript,
    },
    voiceTtsStartDelayMs: VOICE_TTS_START_DELAY_MS,
  };
}
