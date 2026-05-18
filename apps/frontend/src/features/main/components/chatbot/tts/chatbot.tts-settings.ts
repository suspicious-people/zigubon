export type ChatbotTtsVoiceOption = {
  id: string;
  label: string;
  description: string;
};

export const CHATBOT_TTS_DEFAULT_VOICE = "voice_1";
export const CHATBOT_TTS_DEFAULT_VOLUME = 1;

export const CHATBOT_TTS_VOICE_OPTIONS: ChatbotTtsVoiceOption[] = [
  {
    id: "voice_1",
    label:
      process.env.NEXT_PUBLIC_CHATBOT_TTS_VOICE_1_LABEL ??
      "발랄하고 친절한 목소리",
    description:
      process.env.NEXT_PUBLIC_CHATBOT_TTS_VOICE_1_DESCRIPTION ??
      "가볍고 다정하게 안내해줘요",
  },
  {
    id: "voice_2",
    label:
      process.env.NEXT_PUBLIC_CHATBOT_TTS_VOICE_2_LABEL ?? "아나운서 목소리",
    description:
      process.env.NEXT_PUBLIC_CHATBOT_TTS_VOICE_2_DESCRIPTION ??
      "뉴스처럼 또렷하고 안정적으로 읽어줘요",
  },
  {
    id: "voice_3",
    label:
      process.env.NEXT_PUBLIC_CHATBOT_TTS_VOICE_3_LABEL ?? "따뜻한 보니 목소리",
    description:
      process.env.NEXT_PUBLIC_CHATBOT_TTS_VOICE_3_DESCRIPTION ??
      "부드럽고 다정하게 안내하는 한국어 여성 음성",
  },
];
