"use client";

import { useEffect, useRef, useState } from "react";

export type VoiceAgentStatus =
  | "idle"
  | "listening"
  | "understanding"
  | "executing"
  | "failed"
  | "permission-denied"
  | "unsupported";

type BrowserSpeechRecognitionAlternative = {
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

const UNDERSTANDING_DELAY_MS = 700;
const EXECUTING_DELAY_MS = 1700;
const RESTART_DELAY_MS = 350;
const FAILURE_RECOVERY_DELAY_MS = 1400;

function getSpeechRecognitionConstructor() {
  if (typeof window === "undefined") {
    return null;
  }

  const browserWindow = window as BrowserWindowWithSpeechRecognition;

  return (
    browserWindow.SpeechRecognition ?? browserWindow.webkitSpeechRecognition ?? null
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
  const [status, setStatus] = useState<VoiceAgentStatus>("idle");
  const [transcript, setTranscript] = useState("");
  const [transcriptVersion, setTranscriptVersion] = useState(0);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const isVoiceModeRef = useRef(false);
  const isRecognitionRunningRef = useRef(false);
  const statusRef = useRef<VoiceAgentStatus>("idle");
  const manualStopRef = useRef(false);
  const hasFinalResultRef = useRef(false);
  const stageTimeoutsRef = useRef<number[]>([]);
  const restartTimeoutRef = useRef<number | null>(null);

  const updateStatus = (nextStatus: VoiceAgentStatus) => {
    statusRef.current = nextStatus;
    setStatus(nextStatus);
  };

  const clearStageTimeouts = () => {
    stageTimeoutsRef.current.forEach((timeoutId) => window.clearTimeout(timeoutId));
    stageTimeoutsRef.current = [];

    if (restartTimeoutRef.current !== null) {
      window.clearTimeout(restartTimeoutRef.current);
      restartTimeoutRef.current = null;
    }
  };

  const stopRecognition = () => {
    if (!recognitionRef.current) {
      return;
    }

    manualStopRef.current = true;
    isRecognitionRunningRef.current = false;
    recognitionRef.current.abort();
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

      startListening();
    }, delayMs);
  };

  const queuePostRecognitionStages = (nextTranscript: string) => {
    clearStageTimeouts();
    setTranscript(nextTranscript);
    setTranscriptVersion((current) => current + 1);
    setInterimTranscript("");
    setErrorMessage(null);
    updateStatus("understanding");

    stageTimeoutsRef.current = [
      window.setTimeout(() => {
        if (!isVoiceModeRef.current) {
          return;
        }

        updateStatus("executing");
      }, UNDERSTANDING_DELAY_MS),
      window.setTimeout(() => {
        if (!isVoiceModeRef.current) {
          return;
        }

        updateStatus("idle");
        scheduleListeningRestart();
      }, EXECUTING_DELAY_MS),
    ];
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
    recognition.maxAlternatives = 1;
    recognition.lang = "ko-KR";

    recognition.onstart = () => {
      isRecognitionRunningRef.current = true;
      updateStatus("idle");
      setErrorMessage(null);
    };

    recognition.onspeechstart = () => {
      updateStatus("listening");
      setErrorMessage(null);
    };

    recognition.onresult = (event) => {
      let finalTranscript = "";
      let nextInterimTranscript = "";

      for (let index = event.resultIndex; index < event.results.length; index += 1) {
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

      setInterimTranscript(nextInterimTranscript);
      if (nextInterimTranscript) {
        updateStatus("listening");
      }

      if (!finalTranscript) {
        return;
      }

      hasFinalResultRef.current = true;
      queuePostRecognitionStages("안녕하세요");
    };

    recognition.onerror = (event) => {
      if (manualStopRef.current && event.error === "aborted") {
        return;
      }

      isRecognitionRunningRef.current = false;
      clearStageTimeouts();
      setInterimTranscript("");

      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        updateStatus("permission-denied");
        setErrorMessage(
          "브라우저에서 마이크 권한이 차단되어 있어요. 주소창의 권한 설정에서 마이크를 허용해 주세요.",
        );
        return;
      }

      updateStatus("failed");
      setErrorMessage(toFailureMessage(event.error));
      scheduleListeningRestart(FAILURE_RECOVERY_DELAY_MS);
    };

    recognition.onend = () => {
      isRecognitionRunningRef.current = false;

      if (manualStopRef.current) {
        manualStopRef.current = false;
        return;
      }

      if (!isVoiceModeRef.current) {
        return;
      }

      if (hasFinalResultRef.current) {
        return;
      }

      if (
        statusRef.current === "failed" ||
        statusRef.current === "permission-denied" ||
        statusRef.current === "unsupported"
      ) {
        return;
      }

      updateStatus("idle");
      scheduleListeningRestart();
    };

    recognitionRef.current = recognition;

    return recognition;
  };

  const startListening = () => {
    if (isRecognitionRunningRef.current) {
      return;
    }

    const recognition = ensureRecognition();

    if (!recognition) {
      updateStatus("unsupported");
      setErrorMessage("현재 브라우저에서는 음성 인식을 지원하지 않아요.");
      return;
    }

    clearStageTimeouts();
    hasFinalResultRef.current = false;
    manualStopRef.current = false;
    setErrorMessage(null);
    setInterimTranscript("");

    try {
      recognition.start();
    } catch {
      isRecognitionRunningRef.current = false;
      updateStatus("failed");
      setErrorMessage("음성 인식을 다시 시작하지 못했어요. 잠시 후 다시 시도해 주세요.");
      scheduleListeningRestart(FAILURE_RECOVERY_DELAY_MS);
    }
  };

  const enterVoiceMode = () => {
    setIsVoiceMode(true);
    isVoiceModeRef.current = true;
    setTranscript("");
    setTranscriptVersion(0);
    setInterimTranscript("");
    setErrorMessage(null);
    updateStatus("idle");
    startListening();
  };

  const exitVoiceMode = () => {
    setIsVoiceMode(false);
    isVoiceModeRef.current = false;
    clearStageTimeouts();
    setInterimTranscript("");
    setErrorMessage(null);
    updateStatus("idle");
    stopRecognition();
  };

  useEffect(() => {
    setIsSupported(Boolean(getSpeechRecognitionConstructor()));

    return () => {
      clearStageTimeouts();
      stopRecognition();
    };
  }, []);

  return {
    enterVoiceMode,
    errorMessage,
    exitVoiceMode,
    interimTranscript,
    isSupported,
    isVoiceMode,
    startListening,
    status,
    transcript,
    transcriptVersion,
  };
}
