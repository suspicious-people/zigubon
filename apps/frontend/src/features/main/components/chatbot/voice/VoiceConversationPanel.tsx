"use client";

import {
  Brain,
  LoaderCircle,
  Mic,
  MicOff,
  ShieldAlert,
  TriangleAlert,
  X,
} from "lucide-react";
import {
  chatControlButtonClassName,
  chatSurfaceClassName,
} from "@/features/main/components/chatbot/chatbot-panel-styles";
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
  icon: typeof Mic;
  className: string;
};

const STATUS_META: Record<VoiceAgentStatus, StatusMeta> = {
  IDLE: {
    label: "음성 모드 꺼짐",
    icon: MicOff,
    className: "border-white/14 bg-muted/42 text-card-foreground/75",
  },
  REQUESTING_PERMISSION: {
    label: "권한 요청 중",
    icon: LoaderCircle,
    className: "border-amber-300/32 bg-amber-300/12 text-amber-50",
  },
  STANDBY: {
    label: "호출 대기",
    icon: MicOff,
    className: "border-primary/30 bg-primary/12 text-primary",
  },
  WAITING: {
    label: "대기 중",
    icon: Mic,
    className: "border-primary/30 bg-primary/12 text-primary",
  },
  LISTENING: {
    label: "듣는 중",
    icon: Mic,
    className: "border-emerald-300/32 bg-emerald-400/13 text-emerald-50",
  },
  PROCESSING_TRANSCRIPT: {
    label: "처리 중",
    icon: Brain,
    className: "border-amber-300/32 bg-amber-300/12 text-amber-50",
  },
  TRANSCRIPT_READY: {
    label: "준비 완료",
    icon: LoaderCircle,
    className: "border-primary/30 bg-primary/12 text-primary",
  },
  FAILED: {
    label: "인식 실패",
    icon: TriangleAlert,
    className: "border-rose-300/32 bg-rose-400/12 text-rose-50",
  },
  PERMISSION_DENIED: {
    label: "권한 필요",
    icon: ShieldAlert,
    className: "border-orange-300/32 bg-orange-400/12 text-orange-50",
  },
  UNSUPPORTED: {
    label: "미지원",
    icon: MicOff,
    className: "border-white/14 bg-muted/42 text-card-foreground/75",
  },
  STOPPING: {
    label: "종료 중",
    icon: X,
    className: "border-white/14 bg-muted/42 text-card-foreground/75",
  },
};

function getCaption({
  errorMessage,
  interimTranscript,
  isVoiceMode,
  status,
  transcript,
}: Pick<
  VoiceConversationPanelProps,
  "errorMessage" | "interimTranscript" | "isVoiceMode" | "status" | "transcript"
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
    if (displayTranscript !== transcript) {
      return displayTranscript;
    }

    return "'하이 보니'라고 말하면 듣기 모드가 켜집니다.";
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

  if (isVoiceMode) {
    return "질문을 말씀해 주세요. '바이 보니'라고 말하면 호출 대기로 돌아갑니다.";
  }

  return "버튼을 누르면 음성 대화를 시작합니다.";
}

export function VoiceConversationPanel({
  errorMessage,
  interimTranscript,
  isVoiceMode,
  onExit,
  onStart,
  status,
  transcript,
}: VoiceConversationPanelProps) {
  const meta = STATUS_META[status];
  const Icon = meta.icon;
  const caption = getCaption({
    errorMessage,
    interimTranscript,
    isVoiceMode,
    status,
    transcript,
  });

  return (
    <div
      className={cn(
        chatSurfaceClassName,
        "pointer-events-auto fixed right-4 bottom-[7.5rem] z-50 flex max-w-[15.5rem] items-center gap-2 rounded-full px-2.5 py-2 sm:right-6 sm:bottom-[7.5rem] sm:max-w-[34rem] lg:right-[600px]",
      )}
    >
      <button
        type="button"
        onClick={isVoiceMode ? onExit : onStart}
        className={cn(
          "flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-colors",
          meta.className,
          status === "LISTENING" && "animate-pulse",
        )}
        aria-label={isVoiceMode ? "음성 대화 종료" : "음성 대화 시작"}
      >
        <Icon
          className={cn(
            "h-5 w-5",
            (status === "REQUESTING_PERMISSION" ||
              status === "TRANSCRIPT_READY") &&
              "animate-spin",
          )}
        />
      </button>

      <div className="min-w-0 pr-1 sm:pr-2">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "inline-flex shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold",
              meta.className,
            )}
          >
            {meta.label}
          </span>
          {isVoiceMode ? (
            <button
              type="button"
              onClick={onExit}
              className={cn(
                "hidden h-7 w-7 shrink-0 items-center justify-center sm:flex",
                chatControlButtonClassName,
              )}
              aria-label="음성 대화 종료"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
        <p className="mt-1 max-w-[9.5rem] truncate text-sm font-medium text-card-foreground/88 sm:max-w-[26rem]">
          {caption}
        </p>
      </div>
    </div>
  );
}
