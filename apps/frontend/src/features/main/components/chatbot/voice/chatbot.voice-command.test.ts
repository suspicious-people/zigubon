import { describe, expect, it } from "vitest";
import {
  isVoiceCloseCommand,
  isVoiceWakeCommand,
  normalizeVoiceChatTranscript,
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

  it("하이 빅스비도 보니 호출어로 처리한다", () => {
    const wakeCommand = normalizeVoiceCommand("하이 빅스비");

    expect(isVoiceWakeCommand(wakeCommand)).toBe(true);
    expect(isVoiceCloseCommand(wakeCommand)).toBe(false);
    expect(
      toVoiceCommandDisplayTranscript("하이 빅스비", {
        isStandbyMode: true,
      }),
    ).toBe("하이 보니");
  });

  it("바이오니아 음성 오인식은 바이 보니 종료 명령으로 처리한다", () => {
    const closeCommand = normalizeVoiceCommand("바이오니아");

    expect(isVoiceCloseCommand(closeCommand)).toBe(true);
    expect(isVoiceWakeCommand(closeCommand)).toBe(false);
    expect(
      toVoiceCommandDisplayTranscript("바이오니아", {
        isStandbyMode: false,
      }),
    ).toBe("바이 보니");
  });

  it("음성 transcript의 이수는 이슈 요청 문맥에서 이슈로 보정한다", () => {
    expect(normalizeVoiceChatTranscript("사우디의 이수 알려 줘")).toBe(
      "사우디의 이슈 알려 줘",
    );
    expect(normalizeVoiceChatTranscript("사우디 이수 2번 보여줘")).toBe(
      "사우디 이슈 2번 보여줘",
    );
  });

  it("국가명 문맥의 인수 오인식은 이슈로 보정한다", () => {
    const countryAliases = ["대한민국", "한국", "KOR"];

    expect(
      normalizeVoiceChatTranscript("한국 인수", {
        countryAliases,
      }),
    ).toBe("한국 이슈");
    expect(
      toVoiceCommandDisplayTranscript("대한민국 인수 보여 줘", {
        countryAliases,
        isStandbyMode: false,
      }),
    ).toBe("대한민국 이슈 보여 줘");
  });

  it("음성 패널 표시에서도 이수는 이슈 요청 문맥에서 이슈로 보정한다", () => {
    expect(
      toVoiceCommandDisplayTranscript("5번 이수 설명해 줘", {
        isStandbyMode: false,
      }),
    ).toBe("5번 이슈 설명해 줘");
  });

  it("이수역처럼 이슈 요청이 아닌 단어는 보정하지 않는다", () => {
    expect(normalizeVoiceChatTranscript("이수역 날씨 알려 줘")).toBe(
      "이수역 날씨 알려 줘",
    );
  });

  it("나라명과 이슈 번호 앞문맥이 있는 이수역은 이슈 요약으로 보정한다", () => {
    expect(
      normalizeVoiceChatTranscript("일본 2번 이수역 해 줘", {
        countryAliases: ["일본", "JPN"],
      }),
    ).toBe("일본 2번 이슈 요약 해 줘");
  });

  it("나라명만 있고 이슈 번호가 없으면 이수역을 보정하지 않는다", () => {
    expect(
      normalizeVoiceChatTranscript("한국 이수역 날씨 알려 줘", {
        countryAliases: ["대한민국", "한국"],
      }),
    ).toBe("한국 이수역 날씨 알려 줘");
  });

  it("이슈 문맥의 연락해 음성 오인식은 요약해로 보정한다", () => {
    expect(normalizeVoiceChatTranscript("이번 이슈 연락해 주면 안 돼")).toBe(
      "이번 이슈 요약해 주면 안 돼",
    );
  });
});
