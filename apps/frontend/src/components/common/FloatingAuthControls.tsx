"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  Bell,
  ChevronRight,
  LogIn,
  LogOut,
  Mic,
  Play,
  SlidersHorizontal,
  Square,
  User,
  Volume2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { PlanetNavOrb3D } from "@/components/common/PlanetNavOrb3D";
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

type MenuGroupKey =
  | "world-top-issues"
  | "personalized-issues"
  | "profile-settings"
  | "other-settings";
type PlanetKey = "mars" | "venus" | "saturn" | "jupiter";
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
  planet: PlanetKey;
  textureSrc: string;
  ringImageSrc?: string;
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
    key: "world-top-issues",
    label: "세계 TOP 10 이슈",
    description: "전 세계 주요 이슈",
    planet: "mars",
    textureSrc: "/textures/8k_mars.jpg",
  },
  {
    key: "personalized-issues",
    label: "내 맞춤 이슈",
    description: "관심사 기반 추천",
    planet: "venus",
    textureSrc: "/textures/8k_venus_surface.jpg",
  },
  {
    key: "profile-settings",
    label: "프로필 설정",
    description: "페르소나 관리",
    planet: "saturn",
    textureSrc: "/textures/8k_saturn.jpg",
    ringImageSrc: "/textures/8k_saturn_ring_alpha.png",
  },
  {
    key: "other-settings",
    label: "기타 설정",
    description: "권한과 사운드",
    planet: "jupiter",
    textureSrc: "/textures/8k_jupiter.jpg",
  },
];

const MENU_ARC_POINTS = [
  { x: "0.85rem", y: "-10.2rem" },
  { x: "3.15rem", y: "-3.45rem" },
  { x: "3.15rem", y: "3.45rem" },
  { x: "0.85rem", y: "10.2rem" },
];

const HINT_ARC_PATH = "M 3 8 C 54 36 54 140 3 168";
const HINT_DOT_BEGIN_TIMES = ["0s", "-3s", "-6s"];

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
  return (
    <div className="absolute left-[5.9rem] top-1/2 w-[min(18rem,calc(100vw-6.75rem))] -translate-y-1/2 rounded-2xl border border-primary/18 bg-card/90 p-3 text-white shadow-[0_24px_70px_rgba(2,8,23,0.46)] ring-1 ring-white/5 backdrop-blur-2xl">
      <div className="mb-3 flex items-center gap-2.5 px-1">
        <span className="relative h-6 w-6 shrink-0">
          <PlanetNavOrb3D
            active
            planet={group.planet}
            ringTextureSrc={group.ringImageSrc}
            textureSrc={group.textureSrc}
          />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">
            {group.label}
          </p>
          <p className="truncate text-xs text-white/50">{group.description}</p>
        </div>
      </div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function DetailSection({
  children,
  title,
}: {
  children: ReactNode;
  title: string;
}) {
  return (
    <section className="space-y-2">
      <h3 className="px-1 text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-primary/70">
        {title}
      </h3>
      <div className="space-y-2">{children}</div>
    </section>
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
            ? "border-primary/30 bg-primary/14 text-primary"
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
  const infoModal = useUiStore((state) => state.infoModal);
  const onboardingModalOpen = useUiStore((state) => state.onboardingModalOpen);
  const onboardingModalView = useUiStore((state) => state.onboardingModalView);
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
  const openInfoModal = useUiStore((state) => state.openInfoModal);
  const openLoginModal = useUiStore((state) => state.openLoginModal);
  const openMyPageModal = useUiStore((state) => state.openMyPageModal);
  const openSignupStepModal = useUiStore((state) => state.openSignupStepModal);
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

  const currentActiveMenuKey: MenuGroupKey | null = (() => {
    if (activeGroup) return activeGroup;
    if (infoModal.open && infoModal.type === "world_top_issues") {
      return "world-top-issues";
    }
    if (infoModal.open && infoModal.type === "personalized_issues") {
      return "personalized-issues";
    }
    if (onboardingModalOpen && onboardingModalView === "profiles") {
      return "profile-settings";
    }
    if (activeModal === "mypage") {
      return "profile-settings";
    }
    return null;
  })();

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
      openMyPageModal();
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

  const handleMenuItemClick = (group: MenuGroup) => {
    if (group.key === "world-top-issues") {
      setActiveGroup(null);
      openInfoModal("world_top_issues");
      return;
    }

    if (group.key === "personalized-issues") {
      setActiveGroup(null);
      openInfoModal("personalized_issues");
      return;
    }

    if (group.key === "profile-settings") {
      setActiveGroup(null);
      handleProfile();
      return;
    }

    setActiveGroup((current) =>
      current === "other-settings" ? null : "other-settings",
    );
  };

  const renderDetailPanel = () => {
    if (!activeGroupMeta || activeGroup !== "other-settings") {
      return null;
    }

    return (
      <DetailPanel group={activeGroupMeta}>
        <DetailSection title="알림">
          <DetailAction
            icon={Bell}
            label="알림 설정"
            description="브라우저 알림 권한"
            status={statusLabel(notificationStatus)}
            onClick={handleNotificationSettings}
          />
        </DetailSection>

        <DetailSection title="음성 및 사운드">
          <DetailAction
            icon={Mic}
            label="마이크 설정"
            description="브라우저 권한 확인"
            status={statusLabel(microphoneStatus)}
            onClick={handleMicrophoneSettings}
          />
          <DetailAction
            icon={SlidersHorizontal}
            label="사운드 설정"
            description="보이스와 음량"
            onClick={runDetailAction(() => setIsVoiceSettingsOpen(true))}
          />
        </DetailSection>

        <DetailSection title="계정">
          <DetailAction
            icon={User}
            label="계정 연동 현황"
            description={isLoggedIn ? "소셜 계정 관리" : "로그인 필요"}
            onClick={runDetailAction(handleMyPage)}
          />
          {isLoggedIn ? (
            <DetailAction
              icon={LogOut}
              label="로그아웃"
              description="현재 계정 종료"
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
        </DetailSection>

        <DetailSection title="보니">
          <DetailToggle
            id="floating-speech-answer-toggle"
            icon={Volume2}
            label="음성답변"
            description="보니 답변 읽기"
            checked={speechAnswerEnabled}
            onCheckedChange={handleSpeechAnswerToggle}
          />
          <DetailAction
            accent="primary"
            icon={Volume2}
            label="보니 목소리 고르기"
            description="목소리와 음량 조정"
            onClick={runDetailAction(() => setIsVoiceSettingsOpen(true))}
          />
        </DetailSection>
      </DetailPanel>
    );
  };

  return (
    <>
      <aside
        className="pointer-events-none fixed inset-y-0 left-0 z-[45] w-[min(20rem,100vw)] text-white"
        aria-label="왼쪽 행성 네비게이션"
      >
        <div
          className={cn(
            "pointer-events-auto absolute left-0 top-1/2 h-[min(32rem,calc(100vh-2rem))] -translate-y-1/2 transition-[width] duration-300 ease-out",
            isMenuVisible ? "w-[min(19rem,100vw)]" : "w-[3.35rem]",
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
              "pointer-events-none absolute left-0 top-1/2 h-48 w-12 -translate-y-1/2 bg-gradient-to-r from-primary/10 via-primary/4 to-transparent opacity-35 blur-2xl transition-opacity duration-500",
              isMenuVisible && "opacity-0",
            )}
          />
          <div
            aria-hidden="true"
            className={cn(
              "planet-nav-hint pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 transition-[opacity,transform,filter] duration-500",
              isMenuVisible && "planet-nav-hint--hidden",
            )}
          >
            <svg
              className="h-full w-full overflow-visible"
              viewBox="0 0 64 176"
              focusable="false"
            >
              <path className="planet-nav-hint-path" d={HINT_ARC_PATH} />
              <g className="planet-nav-hint-motion">
                {HINT_DOT_BEGIN_TIMES.map((beginTime, index) => (
                  <circle key={index} className="planet-nav-hint-dot" r="3.1">
                    <animateMotion
                      dur="9s"
                      begin={beginTime}
                      repeatCount="indefinite"
                      path={HINT_ARC_PATH}
                    />
                  </circle>
                ))}
              </g>
              <g className="planet-nav-hint-static">
                <circle cx="3" cy="8" r="3.1" />
                <circle cx="47" cy="88" r="3.1" />
                <circle cx="3" cy="168" r="3.1" />
              </g>
            </svg>
          </div>

          <nav
            className="absolute inset-y-0 left-0 w-[18rem]"
            aria-label="대표 메뉴"
          >
            {MENU_GROUPS.map((group, index) => {
              const isActive = currentActiveMenuKey === group.key;
              const arcPoint = MENU_ARC_POINTS[index];

              return (
                <button
                  key={group.key}
                  type="button"
                  onClick={() => handleMenuItemClick(group)}
                  className={cn(
                    "group absolute flex h-[5.1rem] w-[16.25rem] -translate-y-1/2 items-center gap-2.5 border border-transparent bg-transparent px-0 py-0 text-left transition-[left,opacity,transform,filter] duration-500 ease-out focus-visible:outline-none",
                    isMenuVisible
                      ? "pointer-events-auto opacity-100 hover:brightness-110"
                      : "pointer-events-none opacity-0",
                    isActive && isMenuVisible && "text-white",
                  )}
                  style={{
                    left: isMenuVisible ? arcPoint?.x : "-0.7rem",
                    top: `calc(50% + ${arcPoint?.y ?? "0rem"})`,
                    transitionDelay: isMenuVisible ? `${index * 35}ms` : "0ms",
                  }}
                  aria-current={isActive ? "page" : undefined}
                  aria-label={group.label}
                  aria-expanded={
                    group.key === "other-settings"
                      ? activeGroup === "other-settings"
                      : undefined
                  }
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "relative flex h-[2.4rem] w-[2.4rem] shrink-0 items-center justify-center rounded-full transition-[box-shadow,transform] duration-500 ease-out group-focus-visible:ring-2 group-focus-visible:ring-primary/35",
                      isMenuVisible && isActive
                        ? "scale-[1.08]"
                        : isMenuVisible
                          ? "scale-100 group-hover:scale-[1.04]"
                          : "scale-95",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "pointer-events-none absolute inset-[-0.7rem] rounded-full bg-[radial-gradient(circle,rgba(224,242,254,0.36),rgba(56,189,248,0.22)_38%,transparent_70%)] opacity-80 blur-lg transition-opacity duration-500",
                        isActive
                          ? "opacity-100"
                          : "opacity-75 group-hover:opacity-95",
                      )}
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-[-0.35rem] rounded-full border border-cyan-100/18 opacity-55 shadow-[0_0_22px_rgba(186,230,253,0.28)] transition-opacity duration-500 group-hover:opacity-80"
                    />
                    <PlanetNavOrb3D
                      active={isActive}
                      planet={group.planet}
                      ringTextureSrc={group.ringImageSrc}
                      textureSrc={group.textureSrc}
                      visible={isMenuVisible}
                    />
                  </span>
                  <span
                    className={cn(
                      "planet-nav-floating-label min-w-0 px-1 py-1 transition-[opacity,transform,filter] duration-300 ease-out",
                      isMenuVisible
                        ? "translate-x-0 opacity-100 group-hover:translate-x-1"
                        : "pointer-events-none -translate-x-3 opacity-0 shadow-none",
                    )}
                  >
                    <span className="block truncate text-sm font-bold text-white/92">
                      {group.label}
                    </span>
                    <span className="mt-1 block truncate text-xs text-white/48">
                      {group.description}
                    </span>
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
