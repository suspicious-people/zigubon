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
import { cn } from "@/lib/utils";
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
    className: "border-white/15 bg-white/8 text-white/75",
  },
  REQUESTING_PERMISSION: {
    label: "권한 요청 중",
    icon: LoaderCircle,
    className: "border-amber-300/35 bg-amber-300/15 text-amber-50",
  },
  STANDBY: {
    label: "호출 대기",
    icon: MicOff,
    className: "border-violet-300/30 bg-violet-300/12 text-violet-50",
  },
  WAITING: {
    label: "대기 중",
    icon: Mic,
    className: "border-sky-300/25 bg-sky-400/12 text-sky-50",
  },
  LISTENING: {
    label: "듣는 중",
    icon: Mic,
    className: "border-emerald-300/35 bg-emerald-400/15 text-emerald-50",
  },
  PROCESSING_TRANSCRIPT: {
    label: "처리 중",
    icon: Brain,
    className: "border-amber-300/35 bg-amber-300/15 text-amber-50",
  },
  TRANSCRIPT_READY: {
    label: "준비 완료",
    icon: LoaderCircle,
    className: "border-fuchsia-300/30 bg-fuchsia-300/14 text-fuchsia-50",
  },
  FAILED: {
    label: "인식 실패",
    icon: TriangleAlert,
    className: "border-rose-300/35 bg-rose-400/14 text-rose-50",
  },
  PERMISSION_DENIED: {
    label: "권한 필요",
    icon: ShieldAlert,
    className: "border-orange-300/35 bg-orange-400/14 text-orange-50",
  },
  UNSUPPORTED: {
    label: "미지원",
    icon: MicOff,
    className: "border-white/15 bg-white/8 text-white/75",
  },
  STOPPING: {
    label: "종료 중",
    icon: X,
    className: "border-white/15 bg-white/8 text-white/75",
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
  | "errorMessage"
  | "interimTranscript"
  | "isVoiceMode"
  | "status"
  | "transcript"
>) {
  if (status === "STANDBY") {
    return "'하이 보니'로 시작하고 '바이 보니'로 끌 수 있습니다.";
  }

  if (errorMessage) {
    return errorMessage;
  }

  if (interimTranscript) {
    return interimTranscript;
  }

  if (transcript) {
    return transcript;
  }

  if (isVoiceMode) {
    return "질문을 말씀해 주세요.";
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
    <div className="pointer-events-auto fixed right-4 bottom-[7.5rem] z-50 flex max-w-[15.5rem] items-center gap-2 rounded-full border border-white/14 bg-slate-950/80 px-2.5 py-2 text-white shadow-[0_16px_42px_rgba(2,6,23,0.42)] backdrop-blur-xl sm:right-6 sm:bottom-[7.5rem] sm:max-w-[34rem] lg:right-[600px]">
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
              className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/70 transition-colors hover:bg-white/10 hover:text-white sm:flex"
              aria-label="음성 대화 종료"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
        <p className="mt-1 max-w-[9.5rem] truncate text-sm font-medium text-white/88 sm:max-w-[26rem]">
          {caption}
        </p>
      </div>
    </div>
  );
}
