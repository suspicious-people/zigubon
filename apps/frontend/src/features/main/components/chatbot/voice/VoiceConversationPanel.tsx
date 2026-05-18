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
  errorMessage: string | null;
  interimTranscript: string;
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
    label: "인식 대기",
    icon: Mic,
    className: "border-white/14 bg-white/10 text-white/80",
  },
  REQUESTING_PERMISSION: {
    label: "권한 요청 중",
    icon: LoaderCircle,
    className: "border-amber-200/35 bg-amber-300/14 text-amber-50",
  },
  STANDBY: {
    label: "인식한 메시지",
    icon: Mic,
    className: "border-cyan-200/35 bg-cyan-300/14 text-cyan-50",
  },
  WAITING: {
    label: "인식 대기",
    icon: Mic,
    className: "border-cyan-200/35 bg-cyan-300/14 text-cyan-50",
  },
  LISTENING: {
    label: "인식한 메시지",
    icon: Mic,
    className: "border-emerald-200/35 bg-emerald-300/14 text-emerald-50",
  },
  PROCESSING_TRANSCRIPT: {
    label: "인식한 메시지",
    icon: Brain,
    className: "border-cyan-200/35 bg-cyan-300/14 text-cyan-50",
  },
  TRANSCRIPT_READY: {
    label: "인식한 메시지",
    icon: LoaderCircle,
    className: "border-cyan-200/35 bg-cyan-300/14 text-cyan-50",
  },
  FAILED: {
    label: "인식한 메시지",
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
  interimTranscript,
  status,
  transcript,
}: Pick<
  VoiceConversationPanelProps,
  "errorMessage" | "interimTranscript" | "status" | "transcript"
>) {
  const isStandbyStatus = status === "STANDBY";
  const displayInterimTranscript = interimTranscript
    ? toVoiceCommandDisplayTranscript(interimTranscript, {
        isStandbyMode: isStandbyStatus,
      })
    : "";
  const displayTranscript = transcript
    ? toVoiceCommandDisplayTranscript(transcript, {
        isStandbyMode: isStandbyStatus,
      })
    : "";

  if (status === "STANDBY") {
    return displayTranscript;
  }

  if (errorMessage) {
    return errorMessage;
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
  errorMessage,
  interimTranscript,
  status,
  transcript,
}: Pick<
  VoiceConversationPanelProps,
  "errorMessage" | "interimTranscript" | "status" | "transcript"
>) {
  if (interimTranscript.trim() || transcript.trim()) {
    return true;
  }

  if (status === "STANDBY" && !errorMessage) {
    return true;
  }

  return (
    status === "LISTENING" ||
    status === "PROCESSING_TRANSCRIPT" ||
    status === "TRANSCRIPT_READY"
  );
}

export function VoiceConversationPanel({
  errorMessage,
  interimTranscript,
  status,
  transcript,
}: VoiceConversationPanelProps) {
  if (
    !shouldShowVoiceBar({
      errorMessage,
      interimTranscript,
      status,
      transcript,
    })
  ) {
    return null;
  }

  const meta = STATUS_META[status];
  const Icon = meta.icon;
  const displayTranscript = getDisplayTranscript({
    errorMessage,
    interimTranscript,
    status,
    transcript,
  });
  const isStandbyHint =
    status === "STANDBY" &&
    !errorMessage &&
    !interimTranscript.trim() &&
    !transcript.trim();
  const message = isStandbyHint
    ? "언제든지 '하이 보니!'로 보니를 불러보세요."
    : displayTranscript ||
      (status === "LISTENING" ? "말씀을 인식하는 중..." : "");
  const label = isStandbyHint ? "보니 불러서 켜짐" : meta.label;

  return (
    <div
      className={cn(
        "pointer-events-none fixed right-1/2 bottom-6 z-50 flex translate-x-1/2 items-center rounded-full border border-white/14 text-white shadow-[0_18px_50px_rgba(2,6,23,0.42),inset_0_1px_0_rgba(255,255,255,0.10)] backdrop-blur-xl sm:bottom-8",
        isStandbyHint
          ? "w-[min(calc(100vw-2rem),30rem)] gap-2.5 bg-slate-950/44 px-3 py-2"
          : "w-[min(calc(100vw-2rem),42rem)] gap-3 bg-slate-950/58 px-3.5 py-2.5 sm:px-4",
      )}
      role="status"
      aria-live="polite"
    >
      <span
        className={cn(
          "flex shrink-0 items-center justify-center rounded-full border shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]",
          isStandbyHint ? "h-8 w-8" : "h-10 w-10",
          meta.className,
          status === "LISTENING" && "animate-pulse",
        )}
        aria-hidden="true"
      >
        <Icon
          className={cn(
            isStandbyHint ? "h-4 w-4" : "h-5 w-5",
            (status === "REQUESTING_PERMISSION" ||
              status === "TRANSCRIPT_READY") &&
              "animate-spin",
          )}
        />
      </span>

      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-semibold text-cyan-100/78">
          {label}
        </div>
        <p
          className={cn(
            "truncate font-semibold text-white/92",
            isStandbyHint
              ? "mt-0 text-xs sm:text-sm"
              : "mt-0.5 text-sm sm:text-base",
          )}
        >
          {message}
        </p>
      </div>
    </div>
  );
}
