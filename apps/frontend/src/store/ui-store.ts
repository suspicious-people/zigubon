import { create } from "zustand";
import type { SignupStep } from "@/store/auth-store";
import type { PlaceSearchResult } from "@/features/main/components/globe/lib/globe.types";
import type { WeatherLocation } from "@/features/weather/types";
import {
  CHATBOT_TTS_DEFAULT_VOICE,
  CHATBOT_TTS_DEFAULT_VOLUME,
} from "@/features/main/components/chatbot/tts/chatbot.tts-settings";

export type ActiveModal =
  | "none"
  | "login"
  | "signup_step1"
  | "signup_step2"
  | "signup_step3"
  | "mypage";
export type OnboardingModalView = "survey" | "profile-create";
export type InfoModalType = "personalized_issues" | "weather";
export type InfoModalPayload = {
  weatherLocationName?: string | null;
  weatherResolvedLocation?: WeatherLocation | null;
  weatherHideSearch?: boolean;
  weatherSelectedDateKey?: string | null;
};
export type RightPanelMode = "issue" | "subissue";
export type RightPanelScrollTarget = "summary" | "background" | "personalized";
export type InfoModalState = {
  open: boolean;
  type: InfoModalType | null;
  payload: InfoModalPayload | null;
};

export type ChatbotUndockRequest = {
  dragging: boolean;
  id: number;
  open: boolean;
  x: number;
  y: number;
};

export type PendingIssueFocus = {
  countryId: string;
  issueId: string;
  openSubIssueList?: boolean;
  pipelineRunId?: string | number | null;
};

export type PendingSubIssueFocus = {
  countryId: string;
  issueId: string;
  subIssueId: string;
};

export type PendingCountryFocus = {
  countryId: string;
};

export type PendingMapLocationFocus = PlaceSearchResult;
export type MapDisplayMode = "map" | "globe";

export type RightPanelState = {
  open: boolean;
  countryId: string | null;
  issueId: string | null;
  subIssueId: string | null;
  mode: RightPanelMode;
};

export type RightPanelScrollRequest = {
  id: number;
  target: RightPanelScrollTarget;
};

export type MapViewContext = {
  selectedPlace: PlaceSearchResult | null;
  center: {
    lat: number;
    lng: number;
  } | null;
  countryName: string | null;
};

function blurActiveElementBeforeModalOpen() {
  if (typeof document === "undefined") return;

  const activeElement = document.activeElement;
  if (activeElement instanceof HTMLElement && activeElement !== document.body) {
    activeElement.blur();
  }
}

type UiState = {
  activeModal: ActiveModal;
  infoModal: InfoModalState;
  voiceModeEnabled: boolean;
  voiceWakeStandbyActive: boolean;
  clientPreferencesHydrated: boolean;
  speechAnswerEnabled: boolean;
  chatbotSpeechVoice: string;
  chatbotSpeechVolume: number;
  speechAnswerPreviewRequestId: number;
  chatbotPanelOpen: boolean;
  chatbotDockedToNav: boolean;
  chatbotUndockRequest: ChatbotUndockRequest | null;
  onboardingModalOpen: boolean;
  onboardingModalView: OnboardingModalView;
  selectedDateIso: string | null;
  selectedDateTimeIso: string | null;
  selectedPipelineRunId: string | null;
  pendingIssueFocus: PendingIssueFocus | null;
  pendingSubIssueFocus: PendingSubIssueFocus | null;
  pendingCountryFocus: PendingCountryFocus | null;
  pendingMapLocationFocus: PendingMapLocationFocus | null;
  pendingMapDisplayMode: MapDisplayMode | null;
  globeResetRequestId: number;
  currentTimeFocusRequestId: number;
  personaPreferenceVersion: number;
  mapDisplayMode: MapDisplayMode;
  issuePanelVisible: boolean;
  rightPanel: RightPanelState;
  rightPanelScrollRequest: RightPanelScrollRequest | null;
  mapViewContext: MapViewContext;
  setActiveModal: (modal: ActiveModal) => void;
  setVoiceModeEnabled: (enabled: boolean) => void;
  setVoiceWakeStandbyActive: (active: boolean) => void;
  setSpeechAnswerEnabled: (enabled: boolean) => void;
  setChatbotSpeechVoice: (voice: string) => void;
  setChatbotSpeechVolume: (volume: number) => void;
  hydrateClientPreferences: () => void;
  requestSpeechAnswerPreview: () => void;
  setChatbotPanelOpen: (open: boolean) => void;
  setChatbotDockedToNav: (docked: boolean) => void;
  requestChatbotUndock: (payload: {
    dragging?: boolean;
    open?: boolean;
    x: number;
    y: number;
  }) => void;
  openOnboardingModal: (view?: OnboardingModalView) => void;
  closeOnboardingModal: () => void;
  setSelectedDateIso: (dateIso: string | null) => void;
  setSelectedDateTimeIso: (dateTimeIso: string | null) => void;
  setSelectedPipelineRunId: (pipelineRunId: string | null) => void;
  toggleChatbotPanel: () => void;
  closeModal: () => void;
  openInfoModal: (type: InfoModalType, payload?: InfoModalPayload) => void;
  closeInfoModal: () => void;
  requestCountryFocus: (payload: PendingCountryFocus) => void;
  clearPendingCountryFocus: () => void;
  requestIssueFocus: (payload: PendingIssueFocus) => void;
  clearPendingIssueFocus: () => void;
  requestSubIssueFocus: (payload: PendingSubIssueFocus) => void;
  clearPendingSubIssueFocus: () => void;
  requestMapLocationFocus: (payload: PendingMapLocationFocus) => void;
  clearPendingMapLocationFocus: () => void;
  requestMapDisplayMode: (mode: MapDisplayMode) => void;
  clearPendingMapDisplayMode: () => void;
  requestGlobeReset: () => void;
  requestCurrentTimeFocus: () => void;
  notifyPersonaPreferenceChanged: () => void;
  setMapDisplayMode: (mode: MapDisplayMode) => void;
  setIssuePanelVisible: (visible: boolean) => void;
  openLoginModal: () => void;
  openMyPageModal: () => void;
  openSignupStepModal: (step: SignupStep) => void;
  setRightPanelCountry: (countryId: string | null) => void;
  openIssueRightPanel: (payload: {
    countryId: string;
    issueId: string;
  }) => void;
  openSubIssueRightPanel: (payload: {
    countryId: string;
    issueId: string;
    subIssueId: string;
  }) => void;
  closeRightPanel: () => void;
  requestRightPanelScroll: (target: RightPanelScrollTarget) => void;
  setMapViewContext: (payload: MapViewContext) => void;
};

const initialRightPanel: RightPanelState = {
  open: false,
  countryId: null,
  issueId: null,
  subIssueId: null,
  mode: "issue",
};

const initialInfoModal: InfoModalState = {
  open: false,
  type: null,
  payload: null,
};

const initialMapViewContext: MapViewContext = {
  selectedPlace: null,
  center: null,
  countryName: null,
};

function isSameMapViewContext(current: MapViewContext, next: MapViewContext) {
  return (
    current.selectedPlace?.id === next.selectedPlace?.id &&
    Object.is(current.center?.lat, next.center?.lat) &&
    Object.is(current.center?.lng, next.center?.lng) &&
    current.countryName === next.countryName
  );
}

export const VOICE_WAKE_STANDBY_STORAGE_KEY =
  "earth:voice-wake-standby-enabled:v1";
export const CHATBOT_SPEECH_ANSWER_STORAGE_KEY =
  "earth:chatbot-speech-answer-enabled:v1";
export const CHATBOT_SPEECH_VOICE_STORAGE_KEY = "earth:chatbot-speech-voice:v1";
export const CHATBOT_SPEECH_VOLUME_STORAGE_KEY =
  "earth:chatbot-speech-volume:v1";

function schedulePreferenceWrite(write: () => void) {
  if (typeof window === "undefined") {
    return;
  }

  window.requestAnimationFrame(() => {
    window.setTimeout(write, 0);
  });
}

export function readVoiceWakeStandbyPreference() {
  if (typeof window === "undefined") {
    return false;
  }

  return window.localStorage.getItem(VOICE_WAKE_STANDBY_STORAGE_KEY) === "true";
}

function writeVoiceWakeStandbyPreference(enabled: boolean) {
  if (typeof window === "undefined") {
    return;
  }

  schedulePreferenceWrite(() => {
    window.localStorage.setItem(
      VOICE_WAKE_STANDBY_STORAGE_KEY,
      enabled ? "true" : "false",
    );
  });
}

function readSpeechAnswerPreference() {
  if (typeof window === "undefined") {
    return false;
  }

  return (
    window.localStorage.getItem(CHATBOT_SPEECH_ANSWER_STORAGE_KEY) === "true"
  );
}

function writeSpeechAnswerPreference(enabled: boolean) {
  if (typeof window === "undefined") {
    return;
  }

  schedulePreferenceWrite(() => {
    window.localStorage.setItem(
      CHATBOT_SPEECH_ANSWER_STORAGE_KEY,
      enabled ? "true" : "false",
    );
  });
}

function readChatbotSpeechVoicePreference() {
  if (typeof window === "undefined") {
    return CHATBOT_TTS_DEFAULT_VOICE;
  }

  return (
    window.localStorage.getItem(CHATBOT_SPEECH_VOICE_STORAGE_KEY) ||
    CHATBOT_TTS_DEFAULT_VOICE
  );
}

function writeChatbotSpeechVoicePreference(voice: string) {
  if (typeof window === "undefined") {
    return;
  }

  schedulePreferenceWrite(() => {
    window.localStorage.setItem(CHATBOT_SPEECH_VOICE_STORAGE_KEY, voice);
  });
}

function readChatbotSpeechVolumePreference() {
  if (typeof window === "undefined") {
    return CHATBOT_TTS_DEFAULT_VOLUME;
  }

  const storedRawValue = window.localStorage.getItem(
    CHATBOT_SPEECH_VOLUME_STORAGE_KEY,
  );
  if (storedRawValue === null) {
    return CHATBOT_TTS_DEFAULT_VOLUME;
  }

  const storedValue = Number(storedRawValue);
  if (Number.isNaN(storedValue)) {
    return CHATBOT_TTS_DEFAULT_VOLUME;
  }

  return Math.min(1, Math.max(0, storedValue));
}

function writeChatbotSpeechVolumePreference(volume: number) {
  if (typeof window === "undefined") {
    return;
  }

  schedulePreferenceWrite(() => {
    window.localStorage.setItem(
      CHATBOT_SPEECH_VOLUME_STORAGE_KEY,
      String(Math.min(1, Math.max(0, volume))),
    );
  });
}

const toSignupModal = (step: SignupStep): ActiveModal => {
  if (step === 2) return "signup_step2";
  if (step === 3) return "signup_step3";
  return "signup_step1";
};

function normalizeInfoModalPayload(
  payload?: InfoModalPayload,
): InfoModalPayload | null {
  const weatherLocationName = payload?.weatherLocationName?.trim() || null;
  const weatherResolvedLocation = payload?.weatherResolvedLocation ?? null;
  const weatherHideSearch = Boolean(payload?.weatherHideSearch);
  const weatherSelectedDateKey =
    payload?.weatherSelectedDateKey?.trim() || null;

  if (!weatherLocationName && !weatherResolvedLocation) {
    return null;
  }

  return {
    weatherLocationName,
    weatherResolvedLocation,
    weatherHideSearch,
    weatherSelectedDateKey,
  };
}

function isSameInfoModalPayload(
  current: InfoModalPayload | null,
  next: InfoModalPayload | null,
) {
  return (
    (current?.weatherLocationName ?? null) ===
      (next?.weatherLocationName ?? null) &&
    (current?.weatherResolvedLocation?.latitude ?? null) ===
      (next?.weatherResolvedLocation?.latitude ?? null) &&
    (current?.weatherResolvedLocation?.longitude ?? null) ===
      (next?.weatherResolvedLocation?.longitude ?? null) &&
    (current?.weatherHideSearch ?? false) ===
      (next?.weatherHideSearch ?? false) &&
    (current?.weatherSelectedDateKey ?? null) ===
      (next?.weatherSelectedDateKey ?? null)
  );
}

export const useUiStore = create<UiState>((set, get) => ({
  activeModal: "none",
  infoModal: initialInfoModal,
  voiceModeEnabled: false,
  voiceWakeStandbyActive: false,
  clientPreferencesHydrated: false,
  speechAnswerEnabled: false,
  chatbotSpeechVoice: CHATBOT_TTS_DEFAULT_VOICE,
  chatbotSpeechVolume: CHATBOT_TTS_DEFAULT_VOLUME,
  speechAnswerPreviewRequestId: 0,
  chatbotPanelOpen: false,
  chatbotDockedToNav: true,
  chatbotUndockRequest: null,
  onboardingModalOpen: false,
  onboardingModalView: "survey",
  selectedDateIso: null,
  selectedDateTimeIso: null,
  selectedPipelineRunId: null,
  pendingIssueFocus: null,
  pendingSubIssueFocus: null,
  pendingCountryFocus: null,
  pendingMapLocationFocus: null,
  pendingMapDisplayMode: null,
  globeResetRequestId: 0,
  currentTimeFocusRequestId: 0,
  personaPreferenceVersion: 0,
  mapDisplayMode: "globe",
  issuePanelVisible: false,
  rightPanel: initialRightPanel,
  rightPanelScrollRequest: null,
  mapViewContext: initialMapViewContext,
  setActiveModal: (modal) => set({ activeModal: modal }),
  setVoiceModeEnabled: (enabled) => {
    writeVoiceWakeStandbyPreference(enabled);
    set(
      enabled
        ? { voiceModeEnabled: true }
        : { voiceModeEnabled: false, voiceWakeStandbyActive: false },
    );
  },
  setVoiceWakeStandbyActive: (active) =>
    set({ voiceWakeStandbyActive: active }),
  setSpeechAnswerEnabled: (enabled) => {
    writeSpeechAnswerPreference(enabled);
    set({ speechAnswerEnabled: enabled });
  },
  setChatbotSpeechVoice: (voice) => {
    writeChatbotSpeechVoicePreference(voice);
    set({ chatbotSpeechVoice: voice });
  },
  setChatbotSpeechVolume: (volume) => {
    const normalizedVolume = Math.min(1, Math.max(0, volume));
    writeChatbotSpeechVolumePreference(normalizedVolume);
    set({ chatbotSpeechVolume: normalizedVolume });
  },
  hydrateClientPreferences: () =>
    set({
      clientPreferencesHydrated: true,
      voiceModeEnabled: readVoiceWakeStandbyPreference(),
      speechAnswerEnabled: readSpeechAnswerPreference(),
      chatbotSpeechVoice: readChatbotSpeechVoicePreference(),
      chatbotSpeechVolume: readChatbotSpeechVolumePreference(),
    }),
  requestSpeechAnswerPreview: () =>
    set((state) => ({
      speechAnswerPreviewRequestId: state.speechAnswerPreviewRequestId + 1,
    })),
  setChatbotPanelOpen: (open) => set({ chatbotPanelOpen: open }),
  setChatbotDockedToNav: (docked) => set({ chatbotDockedToNav: docked }),
  requestChatbotUndock: (payload) =>
    set((state) => ({
      chatbotDockedToNav: false,
      chatbotPanelOpen: Boolean(payload.open),
      chatbotUndockRequest: {
        dragging: Boolean(payload.dragging),
        id: (state.chatbotUndockRequest?.id ?? 0) + 1,
        open: Boolean(payload.open),
        x: payload.x,
        y: payload.y,
      },
    })),
  openOnboardingModal: (view = "survey") => {
    blurActiveElementBeforeModalOpen();
    set({ onboardingModalOpen: true, onboardingModalView: view });
  },
  closeOnboardingModal: () =>
    set({ onboardingModalOpen: false, onboardingModalView: "survey" }),
  setSelectedDateIso: (dateIso) => set({ selectedDateIso: dateIso }),
  setSelectedDateTimeIso: (dateTimeIso) =>
    set({ selectedDateTimeIso: dateTimeIso }),
  setSelectedPipelineRunId: (pipelineRunId) =>
    set({ selectedPipelineRunId: pipelineRunId }),
  toggleChatbotPanel: () =>
    set((state) => ({
      chatbotPanelOpen: !state.chatbotPanelOpen,
    })),
  closeModal: () => set({ activeModal: "none" }),
  openInfoModal: (type, payload) => {
    blurActiveElementBeforeModalOpen();
    set((state) => {
      const normalizedPayload = normalizeInfoModalPayload(payload);

      if (
        state.infoModal.open &&
        state.infoModal.type === type &&
        isSameInfoModalPayload(state.infoModal.payload, normalizedPayload)
      ) {
        return state;
      }
      return {
        infoModal: {
          open: true,
          type,
          payload: normalizedPayload,
        },
      };
    });
  },
  closeInfoModal: () =>
    set((state) => {
      if (!state.infoModal.open && state.infoModal.type === null) {
        return state;
      }
      return {
        infoModal: initialInfoModal,
      };
    }),
  requestCountryFocus: (payload) =>
    set({
      pendingMapDisplayMode: "globe",
      pendingCountryFocus: payload,
    }),
  clearPendingCountryFocus: () =>
    set((state) => {
      if (state.pendingCountryFocus === null) {
        return state;
      }
      return {
        pendingCountryFocus: null,
      };
    }),
  requestIssueFocus: (payload) =>
    set({
      pendingMapDisplayMode: "globe",
      pendingIssueFocus: payload,
    }),
  clearPendingIssueFocus: () =>
    set((state) => {
      if (state.pendingIssueFocus === null) {
        return state;
      }
      return {
        pendingIssueFocus: null,
      };
    }),
  requestSubIssueFocus: (payload) =>
    set({
      pendingMapDisplayMode: "globe",
      pendingSubIssueFocus: payload,
    }),
  clearPendingSubIssueFocus: () =>
    set((state) => {
      if (state.pendingSubIssueFocus === null) {
        return state;
      }
      return {
        pendingSubIssueFocus: null,
      };
    }),
  requestMapLocationFocus: (payload) =>
    set({
      pendingMapLocationFocus: payload,
    }),
  clearPendingMapLocationFocus: () =>
    set((state) => {
      if (state.pendingMapLocationFocus === null) {
        return state;
      }
      return {
        pendingMapLocationFocus: null,
      };
    }),
  requestMapDisplayMode: (mode) =>
    set({
      pendingMapDisplayMode: mode,
    }),
  clearPendingMapDisplayMode: () =>
    set((state) => {
      if (state.pendingMapDisplayMode === null) {
        return state;
      }
      return {
        pendingMapDisplayMode: null,
      };
    }),
  requestGlobeReset: () =>
    set((state) => ({
      globeResetRequestId: state.globeResetRequestId + 1,
      pendingMapDisplayMode: "globe",
    })),
  requestCurrentTimeFocus: () =>
    set((state) => ({
      currentTimeFocusRequestId: state.currentTimeFocusRequestId + 1,
    })),
  notifyPersonaPreferenceChanged: () =>
    set((state) => ({
      personaPreferenceVersion: state.personaPreferenceVersion + 1,
    })),
  setMapDisplayMode: (mode) =>
    set((state) => {
      if (state.mapDisplayMode === mode) {
        return state;
      }

      return {
        mapDisplayMode: mode,
      };
    }),
  setIssuePanelVisible: (visible) =>
    set((state) => {
      if (state.issuePanelVisible === visible) {
        return state;
      }

      return { issuePanelVisible: visible };
    }),
  openLoginModal: () => {
    blurActiveElementBeforeModalOpen();
    set({ activeModal: "login" });
  },
  openMyPageModal: () => {
    blurActiveElementBeforeModalOpen();
    set({ activeModal: "mypage" });
  },
  openSignupStepModal: (step) => {
    blurActiveElementBeforeModalOpen();
    set({ activeModal: toSignupModal(step) });
  },
  setRightPanelCountry: (countryId) =>
    set((state) => {
      if (state.rightPanel.countryId === countryId && !state.rightPanel.open)
        return state;
      return {
        rightPanel: {
          ...state.rightPanel,
          open: false,
          countryId,
          issueId: null,
          subIssueId: null,
          mode: "issue",
        },
      };
    }),
  openIssueRightPanel: ({ countryId, issueId }) =>
    set((state) => {
      const current = state.rightPanel;
      if (
        current.open &&
        current.countryId === countryId &&
        current.issueId === issueId &&
        current.subIssueId === null &&
        current.mode === "issue"
      ) {
        return state;
      }
      return {
        rightPanel: {
          open: true,
          countryId,
          issueId,
          subIssueId: null,
          mode: "issue",
        },
      };
    }),
  openSubIssueRightPanel: ({ countryId, issueId, subIssueId }) =>
    set((state) => {
      const current = state.rightPanel;
      if (
        current.open &&
        current.countryId === countryId &&
        current.issueId === issueId &&
        current.subIssueId === subIssueId &&
        current.mode === "subissue"
      ) {
        return state;
      }
      return {
        rightPanel: {
          open: true,
          countryId,
          issueId,
          subIssueId,
          mode: "subissue",
        },
      };
    }),
  closeRightPanel: () =>
    set((state) => {
      if (
        !state.rightPanel.open &&
        state.rightPanel.issueId === null &&
        state.rightPanel.subIssueId === null
      ) {
        return state;
      }
      return {
        rightPanel: {
          ...state.rightPanel,
          open: false,
          issueId: null,
          subIssueId: null,
          mode: "issue",
        },
      };
    }),
  requestRightPanelScroll: (target) =>
    set((state) => ({
      rightPanelScrollRequest: {
        id: (state.rightPanelScrollRequest?.id ?? 0) + 1,
        target,
      },
    })),
  setMapViewContext: (payload) => {
    if (isSameMapViewContext(get().mapViewContext, payload)) {
      return;
    }

    set({
      mapViewContext: payload,
    });
  },
}));

export const isSignupModalActive = (modal: ActiveModal) =>
  modal === "signup_step1" ||
  modal === "signup_step2" ||
  modal === "signup_step3";
