"use client";

import { useEffect, useRef, useState } from "react";

export type VoiceAgentStatus =
  | "IDLE"
  | "REQUESTING_PERMISSION"
  | "STANDBY"
  | "WAITING"
  | "LISTENING"
  | "PROCESSING_TRANSCRIPT"
  | "TRANSCRIPT_READY"
  | "FAILED"
  | "PERMISSION_DENIED"
  | "UNSUPPORTED"
  | "STOPPING";

type BrowserSpeechRecognitionAlternative = {
  confidence?: number;
  transcript: string;
};

type BrowserSpeechRecognitionResult = {
  isFinal: boolean;
  0: BrowserSpeechRecognitionAlternative;
};

type BrowserSpeechRecognitionEvent = Event & {
  resultIndex: number;
  results: ArrayLike<BrowserSpeechRecognitionResult>;
};

type BrowserSpeechRecognitionErrorEvent = Event & {
  error: string;
  message?: string;
};

type BrowserSpeechRecognition = EventTarget & {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onend: ((event: Event) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onspeechstart: ((event: Event) => void) | null;
  onstart: ((event: Event) => void) | null;
  abort: () => void;
  start: () => void;
  stop: () => void;
};

type BrowserSpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

type BrowserWindowWithSpeechRecognition = Window & {
  SpeechRecognition?: BrowserSpeechRecognitionConstructor;
  webkitSpeechRecognition?: BrowserSpeechRecognitionConstructor;
};

const RESTART_DELAY_MS = 350;
const FAILURE_RECOVERY_DELAY_MS = 1400;

function getSpeechRecognitionConstructor() {
  if (typeof window === "undefined") {
    return null;
  }

  const browserWindow = window as BrowserWindowWithSpeechRecognition;

  return (
    browserWindow.SpeechRecognition ??
    browserWindow.webkitSpeechRecognition ??
    null
  );
}

function toFailureMessage(error: string) {
  if (error === "audio-capture") {
    return "마이크를 찾지 못했어요. 장치 연결 상태를 확인해 주세요.";
  }

  if (error === "network") {
    return "음성 인식 서비스 연결이 불안정해요. 잠시 후 다시 시도해 주세요.";
  }

  if (error === "no-speech") {
    return "음성이 감지되지 않았어요. 조금 더 또렷하게 다시 말씀해 주세요.";
  }

  return "음성을 인식하는 중 문제가 생겼어요. 다시 한 번 말씀해 주세요.";
}

export function useVoiceConversation() {
  const [isVoiceMode, setIsVoiceMode] = useState(false);
  const [isSupported, setIsSupported] = useState(false);
  const [status, setStatus] = useState<VoiceAgentStatus>("IDLE");
  const [isStandbyMode, setIsStandbyMode] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [transcriptVersion, setTranscriptVersion] = useState(0);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const isVoiceModeRef = useRef(false);
  const isRecognitionRunningRef = useRef(false);
  const isRecognitionStartingRef = useRef(false);
  const isStandbyModeRef = useRef(false);
  const statusRef = useRef<VoiceAgentStatus>("IDLE");
  const manualStopRef = useRef(false);
  const hasFinalResultRef = useRef(false);
  const hasInterimResultRef = useRef(false);
  const pauseListeningResolveRef = useRef<(() => void) | null>(null);
  const stageTimeoutsRef = useRef<number[]>([]);
  const restartTimeoutRef = useRef<number | null>(null);

  const updateStatus = (nextStatus: VoiceAgentStatus) => {
    statusRef.current = nextStatus;
    setStatus(nextStatus);
  };

  const clearStageTimeouts = () => {
    stageTimeoutsRef.current.forEach((timeoutId) =>
      window.clearTimeout(timeoutId),
    );
    stageTimeoutsRef.current = [];

    if (restartTimeoutRef.current !== null) {
      window.clearTimeout(restartTimeoutRef.current);
      restartTimeoutRef.current = null;
    }
  };

  const resolveListeningPause = () => {
    const resolve = pauseListeningResolveRef.current;
    pauseListeningResolveRef.current = null;
    resolve?.();
  };

  const stopRecognition = () => {
    if (!recognitionRef.current) {
      return;
    }

    manualStopRef.current = true;
    isRecognitionRunningRef.current = false;
    isRecognitionStartingRef.current = false;
    recognitionRef.current.abort();
  };

  const pauseListeningForSpeech = () => {
    clearStageTimeouts();

    if (
      !recognitionRef.current ||
      (!isRecognitionRunningRef.current && !isRecognitionStartingRef.current)
    ) {
      return Promise.resolve();
    }

    const pausePromise = new Promise<void>((resolve) => {
      pauseListeningResolveRef.current = resolve;
      window.setTimeout(resolveListeningPause, 900);
    });

    stopRecognition();

    return pausePromise;
  };

  const scheduleListeningRestart = (delayMs = RESTART_DELAY_MS) => {
    if (!isVoiceModeRef.current) {
      return;
    }

    if (restartTimeoutRef.current !== null) {
      window.clearTimeout(restartTimeoutRef.current);
    }

    restartTimeoutRef.current = window.setTimeout(() => {
      restartTimeoutRef.current = null;

      if (!isVoiceModeRef.current) {
        return;
      }

      if (isRecognitionRunningRef.current || isRecognitionStartingRef.current) {
        scheduleListeningRestart(RESTART_DELAY_MS);
        return;
      }

      startListening();
    }, delayMs);
  };

  const queuePostRecognitionStages = (nextTranscript: string) => {
    clearStageTimeouts();
    setTranscript(nextTranscript);
    setTranscriptVersion((current) => current + 1);
    setInterimTranscript("");
    setErrorMessage(null);
    if (isStandbyModeRef.current) {
      updateStatus("STANDBY");
      return;
    }
    updateStatus("PROCESSING_TRANSCRIPT");
  };

  const updateStandbyMode = (nextStandbyMode: boolean) => {
    isStandbyModeRef.current = nextStandbyMode;
    setIsStandbyMode(nextStandbyMode);
  };

  const handleRecognizedTranscript = (nextTranscript: string) => {
    if (!nextTranscript.trim()) {
      updateStatus("FAILED");
      setErrorMessage("음성을 인식하지 못했어요. 다시 한 번 말씀해 주세요.");
      scheduleListeningRestart(FAILURE_RECOVERY_DELAY_MS);
      return;
    }

    console.info("[voice][stt] browser_result_used", {
      transcript: nextTranscript,
    });
    queuePostRecognitionStages(nextTranscript);
  };

  const handleRecognitionError = (error: string) => {
    updateStatus("FAILED");
    setErrorMessage(toFailureMessage(error));
    scheduleListeningRestart(FAILURE_RECOVERY_DELAY_MS);
  };

  const completeVoiceTurn = (options?: {
    errorMessage?: string;
    restartDelayMs?: number;
  }) => {
    if (!isVoiceModeRef.current) {
      return;
    }

    clearStageTimeouts();
    setTranscript("");
    setInterimTranscript("");
    setErrorMessage(options?.errorMessage ?? null);
    updateStatus(isStandbyModeRef.current ? "STANDBY" : "WAITING");
    scheduleListeningRestart(options?.restartDelayMs ?? RESTART_DELAY_MS);
  };

  const enterStandbyMode = (options?: {
    errorMessage?: string;
    restartDelayMs?: number;
  }) => {
    if (!isVoiceModeRef.current) {
      return;
    }

    updateStandbyMode(true);
    clearStageTimeouts();
    setTranscript("");
    setInterimTranscript("");
    setErrorMessage(options?.errorMessage ?? null);
    updateStatus("STANDBY");
    scheduleListeningRestart(options?.restartDelayMs ?? RESTART_DELAY_MS);
  };

  const resumeActiveMode = (options?: {
    errorMessage?: string;
    restartDelayMs?: number;
  }) => {
    if (!isVoiceModeRef.current) {
      return;
    }

    updateStandbyMode(false);
    clearStageTimeouts();
    setTranscript("");
    setInterimTranscript("");
    setErrorMessage(options?.errorMessage ?? null);
    updateStatus("WAITING");
    scheduleListeningRestart(options?.restartDelayMs ?? RESTART_DELAY_MS);
  };

  const ensureRecognition = () => {
    if (recognitionRef.current) {
      return recognitionRef.current;
    }

    const SpeechRecognitionConstructor = getSpeechRecognitionConstructor();

    if (!SpeechRecognitionConstructor) {
      return null;
    }

    const recognition = new SpeechRecognitionConstructor();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;
    recognition.lang = "ko-KR";

    recognition.onstart = () => {
      isRecognitionRunningRef.current = true;
      isRecognitionStartingRef.current = false;
      hasFinalResultRef.current = false;
      hasInterimResultRef.current = false;
      updateStatus(isStandbyModeRef.current ? "STANDBY" : "WAITING");
      setErrorMessage(null);
    };

    recognition.onspeechstart = () => {
      updateStatus(isStandbyModeRef.current ? "STANDBY" : "LISTENING");
      setErrorMessage(null);
    };

    recognition.onresult = (event) => {
      if (manualStopRef.current) {
        setInterimTranscript("");
        return;
      }

      let finalTranscript = "";
      let nextInterimTranscript = "";

      for (
        let index = event.resultIndex;
        index < event.results.length;
        index += 1
      ) {
        const result = event.results[index];
        const segment = result?.[0]?.transcript?.trim();

        if (!segment) {
          continue;
        }

        if (result.isFinal) {
          finalTranscript = `${finalTranscript} ${segment}`.trim();
        } else {
          nextInterimTranscript = `${nextInterimTranscript} ${segment}`.trim();
        }
      }

      if (isStandbyModeRef.current) {
        setInterimTranscript("");

        if (!finalTranscript) {
          return;
        }

        hasFinalResultRef.current = true;
        handleRecognizedTranscript(finalTranscript);
        return;
      }

      setInterimTranscript(nextInterimTranscript);
      if (nextInterimTranscript) {
        hasInterimResultRef.current = true;
        updateStatus("LISTENING");
      }

      if (!finalTranscript) {
        return;
      }

      hasFinalResultRef.current = true;
      handleRecognizedTranscript(finalTranscript);
    };

    recognition.onerror = (event) => {
      if (manualStopRef.current && event.error === "aborted") {
        return;
      }

      isRecognitionRunningRef.current = false;
      isRecognitionStartingRef.current = false;
      clearStageTimeouts();
      setInterimTranscript("");

      if (isStandbyModeRef.current && event.error === "no-speech") {
        updateStatus("STANDBY");
        setErrorMessage(null);
        scheduleListeningRestart(FAILURE_RECOVERY_DELAY_MS);
        return;
      }

      if (
        event.error === "not-allowed" ||
        event.error === "service-not-allowed"
      ) {
        updateStatus("PERMISSION_DENIED");
        setErrorMessage(
          "브라우저에서 마이크 권한이 차단되어 있어요. 주소창의 권한 설정에서 마이크를 허용해 주세요.",
        );
        return;
      }

      handleRecognitionError(event.error);
    };

    recognition.onend = () => {
      isRecognitionRunningRef.current = false;
      isRecognitionStartingRef.current = false;

      if (manualStopRef.current) {
        manualStopRef.current = false;
        updateStatus("IDLE");
        resolveListeningPause();
        return;
      }

      if (!isVoiceModeRef.current) {
        updateStatus("IDLE");
        return;
      }

      if (hasFinalResultRef.current) {
        return;
      }

      if (
        statusRef.current === "FAILED" ||
        statusRef.current === "PERMISSION_DENIED" ||
        statusRef.current === "UNSUPPORTED"
      ) {
        return;
      }

      if (isStandbyModeRef.current) {
        updateStatus("STANDBY");
        setErrorMessage(null);
        scheduleListeningRestart(FAILURE_RECOVERY_DELAY_MS);
        return;
      }

      updateStatus("FAILED");
      setErrorMessage(
        hasInterimResultRef.current
          ? "말씀하신 내용을 끝까지 인식하지 못했어요. 다시 한 번 말씀해 주세요."
          : "음성이 감지되지 않았어요. 조금 더 또렷하게 다시 말씀해 주세요.",
      );
      scheduleListeningRestart(FAILURE_RECOVERY_DELAY_MS);
    };

    recognitionRef.current = recognition;

    return recognition;
  };

  const startListening = () => {
    if (isRecognitionRunningRef.current || isRecognitionStartingRef.current) {
      return;
    }

    const recognition = ensureRecognition();

    if (!recognition) {
      updateStatus("UNSUPPORTED");
      setErrorMessage("현재 브라우저에서는 음성 인식을 지원하지 않아요.");
      return;
    }

    clearStageTimeouts();
    hasFinalResultRef.current = false;
    hasInterimResultRef.current = false;
    manualStopRef.current = false;
    setErrorMessage(null);
    setInterimTranscript("");
    updateStatus(isStandbyModeRef.current ? "STANDBY" : "WAITING");
    isRecognitionStartingRef.current = true;

    try {
      recognition.start();
    } catch {
      isRecognitionRunningRef.current = false;
      isRecognitionStartingRef.current = false;
      updateStatus("FAILED");
      setErrorMessage(
        "음성 인식을 다시 시작하지 못했어요. 잠시 후 다시 시도해 주세요.",
      );
      scheduleListeningRestart(FAILURE_RECOVERY_DELAY_MS);
    }
  };

  const enterVoiceMode = async (options?: { startInStandby?: boolean }) => {
    const SpeechRecognitionConstructor = getSpeechRecognitionConstructor();

    if (!SpeechRecognitionConstructor) {
      setIsSupported(false);
      setIsVoiceMode(false);
      isVoiceModeRef.current = false;
      updateStatus("UNSUPPORTED");
      setErrorMessage(
        "현재 브라우저에서는 음성 인식을 지원하지 않아요. 텍스트 입력으로 계속 사용할 수 있어요.",
      );
      return false;
    }

    setIsVoiceMode(true);
    isVoiceModeRef.current = true;
    setTranscript("");
    setTranscriptVersion(0);
    setInterimTranscript("");
    setErrorMessage(null);
    updateStandbyMode(Boolean(options?.startInStandby));
    updateStatus("REQUESTING_PERMISSION");

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("media-devices-unavailable");
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
    } catch {
      setIsVoiceMode(false);
      isVoiceModeRef.current = false;
      updateStatus("PERMISSION_DENIED");
      setErrorMessage(
        "브라우저에서 마이크 권한이 차단되어 있어요. 주소창의 권한 설정에서 마이크를 허용해 주세요.",
      );
      return false;
    }

    startListening();
    return true;
  };

  const exitVoiceMode = () => {
    setIsVoiceMode(false);
    isVoiceModeRef.current = false;
    clearStageTimeouts();
    updateStandbyMode(false);
    setTranscript("");
    setInterimTranscript("");
    setErrorMessage(null);
    updateStatus("STOPPING");
    stopRecognition();

    if (!recognitionRef.current) {
      updateStatus("IDLE");
    }
  };

  useEffect(() => {
    setIsSupported(Boolean(getSpeechRecognitionConstructor()));

    return () => {
      clearStageTimeouts();
      stopRecognition();
      resolveListeningPause();
    };
  }, []);

  return {
    completeVoiceTurn,
    enterVoiceMode,
    enterStandbyMode,
    errorMessage,
    exitVoiceMode,
    interimTranscript,
    isSupported,
    isStandbyMode,
    isVoiceMode,
    pauseListeningForSpeech,
    resumeActiveMode,
    startListening,
    status,
    transcript,
    transcriptVersion,
  };
}
