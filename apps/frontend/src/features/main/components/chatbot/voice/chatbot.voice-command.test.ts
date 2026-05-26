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

  it("보니야 단독 호출은 보니 호출어로 처리한다", () => {
    const wakeCommand = normalizeVoiceCommand("보니야");

    expect(isVoiceWakeCommand(wakeCommand)).toBe(true);
    expect(isVoiceCloseCommand(wakeCommand)).toBe(false);
    expect(
      toVoiceCommandDisplayTranscript("보니야", {
        isStandbyMode: true,
      }),
    ).toBe("하이 보니");
  });

  it("듣기 모드의 보니야 단독 발화는 하이 보니로 표시하지 않는다", () => {
    expect(
      toVoiceCommandDisplayTranscript("보니야", {
        isStandbyMode: false,
      }),
    ).toBe("보니야");
  });

  it("듣기 모드에서 보니야로 시작하는 명령은 하이 보니로 바꾸지 않는다", () => {
    const command = normalizeVoiceCommand("보니야 일본 이슈 알려줘");

    expect(isVoiceWakeCommand(command)).toBe(false);
    expect(isVoiceCloseCommand(command)).toBe(false);
    expect(
      toVoiceCommandDisplayTranscript("보니야 일본 이슈 알려줘", {
        isStandbyMode: false,
      }),
    ).toBe("보니야 일본 이슈 알려줘");
  });

  it("언니야 단독 호출은 보니 호출어로 처리한다", () => {
    const wakeCommand = normalizeVoiceCommand("언니야");

    expect(isVoiceWakeCommand(wakeCommand)).toBe(true);
    expect(isVoiceCloseCommand(wakeCommand)).toBe(false);
    expect(
      toVoiceCommandDisplayTranscript("언니야", {
        isStandbyMode: true,
      }),
    ).toBe("하이 보니");
  });

  it("듣기 모드에서 언니야로 시작하는 명령은 보니야 명령으로 보정한다", () => {
    const command = normalizeVoiceCommand("언니야 일본어로 가자");

    expect(isVoiceWakeCommand(command)).toBe(false);
    expect(isVoiceCloseCommand(command)).toBe(false);
    expect(normalizeVoiceChatTranscript("언니야 일본어로 가자")).toBe(
      "보니야 일본어로 가자",
    );
    expect(
      toVoiceCommandDisplayTranscript("언니야 일본어로 가자", {
        isStandbyMode: false,
      }),
    ).toBe("보니야 일본어로 가자");
  });

  it.each([
    ["폰이야", "보니야"],
    ["보니와 관련 영상 보여 줘", "보니야 관련 영상 보여 줘"],
    ["폰이 한국 보고 싶어", "보니야 한국 보고 싶어"],
    ["아로니아 한 곡 보여 줘", "보니야 한국 보여 줘"],
    ["전이 한곡 보여 줘", "보니야 한국 보여 줘"],
    ["소니 한국 보여 줘", "보니야 한국 보여 줘"],
    ["보디아 한국 보여 줘", "보니야 한국 보여 줘"],
  ])("보니야/한국 음성 오인식은 표시 문구도 보정한다: %s", (input, output) => {
    expect(normalizeVoiceChatTranscript(input)).toBe(output);
    expect(
      toVoiceCommandDisplayTranscript(input, {
        isStandbyMode: false,
      }),
    ).toBe(output);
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

  it("국가 문맥이 없으면 1분 음성 오인식은 일본으로 표시한다", () => {
    expect(normalizeVoiceChatTranscript("1분 이슈 보여줘")).toBe(
      "일본 이슈 보여줘",
    );
    expect(
      toVoiceCommandDisplayTranscript("1분 이슈 보여줘", {
        isStandbyMode: false,
      }),
    ).toBe("일본 이슈 보여줘");
  });

  it("국가 문맥이 있으면 1분 음성 오인식은 일번으로 표시한다", () => {
    expect(
      normalizeVoiceChatTranscript("1분 이슈 보여줘", {
        hasCountryContext: true,
      }),
    ).toBe("일번 이슈 보여줘");
    expect(
      toVoiceCommandDisplayTranscript("1분 이슈 보여줘", {
        hasCountryContext: true,
        isStandbyMode: false,
      }),
    ).toBe("일번 이슈 보여줘");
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

  it.each([["내일 아침 예약 알려 줘"], ["내일 아침 요약 알려 줘"]])(
    "내일 아침 오인식은 내 맞춤 요약으로 보정한다: %s",
    (input) => {
      expect(normalizeVoiceChatTranscript(input)).toBe("내 맞춤 요약 알려 줘");
    },
  );
});
