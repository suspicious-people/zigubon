"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  Bell,
  ChevronRight,
  CloudSun,
  Compass,
  Globe2,
  LogIn,
  LogOut,
  Menu,
  MessageCircleMore,
  Mic,
  Newspaper,
  Play,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Square,
  User,
  UserRoundCog,
  Volume2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Switch } from "@/components/ui/form/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/overlay/dialog";
import { LoginModal } from "@/features/auth/components/LoginModal";
import { SignupModal } from "@/features/auth/components/SignupModal";
import { MyPageModal } from "@/features/profile/components/MyPageModal";
import {
  CHATBOT_TTS_VOICE_OPTIONS,
  chatbotSpeechAdapter,
} from "@/features/main/components/chatbot/tts/chatbot.tts";
import {
  fetchChatbotTtsVoiceSettings,
  updateChatbotTtsVoicePreference,
} from "@/features/main/components/chatbot/tts/chatbot.tts-settings.api";
import type { ChatbotTtsVoiceOption } from "@/features/main/components/chatbot/tts/chatbot.tts-settings";
import { API_BASE_URL } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/auth-store";
import { isSignupModalActive, useUiStore } from "@/store/ui-store";

type MenuGroupKey = "summary" | "account" | "profile" | "voice" | "settings";
type SettingStatus =
  | "idle"
  | "requesting"
  | "granted"
  | "denied"
  | "unsupported";

type MenuGroup = {
  key: MenuGroupKey;
  label: string;
  description: string;
  icon: LucideIcon;
  accentClassName: string;
};

type DetailPanelProps = {
  children: ReactNode;
  group: MenuGroup;
};

type DetailActionProps = {
  accent?: "primary";
  description?: string;
  icon: LucideIcon;
  label: string;
  onClick: () => void | Promise<void>;
  status?: string;
};

type DetailToggleProps = {
  checked: boolean;
  description: string;
  icon: LucideIcon;
  id: string;
  label: string;
  onCheckedChange: (checked: boolean) => void;
};

const MENU_GROUPS: MenuGroup[] = [
  {
    key: "summary",
    label: "요약",
    description: "정보 브리핑",
    icon: Sparkles,
    accentClassName:
      "border-cyan-200/35 bg-cyan-300/14 text-cyan-100 shadow-[0_0_30px_rgba(103,232,249,0.16)]",
  },
  {
    key: "account",
    label: "계정",
    description: "로그인과 개인화",
    icon: User,
    accentClassName:
      "border-violet-200/35 bg-violet-300/14 text-violet-100 shadow-[0_0_30px_rgba(196,181,253,0.16)]",
  },
  {
    key: "profile",
    label: "프로필",
    description: "페르소나 관리",
    icon: UserRoundCog,
    accentClassName:
      "border-sky-200/35 bg-sky-300/14 text-sky-100 shadow-[0_0_30px_rgba(125,211,252,0.16)]",
  },
  {
    key: "voice",
    label: "도우미",
    description: "말하기와 답변",
    icon: Mic,
    accentClassName:
      "border-emerald-200/35 bg-emerald-300/14 text-emerald-100 shadow-[0_0_30px_rgba(110,231,183,0.16)]",
  },
  {
    key: "settings",
    label: "설정",
    description: "권한과 알림",
    icon: Settings,
    accentClassName:
      "border-amber-200/35 bg-amber-300/14 text-amber-100 shadow-[0_0_30px_rgba(252,211,77,0.16)]",
  },
];

const SETTING_STATUS_LABELS: Record<SettingStatus, string> = {
  idle: "",
  requesting: "확인 중",
  granted: "허용됨",
  denied: "차단됨",
  unsupported: "미지원",
};

function statusLabel(status: SettingStatus) {
  return SETTING_STATUS_LABELS[status] || undefined;
}

function DetailPanel({ children, group }: DetailPanelProps) {
  const Icon = group.icon;

  return (
    <div className="absolute left-[5.65rem] top-1/2 w-[min(17.5rem,calc(100vw-6.5rem))] -translate-y-1/2 rounded-2xl border border-white/14 bg-[#071221]/88 p-3 text-white shadow-[0_24px_70px_rgba(2,8,23,0.46)] ring-1 ring-white/5 backdrop-blur-2xl">
      <div className="mb-3 flex items-center gap-3 px-1">
        <span
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
            group.accentClassName,
          )}
        >
          <Icon className="h-4.5 w-4.5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">
            {group.label}
          </p>
          <p className="truncate text-xs text-white/50">{group.description}</p>
        </div>
      </div>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function DetailAction({
  accent,
  description,
  icon: Icon,
  label,
  onClick,
  status,
}: DetailActionProps) {
  const hasPrimaryAccent = accent === "primary";

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group flex w-full items-center gap-3 rounded-xl border border-white/9 bg-white/[0.045] px-3 py-2.5 text-left text-white transition-colors focus-visible:outline-none focus-visible:ring-2",
        hasPrimaryAccent
          ? "hover:border-primary/28 hover:bg-primary/[0.08] focus-visible:border-primary/45 focus-visible:ring-ring/35"
          : "hover:border-cyan-200/28 hover:bg-white/[0.09] focus-visible:border-cyan-200/55 focus-visible:ring-cyan-200/25",
      )}
    >
      <span
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border",
          hasPrimaryAccent
            ? "border-primary/24 bg-primary/12 text-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
            : "border-white/12 bg-white/8 text-white/76",
        )}
      >
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-white/92">
          {label}
        </span>
        {description ? (
          <span className="mt-0.5 block truncate text-xs text-white/48">
            {description}
          </span>
        ) : null}
      </span>
      {status ? (
        <span className="shrink-0 rounded-lg border border-white/10 bg-white/7 px-2 py-1 text-[0.6875rem] font-semibold text-white/58">
          {status}
        </span>
      ) : (
        <ChevronRight
          className={cn(
            "h-4 w-4 shrink-0 transition-colors",
            hasPrimaryAccent
              ? "text-primary/48 group-hover:text-primary/72"
              : "text-white/28 group-hover:text-white/62",
          )}
        />
      )}
    </button>
  );
}

function DetailToggle({
  checked,
  description,
  icon: Icon,
  id,
  label,
  onCheckedChange,
}: DetailToggleProps) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-white/9 bg-white/[0.045] px-3 py-2.5 transition-colors hover:border-cyan-200/28 hover:bg-white/[0.09]">
      <span
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border",
          checked
            ? "border-emerald-200/25 bg-emerald-300/14 text-emerald-100"
            : "border-white/12 bg-white/8 text-white/74",
        )}
      >
        <Icon className="h-4 w-4" />
      </span>
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
        <span className="block truncate text-sm font-semibold text-white/92">
          {label}
        </span>
        <span className="mt-0.5 block truncate text-xs text-white/48">
          {description}
        </span>
      </label>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        aria-label={`${label} 토글`}
      />
    </div>
  );
}

export default function FloatingAuthControls() {
  const [isMenuVisible, setIsMenuVisible] = useState(false);
  const [activeGroup, setActiveGroup] = useState<MenuGroupKey | null>(null);
  const [microphoneStatus, setMicrophoneStatus] =
    useState<SettingStatus>("idle");
  const [notificationStatus, setNotificationStatus] =
    useState<SettingStatus>("idle");
  const [isTestingVoice, setIsTestingVoice] = useState(false);
  const [isVoiceSettingsOpen, setIsVoiceSettingsOpen] = useState(false);
  const [voiceOptions, setVoiceOptions] = useState<ChatbotTtsVoiceOption[]>(
    CHATBOT_TTS_VOICE_OPTIONS,
  );
  const [voiceSettingsStatus, setVoiceSettingsStatus] = useState("");

  const isLoggedIn = useAuthStore((state) => state.isLoggedIn);
  const signupStep = useAuthStore((state) => state.signupStep);
  const login = useAuthStore((state) => state.login);
  const startSignup = useAuthStore((state) => state.startSignup);
  const logout = useAuthStore((state) => state.logout);
  const activeModal = useUiStore((state) => state.activeModal);
  const voiceModeEnabled = useUiStore((state) => state.voiceModeEnabled);
  const setVoiceModeEnabled = useUiStore((state) => state.setVoiceModeEnabled);
  const speechAnswerEnabled = useUiStore((state) => state.speechAnswerEnabled);
  const chatbotSpeechVoice = useUiStore((state) => state.chatbotSpeechVoice);
  const chatbotSpeechVolume = useUiStore((state) => state.chatbotSpeechVolume);
  const setSpeechAnswerEnabled = useUiStore(
    (state) => state.setSpeechAnswerEnabled,
  );
  const setChatbotSpeechVoice = useUiStore(
    (state) => state.setChatbotSpeechVoice,
  );
  const setChatbotSpeechVolume = useUiStore(
    (state) => state.setChatbotSpeechVolume,
  );
  const requestSpeechAnswerPreview = useUiStore(
    (state) => state.requestSpeechAnswerPreview,
  );
  const chatbotPanelOpen = useUiStore((state) => state.chatbotPanelOpen);
  const toggleChatbotPanel = useUiStore((state) => state.toggleChatbotPanel);
  const openInfoModal = useUiStore((state) => state.openInfoModal);
  const openLoginModal = useUiStore((state) => state.openLoginModal);
  const openMyPageModal = useUiStore((state) => state.openMyPageModal);
  const openSignupStepModal = useUiStore((state) => state.openSignupStepModal);
  const openOnboardingModal = useUiStore((state) => state.openOnboardingModal);
  const closeModal = useUiStore((state) => state.closeModal);

  const isLoginModalOpen = activeModal === "login";
  const isMyPageModalOpen = activeModal === "mypage";
  const isSignupModalOpen = isSignupModalActive(activeModal);
  const activeGroupMeta =
    MENU_GROUPS.find((group) => group.key === activeGroup) ?? null;
  const selectedVoiceOption =
    voiceOptions.find((voice) => voice.id === chatbotSpeechVoice) ??
    voiceOptions[0] ??
    null;

  useEffect(() => {
    let cancelled = false;

    const loadVoiceSettings = async () => {
      try {
        const settings = await fetchChatbotTtsVoiceSettings();
        if (cancelled) {
          return;
        }

        if (settings.voices.length > 0) {
          setVoiceOptions(settings.voices);
        }
        if (settings.selectedVoiceKey) {
          setChatbotSpeechVoice(settings.selectedVoiceKey);
        }
        setVoiceSettingsStatus("");
      } catch {
        if (!cancelled) {
          setVoiceSettingsStatus("기본 설정 사용 중");
        }
      }
    };

    void loadVoiceSettings();

    return () => {
      cancelled = true;
    };
  }, [isLoggedIn, setChatbotSpeechVoice]);

  const closeFloatingMenu = () => {
    setIsMenuVisible(false);
    setActiveGroup(null);
  };

  const runDetailAction = (action: () => void | Promise<void>) => () => {
    void action();
    closeFloatingMenu();
  };

  const handleMemberLogin = (payload: {
    userId: string;
    userRole: "USER" | "ADMIN";
  }) => {
    login(payload);
    closeModal();
  };

  const handleNewSignupStart = (payload: {
    userId: string;
    provider: "google" | "kakao" | "naver";
  }) => {
    startSignup(payload);
    openSignupStepModal(1);
  };

  const handleLogout = async () => {
    try {
      await fetch(`${API_BASE_URL}/api/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
    } finally {
      logout();
      closeModal();
    }
  };

  const handleSpeechAnswerToggle = (enabled: boolean) => {
    setSpeechAnswerEnabled(enabled);

    if (enabled) {
      requestSpeechAnswerPreview();
    }
  };

  const handleVoiceTest = async () => {
    chatbotSpeechAdapter.stop();
    setIsTestingVoice(true);
    try {
      await chatbotSpeechAdapter.speak(
        "안녕하세요. 지금 선택한 보이스와 볼륨으로 들려드리고 있어요.",
        {
          voice: chatbotSpeechVoice,
          volume: chatbotSpeechVolume,
        },
      );
    } finally {
      setIsTestingVoice(false);
    }
  };

  const handleVoiceTestStop = () => {
    chatbotSpeechAdapter.stop();
    setIsTestingVoice(false);
  };

  const handleVoiceChange = async (voiceKey: string) => {
    setChatbotSpeechVoice(voiceKey);
    setVoiceSettingsStatus(isLoggedIn ? "저장 중" : "현재 기기에 저장됨");

    if (!isLoggedIn) {
      return;
    }

    try {
      const settings = await updateChatbotTtsVoicePreference(voiceKey);
      if (settings.voices.length > 0) {
        setVoiceOptions(settings.voices);
      }
      if (settings.selectedVoiceKey) {
        setChatbotSpeechVoice(settings.selectedVoiceKey);
      }
      setVoiceSettingsStatus("저장됨");
    } catch {
      setVoiceSettingsStatus("저장 실패");
    }
  };

  const handleVoiceSettingsOpenChange = (open: boolean) => {
    if (!open) {
      handleVoiceTestStop();
    }

    setIsVoiceSettingsOpen(open);
  };

  const handleMyPage = () => {
    if (isLoggedIn) {
      openMyPageModal();
      return;
    }

    openLoginModal();
  };

  const handleProfile = () => {
    if (isLoggedIn) {
      openOnboardingModal("profiles");
      return;
    }

    openLoginModal();
  };

  const handleMicrophoneSettings = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicrophoneStatus("unsupported");
      return;
    }

    setMicrophoneStatus("requesting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      setMicrophoneStatus("granted");
    } catch {
      setMicrophoneStatus("denied");
    }
  };

  const handleNotificationSettings = async () => {
    if (!("Notification" in window)) {
      setNotificationStatus("unsupported");
      return;
    }

    if (Notification.permission === "granted") {
      setNotificationStatus("granted");
      return;
    }

    if (Notification.permission === "denied") {
      setNotificationStatus("denied");
      return;
    }

    setNotificationStatus("requesting");
    const permission = await Notification.requestPermission();
    setNotificationStatus(permission === "granted" ? "granted" : "denied");
  };

  const renderDetailPanel = () => {
    if (!activeGroupMeta) {
      return null;
    }

    if (activeGroup === "summary") {
      return (
        <DetailPanel group={activeGroupMeta}>
          <DetailAction
            accent="primary"
            icon={CloudSun}
            label="날씨"
            description="지역별 오늘 날씨"
            onClick={runDetailAction(() => openInfoModal("weather"))}
          />
          <DetailAction
            accent="primary"
            icon={Globe2}
            label="세계 Top 이슈"
            description="글로벌 주요 이슈"
            onClick={runDetailAction(() => openInfoModal("world_top_issues"))}
          />
          <DetailAction
            accent="primary"
            icon={Newspaper}
            label="사용자 맞춤/요약"
            description="관심사 기반 이슈"
            onClick={runDetailAction(() =>
              openInfoModal("personalized_issues"),
            )}
          />
        </DetailPanel>
      );
    }

    if (activeGroup === "account") {
      return (
        <DetailPanel group={activeGroupMeta}>
          {isLoggedIn ? (
            <DetailAction
              icon={LogOut}
              label="로그아웃"
              description="현재 로그인됨"
              onClick={runDetailAction(handleLogout)}
            />
          ) : (
            <DetailAction
              icon={LogIn}
              label="로그인"
              description="소셜 계정으로 시작"
              onClick={runDetailAction(openLoginModal)}
            />
          )}
          <DetailAction
            icon={User}
            label="마이페이지"
            description={isLoggedIn ? "개인화 상태" : "로그인 필요"}
            onClick={runDetailAction(handleMyPage)}
          />
          <DetailAction
            icon={Compass}
            label="온보딩"
            description="관심사 설정"
            onClick={runDetailAction(openOnboardingModal)}
          />
        </DetailPanel>
      );
    }

    if (activeGroup === "profile") {
      return (
        <DetailPanel group={activeGroupMeta}>
          <DetailAction
            icon={UserRoundCog}
            label="프로필 관리"
            description={isLoggedIn ? "개인/기업 페르소나" : "로그인 필요"}
            onClick={runDetailAction(handleProfile)}
          />
        </DetailPanel>
      );
    }

    if (activeGroup === "voice") {
      return (
        <DetailPanel group={activeGroupMeta}>
          <DetailAction
            icon={MessageCircleMore}
            label={chatbotPanelOpen ? "도우미 닫기" : "도우미 열기"}
            description="대화 패널"
            onClick={runDetailAction(toggleChatbotPanel)}
          />
          <DetailToggle
            id="hover-voice-mode-toggle"
            icon={Mic}
            label="호출어 대기"
            description="하이보니로 시작"
            checked={voiceModeEnabled}
            onCheckedChange={setVoiceModeEnabled}
          />
          <DetailToggle
            id="hover-speech-answer-toggle"
            icon={Volume2}
            label="음성답변"
            description="답변 읽기"
            checked={speechAnswerEnabled}
            onCheckedChange={handleSpeechAnswerToggle}
          />
        </DetailPanel>
      );
    }

    return (
      <DetailPanel group={activeGroupMeta}>
        <DetailAction
          icon={Volume2}
          label="음성 설정"
          description="보이스와 음량"
          onClick={runDetailAction(() => setIsVoiceSettingsOpen(true))}
        />
        <DetailAction
          icon={SlidersHorizontal}
          label="마이크 설정"
          description="브라우저 권한 확인"
          status={statusLabel(microphoneStatus)}
          onClick={handleMicrophoneSettings}
        />
        <DetailAction
          icon={Bell}
          label="알림설정"
          description="브라우저 알림 권한"
          status={statusLabel(notificationStatus)}
          onClick={handleNotificationSettings}
        />
      </DetailPanel>
    );
  };

  return (
    <>
      <aside
        className="pointer-events-none fixed inset-y-0 left-0 z-[45] w-[min(25rem,100vw)] text-white"
        aria-label="왼쪽 호버 메뉴"
      >
        <div
          className={cn(
            "pointer-events-auto absolute left-0 top-1/2 h-[min(35rem,calc(100vh-2rem))] -translate-y-1/2 transition-[width] duration-200 ease-out",
            isMenuVisible ? "w-[min(24.5rem,100vw)]" : "w-10 sm:w-11",
          )}
          onMouseEnter={() => setIsMenuVisible(true)}
          onMouseLeave={closeFloatingMenu}
          onFocusCapture={() => setIsMenuVisible(true)}
          onBlurCapture={(event) => {
            const nextTarget = event.relatedTarget;
            if (
              !(nextTarget instanceof Node) ||
              !event.currentTarget.contains(nextTarget)
            ) {
              closeFloatingMenu();
            }
          }}
        >
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute left-0 top-1/2 h-[min(36rem,calc(100vh-3rem))] w-28 -translate-y-1/2 bg-gradient-to-r from-cyan-200/24 via-emerald-200/10 to-transparent opacity-0 blur-2xl transition-opacity duration-300",
              isMenuVisible && "opacity-100",
            )}
          />
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute left-2.5 top-1/2 flex -translate-y-1/2 items-center gap-1.5 transition-all duration-300 sm:left-3",
              isMenuVisible
                ? "-translate-x-3 opacity-0 blur-sm"
                : "translate-x-0 opacity-[0.55] blur-0",
            )}
          >
            <span
              className={cn(
                "h-[21rem] w-1 rounded-full bg-cyan-100/62 shadow-[0_0_22px_rgba(125,211,252,0.34)] transition-all duration-300",
                isMenuVisible ? "scale-y-90" : "scale-y-100",
              )}
            />
            <span
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-full border border-cyan-100/18 bg-[#071221]/48 text-cyan-50/46 shadow-[0_12px_30px_rgba(2,8,23,0.22)] backdrop-blur-xl transition-all duration-300",
                isMenuVisible &&
                  "translate-x-0.5 border-cyan-100/0 bg-[#0a1b31]/0 text-cyan-50/0 shadow-none",
              )}
            >
              <Menu className="h-4 w-4" />
            </span>
          </div>

          <nav
            className={cn(
              "absolute left-3 top-1/2 flex -translate-y-1/2 flex-col gap-3 transition-all duration-300 ease-out sm:left-4",
              isMenuVisible
                ? "pointer-events-auto translate-x-0 opacity-100 blur-0"
                : "pointer-events-none -translate-x-8 opacity-0 blur-sm",
            )}
            aria-label="대표 메뉴"
          >
            {MENU_GROUPS.map((group, index) => {
              const Icon = group.icon;
              const isActive = activeGroup === group.key;

              return (
                <button
                  key={group.key}
                  type="button"
                  onClick={() =>
                    setActiveGroup((current) =>
                      current === group.key ? null : group.key,
                    )
                  }
                  className={cn(
                    "group flex w-[4.25rem] flex-col items-center gap-1.5 rounded-2xl border bg-[#071221]/76 px-2 py-3 text-center shadow-[0_16px_46px_rgba(2,8,23,0.34)] backdrop-blur-2xl transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#0a1b31]/88 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200/35 sm:w-[4.75rem]",
                    isActive
                      ? "border-cyan-100/38 ring-1 ring-cyan-100/18"
                      : "border-white/13",
                  )}
                  style={{
                    transitionDelay: isMenuVisible ? `${index * 35}ms` : "0ms",
                  }}
                  aria-expanded={isActive}
                >
                  <span
                    className={cn(
                      "flex h-10 w-10 items-center justify-center rounded-xl border transition-transform duration-200 group-hover:scale-105",
                      group.accentClassName,
                    )}
                  >
                    <Icon className="h-4.5 w-4.5" />
                  </span>
                  <span className="text-xs font-semibold text-white/88">
                    {group.label}
                  </span>
                </button>
              );
            })}
          </nav>
          {renderDetailPanel()}
        </div>
      </aside>

      <LoginModal
        open={isLoginModalOpen}
        onOpenChange={(open) => (open ? openLoginModal() : closeModal())}
        onMemberLogin={handleMemberLogin}
        onNewSignupStart={handleNewSignupStart}
      />
      <SignupModal
        open={isSignupModalOpen}
        onOpenChange={(open) =>
          open ? openSignupStepModal(signupStep) : closeModal()
        }
      />
      <MyPageModal
        open={isMyPageModalOpen}
        onOpenChange={(open) => (open ? openMyPageModal() : closeModal())}
      />
      <Dialog
        open={isVoiceSettingsOpen}
        onOpenChange={handleVoiceSettingsOpenChange}
      >
        <DialogContent
          className="w-[min(27rem,calc(100vw-2rem))] border border-cyan-100/18 bg-[#071221] p-0 text-white shadow-[0_28px_90px_rgba(2,8,23,0.72)]"
          overlayClassName="bg-black/45"
        >
          <div className="border-b border-white/10 px-5 py-4">
            <DialogHeader className="gap-1 text-left">
              <DialogTitle className="text-xl font-bold text-white">
                음성 설정
              </DialogTitle>
              <DialogDescription className="text-sm text-white/55">
                답변을 읽어줄 목소리와 음량을 조정할 수 있어요.
              </DialogDescription>
            </DialogHeader>
          </div>
          <div className="space-y-4 px-5 pb-5">
            <label className="block rounded-2xl border border-white/10 bg-white/[0.045] p-4">
              <span className="mb-3 flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-100/20 bg-cyan-300/12 text-cyan-100">
                  <Volume2 className="h-4.5 w-4.5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-white/92">
                    보이스 선택
                  </span>
                  <span className="block text-xs text-white/48">
                    원하는 말투로 답변을 들어보세요.
                  </span>
                </span>
              </span>
              <select
                value={chatbotSpeechVoice}
                onChange={(event) => {
                  void handleVoiceChange(event.target.value);
                }}
                className="h-10 w-full rounded-xl border border-white/12 bg-slate-950/80 px-3 text-sm font-semibold text-white outline-none focus:border-cyan-200/55"
                aria-label="음성 답변 보이스 선택"
              >
                {voiceOptions.map((voice) => (
                  <option key={voice.id} value={voice.id}>
                    {voice.label}
                  </option>
                ))}
              </select>
              <span className="mt-2 block truncate text-xs text-white/45">
                {selectedVoiceOption?.description}
              </span>
              {voiceSettingsStatus ? (
                <span className="mt-1 block text-xs font-semibold text-cyan-100/65">
                  {voiceSettingsStatus}
                </span>
              ) : null}
            </label>

            <label className="block rounded-2xl border border-white/10 bg-white/[0.045] p-4">
              <span className="mb-3 flex items-center justify-between gap-3">
                <span className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-white/8 text-white/76">
                    <SlidersHorizontal className="h-4.5 w-4.5" />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-white/92">
                      음량
                    </span>
                    <span className="block text-xs text-white/48">
                      소리 테스트와 음성 답변에 적용돼요.
                    </span>
                  </span>
                </span>
                <span className="rounded-lg border border-white/10 bg-white/7 px-2 py-1 text-[0.6875rem] font-semibold text-white/58">
                  {Math.round(chatbotSpeechVolume * 100)}%
                </span>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(chatbotSpeechVolume * 100)}
                onChange={(event) =>
                  setChatbotSpeechVolume(Number(event.target.value) / 100)
                }
                className="w-full accent-cyan-300"
                aria-label="음성 답변 음량"
              />
            </label>

            <button
              type="button"
              onClick={isTestingVoice ? handleVoiceTestStop : handleVoiceTest}
              className={cn(
                "flex w-full items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200/35",
                isTestingVoice
                  ? "border-rose-200/30 bg-rose-400/14 text-rose-50 hover:bg-rose-400/20"
                  : "border-cyan-100/22 bg-cyan-300/14 text-cyan-50 hover:bg-cyan-300/20",
              )}
            >
              {isTestingVoice ? (
                <Square className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              {isTestingVoice ? "테스트 중지" : "소리 테스트"}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
