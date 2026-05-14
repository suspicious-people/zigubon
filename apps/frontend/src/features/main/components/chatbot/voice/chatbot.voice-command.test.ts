import { describe, expect, it } from "vitest";
import {
  isVoiceCloseCommand,
  isVoiceWakeCommand,
  normalizeVoiceCommand,
  toVoiceCommandDisplayTranscript,
} from "@/features/main/components/chatbot/voice/chatbot.voice-command";

describe("voice command aliases", () => {
  it("호출 대기 상태의 아이보리는 하이 보니로 표시한다", () => {
    expect(
      toVoiceCommandDisplayTranscript("아이보리", {
        isStandbyMode: true,
      }),
    ).toBe("하이 보니");
  });

  it("듣기 모드 상태의 아이보리는 바이 보니로 표시한다", () => {
    expect(
      toVoiceCommandDisplayTranscript("아이보리", {
        isStandbyMode: false,
      }),
    ).toBe("바이 보니");
  });

  it("하이 보니와 바이 보니를 서로 다른 명령으로 유지한다", () => {
    const wakeCommand = normalizeVoiceCommand("하이 보니");
    const closeCommand = normalizeVoiceCommand("바이 보니");

    expect(isVoiceWakeCommand(wakeCommand)).toBe(true);
    expect(isVoiceCloseCommand(wakeCommand)).toBe(false);
    expect(isVoiceCloseCommand(closeCommand)).toBe(true);
    expect(isVoiceWakeCommand(closeCommand)).toBe(false);
  });
});
