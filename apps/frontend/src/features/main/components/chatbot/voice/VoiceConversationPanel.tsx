"use client";

import {
  Brain,
  LoaderCircle,
  Mic,
  ShieldAlert,
  TriangleAlert,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toVoiceCommandDisplayTranscript } from "@/features/main/components/chatbot/voice/chatbot.voice-command";
import type { VoiceAgentStatus } from "@/features/main/components/chatbot/voice/useVoiceConversation";

type VoiceConversationPanelProps = {
  countryAliases?: string[];
  errorMessage: string | null;
  hasCountryContext?: boolean;
  interimTranscript: string;
  isProcessing?: boolean;
  isSpeaking?: boolean;
  isVoiceMode: boolean;
  onExit: () => void;
  onStart: () => void;
  status: VoiceAgentStatus;
  transcript: string;
};

type StatusMeta = {
  label: string;
  icon: typeof Mic | typeof Brain | typeof LoaderCircle | typeof ShieldAlert;
  className: string;
};

const STATUS_META: Record<VoiceAgentStatus, StatusMeta> = {
  IDLE: {
    label: "인식 중",
    icon: Mic,
    className: "border-white/14 bg-white/10 text-white/80",
  },
  REQUESTING_PERMISSION: {
    label: "권한 요청 중",
    icon: LoaderCircle,
    className: "border-amber-200/35 bg-amber-300/14 text-amber-50",
  },
  STANDBY: {
    label: "인식 중",
    icon: Mic,
    className: "border-cyan-200/35 bg-cyan-300/14 text-cyan-50",
  },
  WAITING: {
    label: "인식 중",
    icon: Mic,
    className: "border-cyan-200/35 bg-cyan-300/14 text-cyan-50",
  },
  LISTENING: {
    label: "인식 중",
    icon: Mic,
    className: "border-emerald-200/35 bg-emerald-300/14 text-emerald-50",
  },
  PROCESSING_TRANSCRIPT: {
    label: "인식 중",
    icon: Brain,
    className: "border-cyan-200/35 bg-cyan-300/14 text-cyan-50",
  },
  TRANSCRIPT_READY: {
    label: "인식 중",
    icon: LoaderCircle,
    className: "border-cyan-200/35 bg-cyan-300/14 text-cyan-50",
  },
  FAILED: {
    label: "인식 중",
    icon: TriangleAlert,
    className: "border-rose-200/35 bg-rose-300/14 text-rose-50",
  },
  PERMISSION_DENIED: {
    label: "권한 필요",
    icon: ShieldAlert,
    className: "border-orange-200/35 bg-orange-300/14 text-orange-50",
  },
  UNSUPPORTED: {
    label: "미지원",
    icon: TriangleAlert,
    className: "border-white/14 bg-white/10 text-white/80",
  },
  STOPPING: {
    label: "인식 종료",
    icon: Mic,
    className: "border-white/14 bg-white/10 text-white/80",
  },
};

function getDisplayTranscript({
  errorMessage,
  countryAliases,
  hasCountryContext,
  interimTranscript,
  status,
  transcript,
}: Pick<
  VoiceConversationPanelProps,
  | "countryAliases"
  | "errorMessage"
  | "hasCountryContext"
  | "interimTranscript"
  | "status"
  | "transcript"
>) {
  const isStandbyStatus = status === "STANDBY";
  const displayInterimTranscript = interimTranscript
    ? toVoiceCommandDisplayTranscript(interimTranscript, {
        countryAliases,
        hasCountryContext,
        isStandbyMode: isStandbyStatus,
      })
    : "";
  const displayTranscript = transcript
    ? toVoiceCommandDisplayTranscript(transcript, {
        countryAliases,
        hasCountryContext,
        isStandbyMode: isStandbyStatus,
      })
    : "";

  if (status === "STANDBY") {
    return displayTranscript;
  }

  if (errorMessage) {
    return errorMessage;
  }

  if (
    displayTranscript &&
    (status === "PROCESSING_TRANSCRIPT" || status === "TRANSCRIPT_READY")
  ) {
    return displayTranscript;
  }

  if (displayInterimTranscript) {
    return displayInterimTranscript;
  }

  if (displayTranscript) {
    return displayTranscript;
  }

  return "";
}

function shouldShowVoiceBar({
  interimTranscript,
  isProcessing,
  isSpeaking,
  status,
  transcript,
}: Pick<
  VoiceConversationPanelProps,
  "interimTranscript" | "isProcessing" | "isSpeaking" | "status" | "transcript"
>) {
  if (isSpeaking) {
    return true;
  }

  if (isProcessing) {
    return true;
  }

  if (interimTranscript.trim() || transcript.trim()) {
    return true;
  }

  return (
    status === "LISTENING" ||
    status === "PROCESSING_TRANSCRIPT" ||
    status === "TRANSCRIPT_READY"
  );
}

export function VoiceConversationPanel({
  countryAliases,
  errorMessage,
  hasCountryContext,
  interimTranscript,
  isProcessing = false,
  isSpeaking = false,
  status,
  transcript,
}: VoiceConversationPanelProps) {
  if (
    !shouldShowVoiceBar({
      interimTranscript,
      isProcessing,
      isSpeaking,
      status,
      transcript,
    })
  ) {
    return null;
  }

  const meta: StatusMeta = isSpeaking
    ? {
        label: "대답 중",
        icon: Brain,
        className: "border-violet-200/35 bg-violet-300/14 text-violet-50",
      }
    : isProcessing
      ? {
          label: "검색 중",
          icon: LoaderCircle,
          className: "border-cyan-200/35 bg-cyan-300/14 text-cyan-50",
        }
      : STATUS_META[status];
  const Icon = meta.icon;
  const displayTranscript = getDisplayTranscript({
    countryAliases,
    errorMessage,
    hasCountryContext,
    interimTranscript,
    status,
    transcript,
  });
  const message =
    displayTranscript ||
    (isSpeaking
      ? "보니가 대답하는 중..."
      : isProcessing
        ? "요청을 처리하는 중..."
        : status === "LISTENING"
          ? "음성을 인식하는 중..."
          : "");

  return (
    <div
      className={cn(
        "pointer-events-none fixed right-1/2 bottom-6 z-50 flex translate-x-1/2 items-center rounded-full border border-white/14 text-white shadow-[0_18px_50px_rgba(2,6,23,0.42),inset_0_1px_0_rgba(255,255,255,0.10)] backdrop-blur-xl sm:bottom-8",
        "w-[min(calc(100vw-2rem),42rem)] gap-3 bg-slate-950/58 px-3.5 py-2.5 sm:px-4",
      )}
      role="status"
      aria-live="polite"
    >
      <span
        className={cn(
          "flex shrink-0 items-center justify-center rounded-full border shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]",
          "h-10 w-10",
          meta.className,
          (status === "LISTENING" || isSpeaking) && "animate-pulse",
        )}
        aria-hidden="true"
      >
        <Icon
          className={cn(
            "h-5 w-5",
            (status === "REQUESTING_PERMISSION" ||
              status === "TRANSCRIPT_READY" ||
              isProcessing) &&
              "animate-spin",
          )}
        />
      </span>

      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-semibold text-cyan-100/78">
          {meta.label}
        </div>
        <p className="mt-0.5 truncate text-sm font-semibold text-white/92 sm:text-base">
          {message}
        </p>
      </div>
    </div>
  );
}
