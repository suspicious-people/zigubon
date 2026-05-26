import { describe, expect, it } from "vitest";
import {
  buildIssueOpenReply,
  buildModalReply,
} from "@/features/main/components/chatbot/core/chatbot.logic";
import { detectChatIntent } from "@/features/main/components/chatbot/intent/chatbot.intent";
import { normalizeVoiceChatTranscript } from "@/features/main/components/chatbot/voice/chatbot.voice-command";
import type {
  CountryCatalogItem,
  DetectChatIntentOptions,
} from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import type { IssueData } from "@/features/main/components/globe.types";

function issue(id: string, title: string): IssueData {
  return {
    id,
    summary: `${title} 요약`,
    title,
    subIssues: [
      {
        detail: `${title} 하위 이슈 상세`,
        id: `${id}-sub-1`,
        title: `${title} 하위 이슈`,
      },
    ],
  };
}

const sauIssues = [
  issue("sau-1", "유가 급등 압력"),
  issue("sau-2", "리야드 교통망 확장"),
  issue("sau-3", "네옴 투자 조정"),
  issue("sau-4", "홍해 관광 개발"),
  issue("sau-5", "전력 수요 증가"),
  issue("sau-6", "사우디 공실 부동산 규제"),
  issue("sau-7", "수소 산업 투자 확대"),
  issue("sau-8", "관광 비자 정책 개편"),
];

const jpnIssues = [
  issue("jpn-1", "일본 '조종 인형' 범죄 조직"),
  issue("jpn-2", "아우디 신형 Q9 공개"),
  issue("jpn-3", "특수사기 이용 카드 절도범"),
];

const korIssues = [
  issue("kor-1", "구제역 무고 고소 기각"),
  issue("kor-2", "서울 31도 한여름 더위"),
];

const usaIssues = [
  issue("usa-1", "연준 금리 동결"),
  issue("usa-2", "빅테크 AI 투자 확대"),
];

const countryCatalog: CountryCatalogItem[] = [
  {
    aliases: ["사우디아라비아", "사우디아", "사우디", "SAU", "Saudi"],
    countryId: "SAU",
    countryName: "사우디아라비아",
    issues: sauIssues,
  },
  {
    aliases: ["일본", "JPN", "Japan"],
    countryId: "JPN",
    countryName: "일본",
    issues: jpnIssues,
  },
  {
    aliases: ["대한민국", "한국", "KOR", "Korea"],
    countryId: "KOR",
    countryName: "대한민국",
    issues: korIssues,
  },
  {
    aliases: ["미국", "USA", "US", "America"],
    countryId: "USA",
    countryName: "미국",
    issues: usaIssues,
  },
];

const countryCatalogById = new Map(
  countryCatalog.map((country) => [country.countryId, country] as const),
);

function createOptions(
  overrides: Partial<DetectChatIntentOptions> = {},
): DetectChatIntentOptions {
  return {
    countryCatalog,
    countryCatalogById,
    ...overrides,
  };
}

describe("detectChatIntent", () => {
  it("명령어 목록 응답은 도움말 카드 분류를 모두 제공한다", () => {
    const reply = buildModalReply({
      rawInput: "너 뭐잘해",
      type: "CAPABILITY_HELP",
    });

    expect(reply.exampleCards?.map((card) => card.title)).toEqual([
      "화면 조작",
      "국가별 이슈",
      "맞춤 이슈",
      "날씨",
      "음성 호출",
    ]);
  });

  it("이슈 열기 답변은 요약을 중복 출력하지 않고 다음 선택지만 안내한다", () => {
    const reply = buildIssueOpenReply(countryCatalog[2]!, korIssues[1]!, 2);

    expect(reply.text).toContain(
      '대한민국의 두번째 이슈는 "서울 31도 한여름 더위"입니다.',
    );
    expect(reply.actions?.map((action) => action.label)).toEqual([
      "대한민국 두번째 이슈 요약해줘",
      "대한민국 두번째 이슈 배경 알려줘",
      "대한민국 두번째 이슈 관련 영상 보여줘",
      "각국의 반응 보기",
    ]);
    expect(reply.actions?.[3]).toMatchObject({
      inputText: "각국의 반응 보기",
    });
    expect(reply.text).not.toContain("서울 31도 한여름 더위 요약");
  });

  it("추가된 국가도 이슈 반응 요청 대상 국가로 인식한다", () => {
    const intent = detectChatIntent(
      "대한민국 2번 이슈 칠레 반응 보기",
      createOptions(),
    );

    expect(intent).toMatchObject({
      type: "ISSUE_QA",
      qaMode: "perspective",
      targetCountryCode: "CHL",
      targetCountryName: "칠레",
    });
  });

  it("현재 이슈가 선택된 상태의 각국 반응 보기는 이슈 Q&A 안내로 분류한다", () => {
    const intent = detectChatIntent(
      "각국의 반응 보기",
      createOptions({
        activeCountryId: "KOR",
        context: {
          selectedCountry: {
            countryId: "KOR",
          },
          selectedIssue: {
            issueId: "kor-2",
          },
        },
      }),
    );

    expect(intent).toMatchObject({
      type: "ISSUE_QA",
      country: countryCatalog[2],
      issue: korIssues[1],
      qaMode: "perspective-guide",
    });
  });

  it("현재 이슈가 선택된 상태의 지원 국가 보기는 이슈 반응 지원 국가 안내로 분류한다", () => {
    const intent = detectChatIntent(
      "지원 국가 보기",
      createOptions({
        activeCountryId: "KOR",
        context: {
          selectedCountry: {
            countryId: "KOR",
          },
          selectedIssue: {
            issueId: "kor-2",
          },
        },
      }),
    );

    expect(intent).toMatchObject({
      type: "ISSUE_QA",
      country: countryCatalog[2],
      issue: korIssues[1],
      qaMode: "perspective-guide",
    });
  });

  it("국가와 이슈 번호가 있는 지원 국가 보기 명령도 이슈 Q&A로 분류한다", () => {
    const intent = detectChatIntent(
      "대한민국 두번째 이슈 지원 국가 보기",
      createOptions(),
    );

    expect(intent).toMatchObject({
      type: "ISSUE_QA",
      country: countryCatalog[2],
      issue: korIssues[1],
      issueNumber: 2,
      qaMode: "perspective-guide",
    });
  });

  it("챗봇 능력 질문은 명령어 도움말로 분류한다", () => {
    const intent = detectChatIntent("너 뭐잘해", createOptions());

    expect(intent.type).toBe("CAPABILITY_HELP");
  });

  it.each([["뭐 해?"], ["뭐하고 있어"], ["보니 지금 뭐 하는 중이야?"]])(
    "보니 상태 질문은 상태 답변으로 분류한다: %s",
    (input) => {
      const intent = detectChatIntent(input, createOptions());
      const reply = buildModalReply(intent);

      expect(intent.type).toBe("BOT_STATUS");
      expect(reply.text).toContain("질문을 기다리고 있어요");
      expect(reply.text).toContain("도와드릴 수 있어요");
      expect(reply.actions?.map((action) => action.label)).toEqual([
        "일본 이슈 보기",
        "서울 날씨 보기",
        "사용법 보기",
      ]);
    },
  );

  it("다른 기능을 묻는 후속 질문은 사용 가능 기능 안내로 분류한다", () => {
    const intent = detectChatIntent("다른 건 뭐 있어", createOptions());

    expect(intent.type).toBe("CAPABILITY_HELP");
  });

  it("현재 이슈가 선택된 상황에서도 다른 기능 질문은 이슈 Q&A가 아니라 기능 안내로 분류한다", () => {
    const intent = detectChatIntent(
      "다른 건 뭐 있어",
      createOptions({
        activeCountryId: "SAU",
        context: {
          selectedCountry: {
            countryId: "SAU",
          },
          selectedIssue: {
            issueId: "sau-6",
          },
        },
      }),
    );

    expect(intent.type).toBe("CAPABILITY_HELP");
  });

  it("시동어 응답의 예시 질문은 명령어 도움말로 분류한다", () => {
    const intent = detectChatIntent("여기에서 뭘 할 수 있어?", createOptions());

    expect(intent.type).toBe("CAPABILITY_HELP");
  });

  it.each([["하이"], ["하이 보니"], ["하이 빅스비"]])(
    "인사 응답은 사용 가능한 기능 카드를 함께 제공한다: %s",
    (input) => {
      const intent = detectChatIntent(input, createOptions());
      const reply = buildModalReply(intent);

      expect(reply.text).toContain("안녕하세요");
      expect(reply.text).toContain("도와드릴 수 있어요");
      expect(reply.exampleCards?.map((card) => card.title)).toEqual([
        "화면 조작",
        "국가별 이슈",
        "맞춤 이슈",
        "날씨",
        "음성 호출",
      ]);
    },
  );

  it.each([
    ["집사람은"],
    ["스터디 응답을 다시 하기"],
    ["개발자 김도연 씨"],
    ["1월 1일"],
    ["세금 계산기"],
    ["100원도 해 봐"],
    ["동전을 부를 수 있으면 여기"],
    ["내가 내가 돌려 줘야 되는데"],
    ["난 나보다 돈 버는 돈 잘 버는 사람 돼서 왔어"],
    ["헤이 시리"],
    ["오케이 구글"],
  ])("잡담성 음성 오인식 문장은 UNKNOWN으로 둔다: %s", (input) => {
    const intent = detectChatIntent(input, createOptions());

    expect(intent.type).toBe("UNKNOWN");
  });

  it.each([["헤이 시리"], ["오케이 구글"]])(
    "다른 음성비서 호출어는 이전 날씨 문맥에서도 날씨 follow-up으로 보지 않는다: %s",
    (input) => {
      const intent = detectChatIntent(
        input,
        createOptions({
          previousIntentType: "WEATHER",
          previousWeatherLocationName: "성남시 분당구",
        }),
      );

      expect(intent.type).toBe("UNKNOWN");
    },
  );

  it.each([
    ["드랍 더 비트"],
    ["웹소켓 SSL"],
    ["SSE구나"],
    ["이거는 그니까"],
    ["뭔 소린지"],
    ["그때가 진짜 늦은 거야 이러면서 팩트도 알려 주면"],
  ])(
    "이전 날씨 문맥이어도 날씨 단서 없는 음성 잡담은 지역 follow-up으로 보지 않는다: %s",
    (input) => {
      const intent = detectChatIntent(
        input,
        createOptions({
          previousIntentType: "WEATHER",
          previousWeatherLocationName: "성남시 분당구",
        }),
      );

      expect(intent.type).toBe("UNKNOWN");
    },
  );

  it("이전 날씨 문맥에서 짧은 지역 후속 표현은 날씨로 분류한다", () => {
    const intent = detectChatIntent(
      "서울은",
      createOptions({
        previousIntentType: "WEATHER",
        previousWeatherLocationName: "성남시 분당구",
      }),
    );

    expect(intent.type).toBe("WEATHER");
    if (intent.type !== "WEATHER") {
      return;
    }

    expect(intent.locationName).toBe("서울");
  });

  it.each([
    ["화면 조작을 더 설명해줘"],
    ["국가별 이슈를 어떻게 물어봐?"],
    ["맞춤 이슈는 어떻게 물어봐?"],
    ["날씨는 어떻게 물어봐?"],
    ["음성 호출은 어떻게 써?"],
  ])("카테고리별 명령어 보기 문장은 도움말로 분류한다: %s", (input) => {
    const intent = detectChatIntent(input, createOptions());

    expect(intent.type).toBe("CAPABILITY_HELP");
  });

  it.each([["날씨가 궁금해"], ["날씨 궁금해"], ["날씨 알려줘"]])(
    "지역 없는 날씨 요청은 일반 QA가 아니라 날씨 도우미로 분류한다: %s",
    (input) => {
      const intent = detectChatIntent(input, createOptions());
      const reply = buildModalReply(intent);

      expect(intent.type).toBe("WEATHER");
      if (intent.type !== "WEATHER") {
        return;
      }

      expect(intent.needsLocation).toBe(true);
      expect(reply.text).toContain("어느 지역의 날씨가 궁금한지");
    },
  );

  it.each([
    ["지구본으로 보여줘", "GLOBE_VIEW"],
    ["2D 지도로 바꿔줘", "MAP_VIEW"],
    ["현재 화면 설명해줘", "SCREEN_CONTEXT"],
    ["나에게 중요한 이슈 보여줘", "PERSONAL_ISSUE"],
    ["맞춤 이슈 설명해줘", "CAPABILITY_HELP"],
    ["서울 날씨 어때?", "WEATHER"],
    ["도쿄 내일 날씨 알려줘", "WEATHER"],
    ["뉴욕 비 와?", "WEATHER"],
    ["하이 보니", "CAPABILITY_HELP"],
    ["하이 빅스비", "CAPABILITY_HELP"],
    ["바이 보니", "CAPABILITY_HELP"],
    ["저녁메뉴 추천해줘", "DINNER_MENU"],
    ["음성모드 켜줘", "ENABLE_VOICE_MODE"],
    ["음성답변 켜줘", "ENABLE_SPEECH_ANSWER"],
    ["마이크 권한 확인해줘", "REQUEST_MICROPHONE_PERMISSION"],
  ])("도움말 카드 실행 문장을 기대 intent로 분류한다: %s", (input, type) => {
    const intent = detectChatIntent(input, createOptions());

    expect(intent.type).toBe(type);
  });

  it.each([
    ["미국 이슈 알려줘", "USA", "COUNTRY_ISSUE_LIST", null],
    ["일본 2시간 전 이슈 알려줘", "JPN", "COUNTRY_ISSUE_LIST", null],
    ["일본 2번 이슈 보여줘", "JPN", "COUNTRY_ISSUE_DETAIL", 2],
    ["대한민국 이슈 요약해줘", "KOR", "COUNTRY_ISSUE_LIST", null],
  ])(
    "국가별 이슈 카드 실행 문장을 기대 국가/순번으로 분류한다: %s",
    (input, countryId, type, issueNumber) => {
      const intent = detectChatIntent(input, createOptions());

      expect(intent.type).toBe(type);
      if (
        intent.type !== "COUNTRY_ISSUE_LIST" &&
        intent.type !== "COUNTRY_ISSUE_DETAIL"
      ) {
        return;
      }

      expect(intent.country?.countryId).toBe(countryId);
      if (intent.type === "COUNTRY_ISSUE_DETAIL") {
        expect(intent.issueNumber).toBe(issueNumber);
      }
    },
  );

  it("명시된 국가 이슈 순번을 제목 토큰 매칭보다 우선한다", () => {
    const intent = detectChatIntent(
      "사우디아 2번 이슈 보여 줘",
      createOptions(),
    );

    expect(intent.type).toBe("COUNTRY_ISSUE_DETAIL");
    if (intent.type !== "COUNTRY_ISSUE_DETAIL") {
      return;
    }

    expect(intent.country?.countryId).toBe("SAU");
    expect(intent.issueNumber).toBe(2);
    expect(intent.issue?.id).toBe("sau-2");
    expect(intent.issue?.id).not.toBe("sau-6");
    expect(intent.referenceType).toBe("number");
  });

  it("숫자 순위 표현은 제목 토큰 매칭보다 우선해 해당 순번 이슈로 분류한다", () => {
    const intent = detectChatIntent("일본 1위 이슈 보여줘", createOptions());

    expect(intent.type).toBe("COUNTRY_ISSUE_DETAIL");
    if (intent.type !== "COUNTRY_ISSUE_DETAIL") {
      return;
    }

    expect(intent.country?.countryId).toBe("JPN");
    expect(intent.issueNumber).toBe(1);
    expect(intent.issue?.id).toBe("jpn-1");
    expect(intent.issue?.id).not.toBe("jpn-3");
    expect(intent.referenceType).toBe("number");
  });

  it("한글 숫자 일번은 7번이 아니라 1번 이슈로 분류한다", () => {
    const intent = detectChatIntent("사우디의 일번 이슈", createOptions());

    expect(intent.type).toBe("COUNTRY_ISSUE_DETAIL");
    if (intent.type !== "COUNTRY_ISSUE_DETAIL") {
      return;
    }

    expect(intent.country?.countryId).toBe("SAU");
    expect(intent.issueNumber).toBe(1);
    expect(intent.issue?.id).toBe("sau-1");
    expect(intent.issue?.id).not.toBe("sau-6");
  });

  it("국가명과 이슈 요청만 있는 문장은 목록 조회로 분류한다", () => {
    const intent = detectChatIntent("사우디아 이슈 보여 줘", createOptions());

    expect(intent.type).toBe("COUNTRY_ISSUE_LIST");
    if (intent.type !== "COUNTRY_ISSUE_LIST") {
      return;
    }

    expect(intent.country?.countryId).toBe("SAU");
  });

  it("일본 이슈 보여줘는 제목 매칭 없이 일본 이슈 목록으로 분류한다", () => {
    const intent = detectChatIntent("일본 이슈 보여줘", createOptions());

    expect(intent.type).toBe("COUNTRY_ISSUE_LIST");
    if (intent.type !== "COUNTRY_ISSUE_LIST") {
      return;
    }

    expect(intent.country?.countryId).toBe("JPN");
  });

  it.each(["1분 이슈 보여줘", "일분 이슈 보여줘"])(
    "일본 음성 오인식 표현은 일본 이슈 목록으로 보정한다: %s",
    (input) => {
      const intent = detectChatIntent(
        normalizeVoiceChatTranscript(input),
        createOptions(),
      );

      expect(intent.type).toBe("COUNTRY_ISSUE_LIST");
      if (intent.type !== "COUNTRY_ISSUE_LIST") {
        return;
      }

      expect(intent.country?.countryId).toBe("JPN");
    },
  );

  it("국가 문맥이 없으면 문장 첫 일번 이슈 요청은 일본 이슈 목록으로 보정한다", () => {
    const intent = detectChatIntent(
      normalizeVoiceChatTranscript("일번 이슈 보여줘"),
      createOptions(),
    );

    expect(intent.type).toBe("COUNTRY_ISSUE_LIST");
    if (intent.type !== "COUNTRY_ISSUE_LIST") {
      return;
    }

    expect(intent.country?.countryId).toBe("JPN");
  });

  it("국가 문맥이 있으면 일번 이슈 요청은 해당 국가의 1번 이슈로 유지한다", () => {
    const intent = detectChatIntent(
      normalizeVoiceChatTranscript("1분 이슈 보여줘", {
        hasCountryContext: true,
      }),
      createOptions({
        activeCountryId: "KOR",
        context: {
          selectedCountry: {
            countryId: "KOR",
          },
        },
      }),
    );

    expect(intent.type).toBe("COUNTRY_ISSUE_DETAIL");
    if (intent.type !== "COUNTRY_ISSUE_DETAIL") {
      return;
    }

    expect(intent.country?.countryId).toBe("KOR");
    expect(intent.issueNumber).toBe(1);
    expect(intent.issue?.id).toBe("kor-1");
  });

  it("호출어와 완충어가 붙은 국가 이슈 요청은 제목 매칭보다 목록 조회를 우선한다", () => {
    const intent = detectChatIntent(
      normalizeVoiceChatTranscript("보니야 일본 이슈 좀 보여 줘"),
      createOptions(),
    );

    expect(intent.type).toBe("COUNTRY_ISSUE_LIST");
    if (intent.type !== "COUNTRY_ISSUE_LIST") {
      return;
    }

    expect(intent.country?.countryId).toBe("JPN");
  });

  it("호출어와 순번만 있는 이슈 요청은 보니야를 국가명으로 보지 않고 현재 국가 문맥을 사용한다", () => {
    const intent = detectChatIntent(
      normalizeVoiceChatTranscript("보니야 여덟 번째 이슈 보여 줘", {
        hasCountryContext: true,
      }),
      createOptions({
        activeCountryId: "SAU",
        context: {
          selectedCountry: {
            countryId: "SAU",
          },
        },
      }),
    );

    expect(intent.type).toBe("COUNTRY_ISSUE_DETAIL");
    if (intent.type !== "COUNTRY_ISSUE_DETAIL") {
      return;
    }

    expect(intent.country?.countryId).toBe("SAU");
    expect(intent.unsupportedCountryNames).toEqual([]);
    expect(intent.issueNumber).toBe(8);
    expect(intent.issue?.id).toBe("sau-8");
  });

  it("국가 이동 표현은 이슈 제목 토큰보다 국가 목록 열기를 우선한다", () => {
    const intent = detectChatIntent("일본으로가 볼래", createOptions());

    expect(intent.type).toBe("COUNTRY_ISSUE_LIST");
    if (intent.type !== "COUNTRY_ISSUE_LIST") {
      return;
    }

    expect(intent.country?.countryId).toBe("JPN");
  });

  it("언니야 호출어 오인식이 붙은 국가 이동 표현도 국가 목록 열기로 분류한다", () => {
    const intent = detectChatIntent(
      normalizeVoiceChatTranscript("언니야 일본어로 가자"),
      createOptions(),
    );

    expect(intent.type).toBe("COUNTRY_ISSUE_LIST");
    if (intent.type !== "COUNTRY_ISSUE_LIST") {
      return;
    }

    expect(intent.country?.countryId).toBe("JPN");
  });

  it("음성 보정된 이수 요청은 특정 이슈 제목이 아니라 국가 이슈 목록으로 분류한다", () => {
    const intent = detectChatIntent(
      normalizeVoiceChatTranscript("사우디의 이수 알려 줘"),
      createOptions(),
    );

    expect(intent.type).toBe("COUNTRY_ISSUE_LIST");
    if (intent.type !== "COUNTRY_ISSUE_LIST") {
      return;
    }

    expect(intent.country?.countryId).toBe("SAU");
  });

  it("현재 선택 이슈가 있어도 국가명이 있는 이수 음성 보정 요청은 국가 이슈 목록으로 분류한다", () => {
    const intent = detectChatIntent(
      normalizeVoiceChatTranscript("사우디의 이수 알려 줘"),
      createOptions({
        activeCountryId: "SAU",
        context: {
          selectedCountry: {
            countryId: "SAU",
          },
          selectedIssue: {
            issueId: "sau-6",
          },
        },
      }),
    );

    expect(intent.type).toBe("COUNTRY_ISSUE_LIST");
    if (intent.type !== "COUNTRY_ISSUE_LIST") {
      return;
    }

    expect(intent.country?.countryId).toBe("SAU");
  });

  it("현재 선택 이슈가 있으면 이수 요약 요청은 이슈 요약 요청으로 보정해 처리한다", () => {
    const intent = detectChatIntent(
      normalizeVoiceChatTranscript("이수 요약해줘"),
      createOptions({
        activeCountryId: "SAU",
        context: {
          selectedCountry: {
            countryId: "SAU",
          },
          selectedIssue: {
            issueId: "sau-6",
          },
        },
      }),
    );

    expect(intent.type).toBe("ISSUE_QA");
    if (intent.type !== "ISSUE_QA") {
      return;
    }

    expect(intent.country?.countryId).toBe("SAU");
    expect(intent.issue?.id).toBe("sau-6");
    expect(intent.qaMode).toBe("summary");
  });

  it("나라명과 번호가 있는 이수역 음성 보정 요청은 해당 국가 이슈 요약으로 분류한다", () => {
    const intent = detectChatIntent(
      normalizeVoiceChatTranscript("일본 2번 이수역 해 줘", {
        countryAliases: ["일본", "JPN"],
      }),
      createOptions(),
    );

    expect(intent.type).toBe("ISSUE_QA");
    if (intent.type !== "ISSUE_QA") {
      return;
    }

    expect(intent.country?.countryId).toBe("JPN");
    expect(intent.issueNumber).toBe(2);
    expect(intent.issue?.id).toBe("jpn-2");
    expect(intent.qaMode).toBe("summary");
  });

  it("현재 국가 문맥에서 이번 이슈 연락해 오인식은 2번 이슈 요약으로 분류한다", () => {
    const intent = detectChatIntent(
      normalizeVoiceChatTranscript("이번 이슈 연락해 주면 안 돼"),
      createOptions({
        activeCountryId: "JPN",
        context: {
          selectedCountry: {
            countryId: "JPN",
          },
        },
      }),
    );

    expect(intent.type).toBe("ISSUE_QA");
    if (intent.type !== "ISSUE_QA") {
      return;
    }

    expect(intent.country?.countryId).toBe("JPN");
    expect(intent.issueNumber).toBe(2);
    expect(intent.issue?.id).toBe("jpn-2");
    expect(intent.qaMode).toBe("summary");
  });

  it("현재 선택 이슈가 있으면 이슈 요약 부탁은 현재 이슈 Q&A로 분류한다", () => {
    const intent = detectChatIntent(
      "이슈 요약 부탁",
      createOptions({
        activeCountryId: "JPN",
        context: {
          selectedCountry: {
            countryId: "JPN",
          },
          selectedIssue: {
            issueId: "jpn-2",
          },
        },
      }),
    );

    expect(intent.type).toBe("ISSUE_QA");
    if (intent.type !== "ISSUE_QA") {
      return;
    }

    expect(intent.country?.countryId).toBe("JPN");
    expect(intent.issue?.id).toBe("jpn-2");
    expect(intent.qaMode).toBe("summary");
  });

  it("현재 선택 이슈가 있으면 배경 요청은 이슈 Q&A의 배경 루트로 분류한다", () => {
    const intent = detectChatIntent(
      "배경 알려줘",
      createOptions({
        activeCountryId: "JPN",
        context: {
          selectedCountry: {
            countryId: "JPN",
          },
          selectedIssue: {
            issueId: "jpn-2",
          },
        },
      }),
    );

    expect(intent.type).toBe("ISSUE_QA");
    if (intent.type !== "ISSUE_QA") {
      return;
    }

    expect(intent.country?.countryId).toBe("JPN");
    expect(intent.issue?.id).toBe("jpn-2");
    expect(intent.qaMode).toBe("background");
  });

  it.each([
    ["나한테 어떤 영향이 가?"],
    ["내 맞춤 요약 알려줘"],
    ["내 입장에서 알려줘"],
    ["내일 아침 예약 알려 줘"],
    ["내일 아침 요약 알려 줘"],
  ])(
    "현재 선택 이슈가 있으면 개인화 관점 요청을 현재 이슈 Q&A로 분류한다: %s",
    (input) => {
      const intent = detectChatIntent(
        input,
        createOptions({
          activeCountryId: "JPN",
          context: {
            selectedCountry: {
              countryId: "JPN",
            },
            selectedIssue: {
              issueId: "jpn-2",
            },
          },
        }),
      );

      expect(intent.type).toBe("ISSUE_QA");
      if (intent.type !== "ISSUE_QA") {
        return;
      }

      expect(intent.country?.countryId).toBe("JPN");
      expect(intent.issue?.id).toBe("jpn-2");
      expect(intent.qaMode).toBe("personalized");
    },
  );

  it("지금 보고 있는 이슈 표현은 보고있는을 국가명으로 오해하지 않는다", () => {
    const intent = detectChatIntent(
      "지금 보고 있는 이슈",
      createOptions({
        activeCountryId: "JPN",
        context: {
          selectedCountry: {
            countryId: "JPN",
          },
          selectedIssue: {
            issueId: "jpn-1",
          },
        },
      }),
    );

    expect(intent.type).toBe("ISSUE_QA");
    if (intent.type !== "ISSUE_QA") {
      return;
    }

    expect(intent.country?.countryId).toBe("JPN");
    expect(intent.issue?.id).toBe("jpn-1");
    expect(intent.qaMode).toBe("summary");
    expect(intent.requestedIssueName).toBeNull();
  });

  it("현재 이슈 문맥에서 특정 국가 반응 요청은 현재 이슈 QA로 유지하고 대상 국가를 분리한다", () => {
    const intent = detectChatIntent(
      "이 이슈를 미국에서는 어떻게 보는지 궁금해",
      createOptions({
        activeCountryId: "KOR",
        context: {
          selectedCountry: {
            countryId: "KOR",
          },
          selectedIssue: {
            issueId: "kor-2",
          },
        },
      }),
    );

    expect(intent.type).toBe("ISSUE_QA");
    if (intent.type !== "ISSUE_QA") {
      return;
    }

    expect(intent.country?.countryId).toBe("KOR");
    expect(intent.issue?.id).toBe("kor-2");
    expect(intent.qaMode).toBe("perspective");
    expect(intent.targetCountryCode).toBe("USA");
    expect(intent.targetCountryName).toBe("미국");
  });

  it("국가와 이슈 번호가 함께 있는 국가 반응 요청도 대상 국가를 따로 분리한다", () => {
    const intent = detectChatIntent(
      "대한민국 2번 이슈 미국에서는 어떻게 보는지 궁금해",
      createOptions(),
    );

    expect(intent.type).toBe("ISSUE_QA");
    if (intent.type !== "ISSUE_QA") {
      return;
    }

    expect(intent.country?.countryId).toBe("KOR");
    expect(intent.issueNumber).toBe(2);
    expect(intent.qaMode).toBe("perspective");
    expect(intent.targetCountryCode).toBe("USA");
  });

  it("현재 국가만 있으면 이슈 요약 부탁은 목록 재조회가 아니라 이슈 선택 요청으로 분류한다", () => {
    const intent = detectChatIntent(
      "이슈 요약 부탁",
      createOptions({
        activeCountryId: "JPN",
        context: {
          selectedCountry: {
            countryId: "JPN",
          },
        },
      }),
    );

    expect(intent.type).toBe("ISSUE_QA");
    if (intent.type !== "ISSUE_QA") {
      return;
    }

    expect(intent.country?.countryId).toBe("JPN");
    expect(intent.issue).toBeNull();
    expect(intent.issueNumber).toBeNull();
    expect(intent.qaMode).toBe("summary");
  });

  it("현재 국가 문맥에서 순번 설명 요청은 해당 순번 이슈 QA로 분류한다", () => {
    const intent = detectChatIntent(
      "2번이슈 설명해줘",
      createOptions({
        activeCountryId: "JPN",
        context: {
          selectedCountry: {
            countryId: "JPN",
          },
        },
      }),
    );

    expect(intent.type).toBe("ISSUE_QA");
    if (intent.type !== "ISSUE_QA") {
      return;
    }

    expect(intent.country?.countryId).toBe("JPN");
    expect(intent.issueNumber).toBe(2);
    expect(intent.issue?.id).toBe("jpn-2");
    expect(intent.qaMode).toBe("summary");
  });

  it("이건 무슨 이슈야 같은 지시어 질문은 현재 선택 이슈를 유지한다", () => {
    const intent = detectChatIntent(
      "이건 무슨 이슈야?",
      createOptions({
        activeCountryId: "SAU",
        context: {
          selectedCountry: {
            countryId: "SAU",
          },
          selectedIssue: {
            issueId: "sau-6",
          },
        },
      }),
    );

    expect(intent.type).toBe("ISSUE_QA");
    if (intent.type !== "ISSUE_QA") {
      return;
    }

    expect(intent.country?.countryId).toBe("SAU");
    expect(intent.issueNumber).toBe(6);
    expect(intent.issue?.id).toBe("sau-6");
    expect(intent.qaMode).toBe("summary");
  });

  it("영상 재생 요청은 확대 재생 intent로 분류하고 이번 영상은 2번으로 본다", () => {
    const intent = detectChatIntent("이번 영상 틀어 줘", createOptions());

    expect(intent.type).toBe("PLAY_RELATED_VIDEO");
    if (intent.type !== "PLAY_RELATED_VIDEO") {
      return;
    }

    expect(intent.playbackMode).toBe("modal");
    expect(intent.videoNumber).toBe(2);
  });

  it("번호 없는 영상 재생 요청은 재생 intent로 분류하고 기본 번호는 비워둔다", () => {
    const intent = detectChatIntent("영상 틀어줘", createOptions());

    expect(intent.type).toBe("PLAY_RELATED_VIDEO");
    if (intent.type !== "PLAY_RELATED_VIDEO") {
      return;
    }

    expect(intent.playbackMode).toBe("modal");
    expect(intent.videoNumber).toBeNull();
  });

  it("순번이 있는 영상 재생 요청은 해당 순번을 유지한다", () => {
    const intent = detectChatIntent("12번 영상 재생해줘", createOptions());

    expect(intent.type).toBe("PLAY_RELATED_VIDEO");
    if (intent.type !== "PLAY_RELATED_VIDEO") {
      return;
    }

    expect(intent.playbackMode).toBe("modal");
    expect(intent.videoNumber).toBe(12);
  });

  it("국가와 이슈 번호가 있는 관련 영상 요청은 이슈 Q&A로 분류한다", () => {
    const intent = detectChatIntent(
      "대한민국 2번 이슈 관련 영상 보여줘",
      createOptions(),
    );

    expect(intent.type).toBe("ISSUE_QA");
    if (intent.type !== "ISSUE_QA") {
      return;
    }

    expect(intent.issueNumber).toBe(2);
    expect(intent.qaMode).toBe("video");
  });

  it("사우디아라비아 이슈 번호가 있는 관련 영상 요청도 이슈 Q&A로 분류한다", () => {
    const intent = detectChatIntent(
      "사우디아라비아 4번 이슈 관련 영상 보여줘",
      createOptions(),
    );

    expect(intent.type).toBe("ISSUE_QA");
    if (intent.type !== "ISSUE_QA") {
      return;
    }

    expect(intent.country?.countryId).toBe("SAU");
    expect(intent.issueNumber).toBe(4);
    expect(intent.qaMode).toBe("video");
  });

  it("현재 국가 문맥의 이슈 영상 요청도 이슈 Q&A로 분류한다", () => {
    const intent = detectChatIntent(
      "2번 이슈 관련 영상 보여줘",
      createOptions({
        activeCountryId: "KOR",
        context: {
          selectedCountry: {
            countryId: "KOR",
          },
        },
      }),
    );

    expect(intent.type).toBe("ISSUE_QA");
    if (intent.type !== "ISSUE_QA") {
      return;
    }

    expect(intent.country?.countryId).toBe("KOR");
    expect(intent.issueNumber).toBe(2);
    expect(intent.qaMode).toBe("video");
  });

  it("짧은 요약 버튼 문구도 현재 선택 이슈 Q&A로 처리한다", () => {
    const intent = detectChatIntent(
      "요약 듣기",
      createOptions({
        activeCountryId: "KOR",
        context: {
          selectedCountry: {
            countryId: "KOR",
          },
          selectedIssue: {
            issueId: "kor-2",
          },
        },
      }),
    );

    expect(intent.type).toBe("ISSUE_QA");
    if (intent.type !== "ISSUE_QA") {
      return;
    }

    expect(intent.country?.countryId).toBe("KOR");
    expect(intent.issue?.id).toBe("kor-2");
    expect(intent.qaMode).toBe("summary");
  });

  it("짧은 이슈 관련 영상 문구도 현재 선택 이슈 Q&A로 처리한다", () => {
    const intent = detectChatIntent(
      "이슈 관련 영상",
      createOptions({
        activeCountryId: "SAU",
        context: {
          selectedCountry: {
            countryId: "SAU",
          },
          selectedIssue: {
            issueId: "sau-4",
          },
        },
      }),
    );

    expect(intent.type).toBe("ISSUE_QA");
    if (intent.type !== "ISSUE_QA") {
      return;
    }

    expect(intent.country?.countryId).toBe("SAU");
    expect(intent.issue?.id).toBe("sau-4");
    expect(intent.qaMode).toBe("video");
  });

  it("현재 선택 이슈가 있으면 짧은 영상 보기 요청도 이슈 관련 영상 Q&A로 처리한다", () => {
    const intent = detectChatIntent(
      "영상 보여줘",
      createOptions({
        activeCountryId: "KOR",
        context: {
          selectedCountry: {
            countryId: "KOR",
          },
          selectedIssue: {
            issueId: "kor-2",
          },
        },
      }),
    );

    expect(intent.type).toBe("ISSUE_QA");
    if (intent.type !== "ISSUE_QA") {
      return;
    }

    expect(intent.country?.countryId).toBe("KOR");
    expect(intent.issue?.id).toBe("kor-2");
    expect(intent.qaMode).toBe("video");
  });

  it("현재 선택 이슈가 있으면 관련 영상 보기 요청도 최신 영상 목록 대신 이슈 Q&A로 처리한다", () => {
    const intent = detectChatIntent(
      "관련 영상 보여줘",
      createOptions({
        activeCountryId: "KOR",
        context: {
          selectedCountry: {
            countryId: "KOR",
          },
          selectedIssue: {
            issueId: "kor-2",
          },
        },
      }),
    );

    expect(intent.type).toBe("ISSUE_QA");
    if (intent.type !== "ISSUE_QA") {
      return;
    }

    expect(intent.country?.countryId).toBe("KOR");
    expect(intent.issue?.id).toBe("kor-2");
    expect(intent.qaMode).toBe("video");
  });

  it("호출어가 붙어도 현재 선택 이슈가 있으면 관련 영상 요청으로 처리한다", () => {
    const intent = detectChatIntent(
      normalizeVoiceChatTranscript("보니야 관련 영상 보여 줘", {
        hasCountryContext: true,
      }),
      createOptions({
        activeCountryId: "JPN",
        context: {
          activePanel: {
            isOpen: true,
            type: "issueDetail",
          },
          selectedCountry: {
            countryId: "JPN",
          },
          selectedIssue: {
            issueId: "jpn-2",
          },
        },
      }),
    );

    expect(intent.type).toBe("ISSUE_QA");
    if (intent.type !== "ISSUE_QA") {
      return;
    }

    expect(intent.country?.countryId).toBe("JPN");
    expect(intent.issue?.id).toBe("jpn-2");
    expect(intent.qaMode).toBe("video");
  });

  it("보니와로 잘못 입력돼도 현재 선택 이슈의 관련 영상 요청으로 처리한다", () => {
    const intent = detectChatIntent(
      "보니와 관련 영상 보여 줘",
      createOptions({
        activeCountryId: "JPN",
        context: {
          activePanel: {
            isOpen: true,
            type: "issueDetail",
          },
          selectedCountry: {
            countryId: "JPN",
          },
          selectedIssue: {
            issueId: "jpn-2",
          },
        },
      }),
    );

    expect(intent.type).toBe("ISSUE_QA");
    if (intent.type !== "ISSUE_QA") {
      return;
    }

    expect(intent.country?.countryId).toBe("JPN");
    expect(intent.issue?.id).toBe("jpn-2");
    expect(intent.qaMode).toBe("video");
  });

  it("호출어가 붙어도 방금 연 이슈가 있으면 관련 영상 요청으로 처리한다", () => {
    const intent = detectChatIntent(
      normalizeVoiceChatTranscript("보니야 관련 영상 보여 줘", {
        hasCountryContext: true,
      }),
      createOptions({
        activeCountryId: "JPN",
        context: {
          activePanel: {
            isOpen: true,
            type: "countryIssues",
          },
          selectedCountry: {
            countryId: "JPN",
          },
          lastExecutedAction: {
            actionId: "OPEN_ISSUE_DETAIL",
            executedAt: new Date().toISOString(),
            params: {
              countryId: "JPN",
              issueId: "jpn-2",
            },
          },
        },
      }),
    );

    expect(intent.type).toBe("ISSUE_QA");
    if (intent.type !== "ISSUE_QA") {
      return;
    }

    expect(intent.country?.countryId).toBe("JPN");
    expect(intent.issue?.id).toBe("jpn-2");
    expect(intent.qaMode).toBe("video");
  });

  it("방금 연 이슈만 기억된 상태의 관련 영상 요청도 국가 목록 대신 이슈 Q&A로 처리한다", () => {
    const intent = detectChatIntent(
      "관련 영상 보여 줄래",
      createOptions({
        activeCountryId: "JPN",
        context: {
          activePanel: {
            isOpen: true,
            type: "issueDetail",
          },
          selectedCountry: {
            countryId: "JPN",
          },
          lastExecutedAction: {
            actionId: "OPEN_ISSUE_DETAIL",
            params: {
              countryId: "JPN",
              issueId: "jpn-3",
            },
          },
        },
      }),
    );

    expect(intent.type).toBe("ISSUE_QA");
    if (intent.type !== "ISSUE_QA") {
      return;
    }

    expect(intent.country?.countryId).toBe("JPN");
    expect(intent.issue?.id).toBe("jpn-3");
    expect(intent.qaMode).toBe("video");
  });

  it("국가 이슈 목록 화면의 번호 영상 요청은 해당 번호 이슈의 관련 영상 요청으로 분류한다", () => {
    const intent = detectChatIntent(
      "6번 영상 보여줘",
      createOptions({
        activeCountryId: "SAU",
        context: {
          activePanel: {
            isOpen: true,
            type: "countryIssues",
          },
          selectedCountry: {
            countryId: "SAU",
          },
        },
      }),
    );

    expect(intent.type).toBe("ISSUE_QA");
    if (intent.type !== "ISSUE_QA") {
      return;
    }

    expect(intent.country?.countryId).toBe("SAU");
    expect(intent.issueNumber).toBe(6);
    expect(intent.issue?.id).toBe("sau-6");
    expect(intent.qaMode).toBe("video");
  });

  it("이슈 상세 화면의 번호 영상 요청도 해당 번호 이슈의 관련 영상 요청으로 분류한다", () => {
    const intent = detectChatIntent(
      "6번 영상 보여줘",
      createOptions({
        activeCountryId: "SAU",
        context: {
          activePanel: {
            isOpen: true,
            type: "issueDetail",
          },
          selectedCountry: {
            countryId: "SAU",
          },
          selectedIssue: {
            issueId: "sau-6",
          },
        },
      }),
    );

    expect(intent.type).toBe("ISSUE_QA");
    if (intent.type !== "ISSUE_QA") {
      return;
    }

    expect(intent.country?.countryId).toBe("SAU");
    expect(intent.issueNumber).toBe(6);
    expect(intent.issue?.id).toBe("sau-6");
    expect(intent.qaMode).toBe("video");
  });

  it("관련 영상 모달 맥락의 번호 영상 요청은 추천 영상 번호 재생으로 유지한다", () => {
    const intent = detectChatIntent(
      "6번 영상 보여줘",
      createOptions({
        activeCountryId: "SAU",
        context: {
          activePanel: {
            isOpen: true,
            type: "relatedVideo",
          },
          selectedCountry: {
            countryId: "SAU",
          },
          selectedIssue: {
            issueId: "sau-6",
          },
        },
      }),
    );

    expect(intent.type).toBe("PLAY_RELATED_VIDEO");
    if (intent.type !== "PLAY_RELATED_VIDEO") {
      return;
    }

    expect(intent.videoNumber).toBe(6);
  });

  it("영상 산업 영향처럼 재생 요청이 아닌 문장은 관련 영상 요청으로 보지 않는다", () => {
    const intent = detectChatIntent(
      "영상 산업 영향 설명해줘",
      createOptions({
        activeCountryId: "KOR",
        context: {
          selectedCountry: {
            countryId: "KOR",
          },
          selectedIssue: {
            issueId: "kor-2",
          },
        },
      }),
    );

    expect(intent.type).not.toBe("SHOW_RELATED_VIDEO_LIST");
    expect(intent.type).not.toBe("PLAY_RELATED_VIDEO");
  });

  it.each([
    ["다른 영상 없어?"],
    ["관련 영상 더 보여줘"],
    ["추천 유튜브 목록 열어줘"],
    ["이슈에 대한 영상 보여줘"],
  ])("추가 영상 요청은 관련 영상 목록 intent로 분류한다: %s", (input) => {
    const intent = detectChatIntent(input, createOptions());

    expect(intent.type).toBe("SHOW_RELATED_VIDEO_LIST");
  });

  it("영상 닫기 요청은 재생 닫기 intent로 분류한다", () => {
    const intent = detectChatIntent("영상 멈춰 줘", createOptions());

    expect(intent.type).toBe("PLAY_RELATED_VIDEO");
    if (intent.type !== "PLAY_RELATED_VIDEO") {
      return;
    }

    expect(intent.playbackMode).toBe("close-modal");
  });

  it.each([["닫아 줘"], ["빨리 꺼"], ["지금 꺼줘"]])(
    "영상 맥락이 없는 닫기 요청은 일반 닫기 intent로 남긴다: %s",
    (input) => {
      const intent = detectChatIntent(input, createOptions());

      expect(intent.type).toBe("CLOSE_MODAL");
    },
  );

  it.each([["그만해"], ["그만 보여 줘"], ["그만해 그만 보여 줘"]])(
    "현재 국가 문맥에서도 중단 표현은 이슈 목록 재조회 대신 닫기로 분류한다: %s",
    (input) => {
      const intent = detectChatIntent(
        input,
        createOptions({
          activeCountryId: "SAU",
          context: {
            selectedCountry: {
              countryId: "SAU",
            },
          },
        }),
      );

      expect(intent.type).toBe("CLOSE_MODAL");
    },
  );

  it("날씨 질문은 국가 이슈 요청으로 새지 않는다", () => {
    const intent = detectChatIntent("한국 날씨 알려줘", createOptions());

    expect(intent.type).toBe("WEATHER");
    if (intent.type !== "WEATHER") {
      return;
    }

    expect(intent.locationName).toBe("대한민국");
  });
});
