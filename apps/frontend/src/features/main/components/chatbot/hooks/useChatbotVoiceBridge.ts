import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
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
import { readVoiceWakeStandbyPreference, useUiStore } from "@/store/ui-store";

const VOICE_TTS_START_DELAY_MS = 700;
const VOICE_COMMAND_DEBOUNCE_MS = 1400;

type SubmitChatRequest = (request: ChatbotRequest) => Promise<void>;

type UseChatbotVoiceBridgeParams = {
  onWakeCommand?: () => Promise<void>;
  speechAnswerEnabled: boolean;
  forceSpeakChatbotReply: (text: string | null | undefined) => Promise<void>;
  setChatbotPanelOpen: (open: boolean) => void;
  setVoiceModeEnabled: (enabled: boolean) => void;
  speakChatbotReply: (text: string | null | undefined) => Promise<void>;
  stopChatbotSpeech: () => void;
  submitChatRequestRef: MutableRefObject<SubmitChatRequest>;
  hasCountryContext?: boolean;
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

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

export function useChatbotVoiceBridge({
  onWakeCommand,
  speechAnswerEnabled,
  forceSpeakChatbotReply,
  setChatbotPanelOpen,
  setVoiceModeEnabled,
  speakChatbotReply,
  stopChatbotSpeech,
  submitChatRequestRef,
  hasCountryContext = false,
  voiceTranscriptCountryAliases,
  voiceModeEnabled,
}: UseChatbotVoiceBridgeParams) {
  const handledVoiceTranscriptVersionRef = useRef(0);
  const [directVoiceModeEnabled, setDirectVoiceModeEnabled] = useState(false);
  const setVoiceWakeStandbyActive = useUiStore(
    (state) => state.setVoiceWakeStandbyActive,
  );
  const hasAttemptedWakeStandbyRestoreRef = useRef(false);
  const isSpeechPlaybackActiveRef = useRef(false);
  const speechPlaybackSessionRef = useRef(0);
  const isDirectVoiceToggleInFlightRef = useRef(false);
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
      const sessionId = speechPlaybackSessionRef.current + 1;
      speechPlaybackSessionRef.current = sessionId;
      isSpeechPlaybackActiveRef.current = true;
      const speak = options?.force ? forceSpeakChatbotReply : speakChatbotReply;
      return speak(text).finally(() => {
        if (speechPlaybackSessionRef.current === sessionId) {
          isSpeechPlaybackActiveRef.current = false;
        }
      });
    },
    [forceSpeakChatbotReply, speakChatbotReply],
  );

  const interruptSpeechPlayback = useEffectEvent(() => {
    speechPlaybackSessionRef.current += 1;
    isSpeechPlaybackActiveRef.current = false;
    stopChatbotSpeech();
  });

  const acknowledgeWakeCommand = useEffectEvent(async () => {
    if (speechAnswerEnabled) {
      await pauseListeningForSpeech();
      await delay(220);
    }

    if (!onWakeCommand) {
      completeVoiceTurn({ restartDelayMs: 0 });
      return;
    }

    isSpeechPlaybackActiveRef.current = speechAnswerEnabled;
    try {
      await onWakeCommand();
    } finally {
      isSpeechPlaybackActiveRef.current = false;
    }

    completeVoiceTurn({ restartDelayMs: speechAnswerEnabled ? 120 : 0 });
  });

  const startVoiceMode = useCallback(async () => {
    stopChatbotSpeech();
    setChatbotPanelOpen(true);
    setVoiceModeEnabled(true);
  }, [setChatbotPanelOpen, setVoiceModeEnabled, stopChatbotSpeech]);

  const stopVoiceMode = useCallback(() => {
    stopChatbotSpeech();
    setDirectVoiceModeEnabled(false);
    setVoiceModeEnabled(false);
    exitVoiceMode();
  }, [exitVoiceMode, setVoiceModeEnabled, stopChatbotSpeech]);

  const toggleDirectVoiceMode = useEffectEvent(async () => {
    if (isDirectVoiceToggleInFlightRef.current) {
      return;
    }

    isDirectVoiceToggleInFlightRef.current = true;

    try {
      interruptSpeechPlayback();

      if (directVoiceModeEnabled || (isVoiceMode && !isStandbyMode)) {
        setDirectVoiceModeEnabled(false);

        if (voiceModeEnabled) {
          await pauseListeningForSpeech();
          enterStandbyMode({ restartDelayMs: 0 });
          return;
        }

        exitVoiceMode();
        return;
      }

      setChatbotPanelOpen(true);
      setDirectVoiceModeEnabled(true);

      if (isVoiceMode) {
        await pauseListeningForSpeech();
        resumeActiveMode({ restartDelayMs: 0 });
      }
    } finally {
      isDirectVoiceToggleInFlightRef.current = false;
    }
  });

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
        : isStandbyMode && isVoiceWakeCommand(normalizedTranscript);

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
          console.info(
            "[voice][wake-check] wake command toggled voice mode on",
          );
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
          hasCountryContext,
        }),
        source: "VOICE",
      });
    },
  );

  useEffect(() => {
    let isCancelled = false;

    const restoreWakeStandby = async () => {
      if (hasAttemptedWakeStandbyRestoreRef.current) {
        return;
      }

      hasAttemptedWakeStandbyRestoreRef.current = true;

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
      if (voiceModeEnabled || directVoiceModeEnabled) {
        if (isVoiceMode) {
          if (directVoiceModeEnabled && isStandbyMode) {
            resumeActiveMode({ restartDelayMs: 0 });
          }
          return;
        }

        stopChatbotSpeech();
        const started = await enterVoiceMode({
          startInStandby: voiceModeEnabled && !directVoiceModeEnabled,
        });
        if (!started && !isCancelled) {
          setVoiceModeEnabled(false);
          setDirectVoiceModeEnabled(false);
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
    enterStandbyMode,
    directVoiceModeEnabled,
    isStandbyMode,
    isVoiceMode,
    resumeActiveMode,
    setVoiceModeEnabled,
    stopVoiceMode,
    stopChatbotSpeech,
    voiceModeEnabled,
  ]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.code !== "Backquote" ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        isTypingTarget(event.target)
      ) {
        return;
      }

      event.preventDefault();
      void toggleDirectVoiceMode();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [toggleDirectVoiceMode]);

  useEffect(() => {
    setVoiceWakeStandbyActive(isVoiceMode && isStandbyMode);
  }, [isStandbyMode, isVoiceMode, setVoiceWakeStandbyActive]);

  useEffect(() => {
    if (!isVoiceMode || transcriptVersion === 0) {
      handledVoiceTranscriptVersionRef.current = 0;
    }
  }, [isVoiceMode, transcriptVersion]);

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
      countryAliases: voiceTranscriptCountryAliases,
      errorMessage,
      hasCountryContext,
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
