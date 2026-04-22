"use client";

import { useEffect, useMemo, useState } from "react";

import { getAiPing, getPing } from "@/features/ping/service";
import { AiPingData, PingData } from "@/features/ping/types";

type PingUiState = "loading" | "ok" | "error";

export default function LandingPingStatus() {
  const [backendState, setBackendState] = useState<PingUiState>("loading");
  const [backendPingData, setBackendPingData] = useState<PingData | null>(null);
  const [backendErrorMessage, setBackendErrorMessage] =
    useState<string>("요청 실패");

  const [aiState, setAiState] = useState<PingUiState>("loading");
  const [aiPingData, setAiPingData] = useState<AiPingData | null>(null);
  const [aiErrorMessage, setAiErrorMessage] = useState<string>("요청 실패");

  useEffect(() => {
    let cancelled = false;

    async function checkBackendPing() {
      try {
        const response = await getPing();

        if (cancelled) return;

        if (response.success && response.data) {
          setBackendPingData(response.data);
          setBackendState("ok");
          return;
        }

        setBackendErrorMessage(response.error?.message ?? "알 수 없는 오류");
        setBackendState("error");
      } catch (error) {
        if (cancelled) return;
        setBackendErrorMessage(
          error instanceof Error ? error.message : "네트워크 오류",
        );
        setBackendState("error");
      }
    }

    async function checkAiPing() {
      try {
        const response = await getAiPing();

        if (cancelled) return;

        if (response.success && response.data) {
          setAiPingData(response.data);
          setAiState(response.data.reachable ? "ok" : "error");
          if (!response.data.reachable) {
            setAiErrorMessage(response.data.detail);
          }
          return;
        }

        setAiErrorMessage(response.error?.message ?? "알 수 없는 오류");
        setAiState("error");
      } catch (error) {
        if (cancelled) return;
        setAiErrorMessage(
          error instanceof Error ? error.message : "네트워크 오류",
        );
        setAiState("error");
      }
    }

    checkBackendPing();
    checkAiPing();
    return () => {
      cancelled = true;
    };
  }, []);

  const backendText = useMemo(() => {
    if (backendState === "loading") {
      return "백엔드 연동 확인 중...";
    }
    if (backendState === "ok") {
      return `백엔드 연동 성공 (${backendPingData?.message ?? "pong"})`;
    }
    return `백엔드 연동 실패 (${backendErrorMessage})`;
  }, [backendState, backendPingData, backendErrorMessage]);

  const aiText = useMemo(() => {
    if (aiState === "loading") {
      return "AI 서버 연동 확인 중...";
    }
    if (aiState === "ok") {
      return `AI 서버 연동 성공 (${aiPingData?.aiStatus ?? "ok"})`;
    }
    return `AI 서버 연동 실패 (${aiErrorMessage})`;
  }, [aiState, aiPingData, aiErrorMessage]);

  const backendClassName = useMemo(() => {
    if (backendState === "loading") {
      return "bg-slate-700/70 border-slate-400/40 text-slate-100";
    }
    if (backendState === "ok") {
      return "bg-emerald-700/60 border-emerald-300/50 text-emerald-50";
    }
    return "bg-rose-700/60 border-rose-300/50 text-rose-50";
  }, [backendState]);

  const aiClassName = useMemo(() => {
    if (aiState === "loading") {
      return "bg-slate-700/70 border-slate-400/40 text-slate-100";
    }
    if (aiState === "ok") {
      return "bg-cyan-700/60 border-cyan-300/50 text-cyan-50";
    }
    return "bg-rose-700/60 border-rose-300/50 text-rose-50";
  }, [aiState]);

  return (
    <div className="mt-4 flex flex-col items-center gap-2">
      <div
        className={`px-4 py-2 rounded-full border text-xs md:text-sm ${backendClassName}`}
      >
        {backendText}
      </div>
      <div
        className={`px-4 py-2 rounded-full border text-xs md:text-sm ${aiClassName}`}
      >
        {aiText}
      </div>
    </div>
  );
}
