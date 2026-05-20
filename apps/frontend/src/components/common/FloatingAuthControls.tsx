"use client";

import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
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
import { BonyMoonOrb } from "@/components/common/BonyMoonOrb";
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

type DockedChatbotDragState = {
  detached: boolean;
  pointerId: number;
  startX: number;
  startY: number;
};

const MENU_GROUPS: MenuGroup[] = [
  {
    key: "personalized-issues",
    label: "맞춤 이슈",
    description: "추천",
    planet: "mars",
    textureSrc: "/textures/8k_mars.jpg",
  },
  {
    key: "profile-settings",
    label: "프로필",
    description: "설정",
    planet: "saturn",
    textureSrc: "/textures/8k_saturn.jpg",
    ringImageSrc: "/textures/8k_saturn_ring_alpha.png",
  },
  {
    key: "other-settings",
    label: "기타",
    description: "도구",
    planet: "jupiter",
    textureSrc: "/textures/8k_jupiter.jpg",
  },
];

const MENU_ARC_POINTS = [
  { x: "1.1rem", y: "-7rem" },
  { x: "3.15rem", y: "0rem" },
  { x: "1.1rem", y: "7rem" },
];

const DOCKED_MENU_ARC_POINTS = [
  { x: "1.1rem", y: "-10.5rem" },
  { x: "3.15rem", y: "-3.5rem" },
  { x: "3.15rem", y: "3.5rem" },
  { x: "1.1rem", y: "10.5rem" },
];

const HINT_ARC_PATH = "M 3 8 C 54 36 54 140 3 168";
const HINT_DOT_BEGIN_TIMES = ["0s", "-3s", "-6s"];
const DOCKED_HINT_DOT_BEGIN_TIMES = ["0s", "-2.25s", "-4.5s", "-6.75s"];
const HINT_STATIC_DOT_POINTS = [
  { x: 3, y: 8 },
  { x: 47, y: 88 },
  { x: 3, y: 168 },
];
const DOCKED_HINT_STATIC_DOT_POINTS = [
  { x: 3, y: 8 },
  { x: 40, y: 60 },
  { x: 40, y: 116 },
  { x: 3, y: 168 },
];
const OPEN_MENU_ORBIT_PATH = "M 36 75 Q 106 192 36 309";
const DOCKED_OPEN_MENU_ORBIT_PATH =
  "M 36 17 C 48 56 65 95 71 134 C 77 173 77 211 71 250 C 65 289 48 328 36 367";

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
  description,
  icon: Icon,
  label,
  onClick,
  status,
}: DetailActionProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group flex w-full items-center gap-3 rounded-xl border border-white/9 bg-white/[0.045] px-3 py-2.5 text-left text-white transition-colors focus-visible:outline-none focus-visible:ring-2",
        "hover:border-cyan-200/28 hover:bg-white/[0.09] focus-visible:border-cyan-200/55 focus-visible:ring-cyan-200/25",
      )}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/8 text-white/76">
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
        <ChevronRight className="h-4 w-4 shrink-0 text-white/28 transition-colors group-hover:text-white/62" />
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
  const [myPageModalView, setMyPageModalView] = useState<"account" | "profile">(
    "profile",
  );
  const dockedChatbotDragStateRef = useRef<DockedChatbotDragState | null>(null);
  const isNavHoveringRef = useRef(false);
  const wasMenuPinnedRef = useRef(false);
  const suppressDockedChatbotClickRef = useRef(false);

  const isLoggedIn = useAuthStore((state) => state.isLoggedIn);
  const signupStep = useAuthStore((state) => state.signupStep);
  const login = useAuthStore((state) => state.login);
  const startSignup = useAuthStore((state) => state.startSignup);
  const logout = useAuthStore((state) => state.logout);
  const activeModal = useUiStore((state) => state.activeModal);
  const infoModal = useUiStore((state) => state.infoModal);
  const onboardingModalOpen = useUiStore((state) => state.onboardingModalOpen);
  const onboardingModalView = useUiStore((state) => state.onboardingModalView);
  const chatbotPanelOpen = useUiStore((state) => state.chatbotPanelOpen);
  const chatbotDockedToNav = useUiStore((state) => state.chatbotDockedToNav);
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
  const hydrateClientPreferences = useUiStore(
    (state) => state.hydrateClientPreferences,
  );
  const requestSpeechAnswerPreview = useUiStore(
    (state) => state.requestSpeechAnswerPreview,
  );
  const requestChatbotUndock = useUiStore(
    (state) => state.requestChatbotUndock,
  );
  const openInfoModal = useUiStore((state) => state.openInfoModal);
  const openLoginModal = useUiStore((state) => state.openLoginModal);
  const openMyPageModal = useUiStore((state) => state.openMyPageModal);
  const openSignupStepModal = useUiStore((state) => state.openSignupStepModal);
  const closeModal = useUiStore((state) => state.closeModal);

  const isLoginModalOpen = activeModal === "login";
  const isMyPageModalOpen = activeModal === "mypage";
  const isSignupModalOpen = isSignupModalActive(activeModal);
  const isMenuPinnedOpen =
    activeModal !== "none" || infoModal.open || isVoiceSettingsOpen;
  const activeGroupMeta =
    MENU_GROUPS.find((group) => group.key === activeGroup) ?? null;
  const shouldShowDockedChatbot = chatbotDockedToNav && !chatbotPanelOpen;
  const currentMenuArcPoints = shouldShowDockedChatbot
    ? DOCKED_MENU_ARC_POINTS
    : MENU_ARC_POINTS;
  const openMenuOrbitPath = shouldShowDockedChatbot
    ? DOCKED_OPEN_MENU_ORBIT_PATH
    : OPEN_MENU_ORBIT_PATH;
  const hintDotBeginTimes = shouldShowDockedChatbot
    ? DOCKED_HINT_DOT_BEGIN_TIMES
    : HINT_DOT_BEGIN_TIMES;
  const hintStaticDotPoints = shouldShowDockedChatbot
    ? DOCKED_HINT_STATIC_DOT_POINTS
    : HINT_STATIC_DOT_POINTS;
  const selectedVoiceOption =
    voiceOptions.find((voice) => voice.id === chatbotSpeechVoice) ??
    voiceOptions[0] ??
    null;

  const currentActiveMenuKey: MenuGroupKey | null = (() => {
    if (activeGroup) return activeGroup;
    if (infoModal.open && infoModal.type === "personalized_issues") {
      return "personalized-issues";
    }
    if (
      isLoggedIn &&
      onboardingModalOpen &&
      onboardingModalView === "profile-create"
    ) {
      return "profile-settings";
    }
    if (isLoggedIn && activeModal === "mypage") {
      if (myPageModalView === "account") {
        return "other-settings";
      }

      return "profile-settings";
    }
    return null;
  })();

  useEffect(() => {
    hydrateClientPreferences();
  }, [hydrateClientPreferences]);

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
        if (isLoggedIn && settings.selectedVoiceKey) {
          setChatbotSpeechVoice(settings.selectedVoiceKey);
        }
        setVoiceSettingsStatus("");
      } catch {
        if (!cancelled && isLoggedIn) {
          setVoiceSettingsStatus("기본 설정 사용 중");
        }
      }
    };

    void loadVoiceSettings();

    return () => {
      cancelled = true;
    };
  }, [isLoggedIn, setChatbotSpeechVoice]);

  useEffect(() => {
    if (isMenuPinnedOpen) {
      setIsMenuVisible(true);
      wasMenuPinnedRef.current = true;
      return;
    }

    if (wasMenuPinnedRef.current) {
      wasMenuPinnedRef.current = false;
      if (!isNavHoveringRef.current) {
        setIsMenuVisible(false);
        setActiveGroup(null);
      }
    }
  }, [isMenuPinnedOpen]);

  const closeFloatingMenu = () => {
    if (isMenuPinnedOpen) {
      return;
    }

    setIsMenuVisible(false);
    setActiveGroup(null);
  };

  const runDetailAction = (action: () => void | Promise<void>) => () => {
    void action();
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
    setVoiceSettingsStatus(isLoggedIn ? "저장 중" : "");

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
      setVoiceSettingsStatus("");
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
      setMyPageModalView("account");
      openMyPageModal();
      return;
    }

    openLoginModal();
  };

  const handleProfile = () => {
    if (isLoggedIn) {
      setMyPageModalView("profile");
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

  const handleDockedChatbotClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (suppressDockedChatbotClickRef.current) {
      suppressDockedChatbotClickRef.current = false;
      return;
    }

    const buttonRect = event.currentTarget.getBoundingClientRect();

    requestChatbotUndock({
      open: true,
      x: buttonRect.left,
      y: buttonRect.top + buttonRect.height / 2 - 16,
    });
    closeFloatingMenu();
  };

  const handleDockedChatbotPointerDown = (
    event: PointerEvent<HTMLButtonElement>,
  ) => {
    if (event.button !== 0) {
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    dockedChatbotDragStateRef.current = {
      detached: false,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
    };
  };

  const handleDockedChatbotPointerMove = (
    event: PointerEvent<HTMLButtonElement>,
  ) => {
    const dragState = dockedChatbotDragStateRef.current;

    if (!dragState || dragState.pointerId !== event.pointerId) {
      return;
    }

    const deltaX = event.clientX - dragState.startX;
    const deltaY = event.clientY - dragState.startY;

    if (
      dragState.detached ||
      (Math.abs(deltaX) <= 4 && Math.abs(deltaY) <= 4)
    ) {
      return;
    }

    dragState.detached = true;
    suppressDockedChatbotClickRef.current = true;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    requestChatbotUndock({
      dragging: true,
      open: false,
      x: event.clientX - 16,
      y: event.clientY - 16,
    });
    closeFloatingMenu();
  };

  const handleDockedChatbotPointerUp = (
    event: PointerEvent<HTMLButtonElement>,
  ) => {
    const dragState = dockedChatbotDragStateRef.current;

    if (!dragState || dragState.pointerId !== event.pointerId) {
      return;
    }

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    dockedChatbotDragStateRef.current = null;
  };

  const handleDockedChatbotPointerCancel = (
    event: PointerEvent<HTMLButtonElement>,
  ) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    dockedChatbotDragStateRef.current = null;
    suppressDockedChatbotClickRef.current = false;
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
          <DetailToggle
            id="floating-speech-answer-toggle"
            icon={Volume2}
            label="음성답변 설정"
            description="보니 답변 읽기"
            checked={speechAnswerEnabled}
            onCheckedChange={handleSpeechAnswerToggle}
          />
          <DetailAction
            icon={SlidersHorizontal}
            label="사운드 설정"
            description="보니 목소리 고르기"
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
      </DetailPanel>
    );
  };

  return (
    <>
      <aside
        className="pointer-events-none fixed inset-y-0 left-0 z-[60] w-[min(11.5rem,100vw)] text-white"
        aria-label="왼쪽 행성 네비게이션"
      >
        <div
          className={cn(
            "pointer-events-auto absolute left-0 top-1/2 -translate-y-1/2 transition-[height,width] duration-300 ease-out",
            isMenuVisible ? "w-[min(10.5rem,100vw)]" : "w-[4.25rem]",
            isMenuVisible ? "h-[min(32rem,calc(100vh-2rem))]" : "h-[11rem]",
          )}
          onMouseEnter={() => {
            isNavHoveringRef.current = true;
            setIsMenuVisible(true);
          }}
          onMouseLeave={() => {
            isNavHoveringRef.current = false;
            closeFloatingMenu();
          }}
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
                {hintDotBeginTimes.map((beginTime, index) => (
                  <path
                    key={index}
                    className="planet-nav-hint-dot"
                    d="M 0 -5.5 C 1.7 -5.5 3.2 -3.8 4.6 -0.2 C 3.2 3.8 1.7 5.5 0 5.5 C -1.7 5.5 -3.2 3.8 -4.6 -0.2 C -3.2 -3.8 -1.7 -5.5 0 -5.5 Z"
                  >
                    <animateMotion
                      dur="9s"
                      begin={beginTime}
                      repeatCount="indefinite"
                      path={HINT_ARC_PATH}
                    />
                  </path>
                ))}
              </g>
              <g className="planet-nav-hint-static">
                {hintStaticDotPoints.map((point, index) => (
                  <path
                    key={index}
                    d={`M ${point.x} ${point.y - 5.5} C ${point.x + 1.7} ${point.y - 5.5} ${point.x + 3.2} ${point.y - 3.8} ${point.x + 4.6} ${point.y - 0.2} C ${point.x + 3.2} ${point.y + 3.8} ${point.x + 1.7} ${point.y + 5.5} ${point.x} ${point.y + 5.5} C ${point.x - 1.7} ${point.y + 5.5} ${point.x - 3.2} ${point.y + 3.8} ${point.x - 4.6} ${point.y - 0.2} C ${point.x - 3.2} ${point.y - 3.8} ${point.x - 1.7} ${point.y - 5.5} ${point.x} ${point.y - 5.5} Z`}
                  />
                ))}
              </g>
            </svg>
          </div>

          <nav
            className="absolute inset-y-0 left-0 w-[10rem]"
            aria-label="대표 메뉴"
          >
            <svg
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute left-0 top-1/2 h-[23rem] w-[5.6rem] -translate-y-1/2 overflow-visible transition-[opacity,filter] duration-500",
                isMenuVisible ? "opacity-100" : "opacity-0 blur-sm",
              )}
              viewBox="0 0 96 384"
              focusable="false"
            >
              <path
                d={openMenuOrbitPath}
                fill="none"
                stroke="rgba(255,255,255,0.065)"
                strokeWidth="6"
                strokeLinecap="round"
              />
              <path
                d={openMenuOrbitPath}
                fill="none"
                stroke="rgba(255,255,255,0.3)"
                strokeWidth="1.15"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {shouldShowDockedChatbot ? (
              <button
                type="button"
                onClick={handleDockedChatbotClick}
                onPointerDown={handleDockedChatbotPointerDown}
                onPointerMove={handleDockedChatbotPointerMove}
                onPointerUp={handleDockedChatbotPointerUp}
                onPointerCancel={handleDockedChatbotPointerCancel}
                className={cn(
                  "group absolute flex h-[5.1rem] w-fit touch-none -translate-y-1/2 cursor-pointer items-center gap-2 border border-transparent bg-transparent px-0 py-0 pr-1 text-left transition-[left,opacity,transform,filter] duration-500 ease-out active:cursor-grabbing focus-visible:outline-none",
                  isMenuVisible
                    ? "pointer-events-auto opacity-100 hover:brightness-110"
                    : "pointer-events-none opacity-0",
                )}
                style={{
                  left: isMenuVisible ? currentMenuArcPoints[0]?.x : "-0.7rem",
                  top: `calc(50% + ${currentMenuArcPoints[0]?.y ?? "0rem"})`,
                }}
                aria-label="Bony 챗봇 열기"
              >
                <BonyMoonOrb
                  className="group-hover:scale-[1.06]"
                  variant="docked"
                />
                <span
                  className={cn(
                    "planet-nav-floating-label min-w-0 max-w-[6.75rem] px-1 py-1 transition-[opacity,transform,filter] duration-300 ease-out",
                    isMenuVisible
                      ? "translate-x-0 opacity-100 group-hover:translate-x-1"
                      : "pointer-events-none -translate-x-3 opacity-0 shadow-none",
                  )}
                >
                  <span className="block truncate text-sm font-bold text-white/92">
                    Bony
                  </span>
                  <span className="mt-0.5 block truncate text-xs font-semibold text-white/38">
                    챗봇 열기
                  </span>
                </span>
              </button>
            ) : null}
            {MENU_GROUPS.map((group, index) => {
              const isActive = currentActiveMenuKey === group.key;
              const arcPoint =
                currentMenuArcPoints[index + (shouldShowDockedChatbot ? 1 : 0)];

              return (
                <button
                  key={group.key}
                  type="button"
                  onClick={() => handleMenuItemClick(group)}
                  className={cn(
                    "group absolute flex h-[5.1rem] w-fit -translate-y-1/2 cursor-pointer items-center gap-2 border border-transparent bg-transparent px-0 py-0 pr-1 text-left transition-[left,opacity,transform,filter] duration-500 ease-out focus-visible:outline-none",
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
                      "relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-[box-shadow,transform] duration-500 ease-out group-hover:scale-[1.06] group-focus-visible:ring-2 group-focus-visible:ring-primary/35",
                      isMenuVisible ? "scale-100" : "scale-95",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-[-1rem] rounded-full border border-white/24 opacity-90 transition-opacity duration-500 group-hover:opacity-100"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-[-0.72rem] rounded-full border border-white/12 opacity-55 transition-opacity duration-500 group-hover:opacity-75"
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
                      "planet-nav-floating-label min-w-0 max-w-[6.75rem] px-1 py-1 transition-[opacity,transform,filter] duration-300 ease-out",
                      isMenuVisible
                        ? "translate-x-0 opacity-100 group-hover:translate-x-1"
                        : "pointer-events-none -translate-x-3 opacity-0 shadow-none",
                    )}
                  >
                    <span className="block truncate text-sm font-bold text-white/92">
                      {group.label}
                    </span>
                    <span className="mt-0.5 block truncate text-xs font-semibold text-white/38">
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
      {!onboardingModalOpen ? (
        <SignupModal
          open={isSignupModalOpen}
          onOpenChange={(open) =>
            open ? openSignupStepModal(signupStep) : closeModal()
          }
        />
      ) : null}
      <MyPageModal
        open={isMyPageModalOpen}
        onOpenChange={(open) => (open ? openMyPageModal() : closeModal())}
        view={myPageModalView}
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
