"use client";

import { Mic, Volume2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
} from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/overlay/tooltip";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/store/ui-store";

type BoniModeButtonProps = {
  active: boolean;
  disabled?: boolean;
  icon: LucideIcon;
  label: string;
  offStatus: string;
  onClick: () => void;
  onStatus: string;
  persistTooltip?: boolean;
  tooltip: string;
};

function BoniModeButton({
  active,
  disabled = false,
  icon: Icon,
  label,
  offStatus,
  onClick,
  onStatus,
  persistTooltip = false,
  tooltip,
}: BoniModeButtonProps) {
  const [tooltipOpen, setTooltipOpen] = useState(false);
  const isTooltipOpen = persistTooltip || tooltipOpen;

  return (
    <Tooltip
      open={isTooltipOpen}
      onOpenChange={(open) => {
        if (!persistTooltip) {
          setTooltipOpen(open);
        }
      }}
    >
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-pressed={active}
          disabled={disabled}
          onClick={onClick}
          className={cn(
            "inline-flex min-h-10 items-center gap-2 rounded-full border px-3 py-2 text-left text-xs font-semibold text-white/72 shadow-[0_14px_34px_rgba(2,8,23,0.22)] backdrop-blur-xl transition-colors hover:border-primary/30 hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 disabled:cursor-wait disabled:opacity-60 disabled:hover:border-white/10 disabled:hover:bg-card/54 disabled:hover:text-white/72",
            active
              ? "border-primary/34 bg-primary/[0.11] text-white"
              : "border-white/10 bg-card/54",
          )}
        >
          <Icon
            className={cn(
              "h-4 w-4 shrink-0",
              active ? "text-primary" : "text-white/54",
            )}
          />
          <span className="hidden min-w-0 sm:block">
            <span className="block leading-none">{label}</span>
            <span
              className={cn(
                "mt-1 block text-[0.6875rem] leading-none",
                active ? "text-primary/90" : "text-white/42",
              )}
            >
              {active ? onStatus : offStatus}
            </span>
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent
        side="bottom"
        sideOffset={8}
        className="border border-primary/16 bg-card/95 text-white shadow-xl"
      >
        {tooltip}
      </TooltipContent>
    </Tooltip>
  );
}

const MemoizedBoniModeButton = memo(BoniModeButton);
const useClientLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

type BoniModeTogglesProps = {
  suppressPersistentTooltip?: boolean;
};

export default function BoniModeToggles({
  suppressPersistentTooltip = false,
}: BoniModeTogglesProps) {
  const issuePanelVisible = useUiStore((state) => state.issuePanelVisible);
  const clientPreferencesHydrated = useUiStore(
    (state) => state.clientPreferencesHydrated,
  );
  const voiceModeEnabled = useUiStore((state) => state.voiceModeEnabled);
  const voiceWakeStandbyActive = useUiStore(
    (state) => state.voiceWakeStandbyActive,
  );
  const setVoiceModeEnabled = useUiStore((state) => state.setVoiceModeEnabled);
  const hydrateClientPreferences = useUiStore(
    (state) => state.hydrateClientPreferences,
  );
  const speechAnswerEnabled = useUiStore((state) => state.speechAnswerEnabled);
  const setSpeechAnswerEnabled = useUiStore(
    (state) => state.setSpeechAnswerEnabled,
  );
  const requestSpeechAnswerPreview = useUiStore(
    (state) => state.requestSpeechAnswerPreview,
  );

  useClientLayoutEffect(() => {
    hydrateClientPreferences();
  }, [hydrateClientPreferences]);

  const handleVoiceModeToggle = useCallback(() => {
    if (!clientPreferencesHydrated) {
      return;
    }

    setVoiceModeEnabled(!voiceModeEnabled);
  }, [clientPreferencesHydrated, setVoiceModeEnabled, voiceModeEnabled]);

  const handleSpeechAnswerToggle = useCallback(() => {
    if (!clientPreferencesHydrated) {
      return;
    }

    const nextEnabled = !speechAnswerEnabled;
    setSpeechAnswerEnabled(nextEnabled);

    if (nextEnabled) {
      window.setTimeout(requestSpeechAnswerPreview, 160);
    }
  }, [
    clientPreferencesHydrated,
    requestSpeechAnswerPreview,
    setSpeechAnswerEnabled,
    speechAnswerEnabled,
  ]);

  return (
    <div
      className={cn(
        "pointer-events-auto fixed right-4 top-4 z-30 flex max-w-[calc(100vw-2rem)] flex-wrap justify-end gap-2 transition-opacity duration-150",
        !clientPreferencesHydrated && "pointer-events-none opacity-0",
        issuePanelVisible && "pointer-events-none opacity-0",
      )}
      aria-hidden={!clientPreferencesHydrated}
    >
      <MemoizedBoniModeButton
        active={voiceModeEnabled}
        icon={Mic}
        label="보니 불러서 켜기"
        onStatus="호출 모드 ON"
        offStatus="호출 모드 OFF"
        disabled={!clientPreferencesHydrated}
        persistTooltip={
          !suppressPersistentTooltip &&
          voiceModeEnabled &&
          voiceWakeStandbyActive
        }
        tooltip="언제든지 하이 보니! 로 보니를 불러보세요!"
        onClick={handleVoiceModeToggle}
      />
      <MemoizedBoniModeButton
        active={speechAnswerEnabled}
        icon={Volume2}
        label="보니 목소리로 듣기"
        onStatus="답변 모드 ON"
        offStatus="답변 모드 OFF"
        disabled={!clientPreferencesHydrated}
        tooltip="보니의 목소리를 들어보세요!"
        onClick={handleSpeechAnswerToggle}
      />
    </div>
  );
}
