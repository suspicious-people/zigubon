import { requestBackend } from "@/lib/api-client";
import type { ApiResponse } from "@/types/api";
import type { ChatbotTtsVoiceOption } from "@/features/main/components/chatbot/tts/chatbot.tts-settings";

type TtsVoiceOptionApiItem = {
  voiceKey: string;
  displayNameKo: string;
  descriptionKo?: string | null;
  defaultVoice: boolean;
};

type TtsVoiceSettingsApiResponse = {
  voices: TtsVoiceOptionApiItem[];
  selectedVoiceKey?: string | null;
};

export type ChatbotTtsVoiceSettings = {
  voices: ChatbotTtsVoiceOption[];
  selectedVoiceKey: string | null;
};

function toVoiceSettings(
  payload: TtsVoiceSettingsApiResponse,
): ChatbotTtsVoiceSettings {
  return {
    voices: payload.voices.map((voice) => ({
      id: voice.voiceKey,
      label: voice.displayNameKo,
      description: voice.descriptionKo ?? "",
    })),
    selectedVoiceKey: payload.selectedVoiceKey ?? null,
  };
}

export async function fetchChatbotTtsVoiceSettings(): Promise<ChatbotTtsVoiceSettings> {
  const response =
    await requestBackend<ApiResponse<TtsVoiceSettingsApiResponse>>(
      "/api/ai/tts/voices",
    );

  if (!response.success || !response.data) {
    throw new Error(
      response.error?.message ?? "음성 설정을 불러오지 못했습니다.",
    );
  }

  return toVoiceSettings(response.data);
}

export async function updateChatbotTtsVoicePreference(
  voiceKey: string,
): Promise<ChatbotTtsVoiceSettings> {
  const response = await requestBackend<
    ApiResponse<TtsVoiceSettingsApiResponse>
  >("/api/ai/tts/voice-preference", {
    method: "POST",
    body: JSON.stringify({ voiceKey }),
  });

  if (!response.success || !response.data) {
    throw new Error(
      response.error?.message ?? "음성 설정을 저장하지 못했습니다.",
    );
  }

  return toVoiceSettings(response.data);
}
