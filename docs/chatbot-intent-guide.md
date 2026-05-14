# 챗봇 명령어 / 의도 / 화면 반응 정리

이 문서는 프론트 챗봇이 사용자의 문장을 어떤 intent로 해석하고, 화면에서 어떤 반응을 해야 하는지 정리한다.
intent 추가나 정규식 수정 시에는 이 문서와 회귀 테스트를 함께 갱신한다.

## 기준 파일

| 영역 | 파일 |
| --- | --- |
| Intent 타입 | `apps/frontend/src/features/main/components/chatbot/intent/chatbot.intent.types.ts` |
| Deterministic intent 판정 | `apps/frontend/src/features/main/components/chatbot/intent/chatbot.intent.ts` |
| 명령형 intent 정규식 | `apps/frontend/src/features/main/components/chatbot/intent/chatbot.intent.regex.ts` |
| Intent 실행 및 화면 반응 | `apps/frontend/src/features/main/components/chatbot/hooks/useChatbotIntentRunner.ts` |
| 챗봇 기본 응답/도움말 카드 | `apps/frontend/src/features/main/components/chatbot/core/chatbot.logic.ts` |
| 음성 호출어 처리 | `apps/frontend/src/features/main/components/chatbot/voice/chatbot.voice-command.ts` |
| 회귀 테스트 | `apps/frontend/src/features/main/components/chatbot/intent/chatbot.intent.test.ts` |

## Intent 판정 흐름

1. 프론트 deterministic parser가 먼저 명령어를 판정한다.
2. deterministic parser가 확실히 처리할 수 있으면 AI intent parser를 호출하지 않는다.
3. deterministic parser가 애매하면 AI intent parser를 호출한다.
4. AI 결과가 낮은 신뢰도이거나 `UNKNOWN`이면 deterministic fallback으로 처리한다.
5. 텍스트 입력의 `UNKNOWN`은 명령어 목록을 안내한다.
6. 음성 입력의 `UNKNOWN`은 채팅에 표시하지 않고 조용히 버린다.

## 명령어 목록 카드

사용자가 `너 뭐잘해`, `뭐 할 수 있어`, `도움말`, `사용법` 등을 입력하면 `CAPABILITY_HELP`로 분류한다.

화면에는 다음 5개 카드가 보여야 한다.

| 카드 | 설명 | 명령어 보기 문장 |
| --- | --- | --- |
| 화면 조작 | 지도, 시간, 화면 설명 | `화면 조작을 더 설명해줘` |
| 국가별 이슈 | 나라별 이슈 열기 | `국가별 이슈를 어떻게 물어봐?` |
| 주요/맞춤 이슈 | 전체, 개인 맞춤 | `주요 맞춤 이슈는 어떻게 물어봐?` |
| 날씨 | 도시별 날씨 보기 | `날씨는 어떻게 물어봐?` |
| 음성 호출 | 호출어, 음성답변 | `음성 호출은 어떻게 써?` |

위 5개 문장은 모두 `CAPABILITY_HELP`로 분류되어야 한다.

## 화면 조작

| 사용자 문장 예시 | Intent | 화면 반응 |
| --- | --- | --- |
| `지구본으로 보여줘` | `GLOBE_VIEW` | 3D 지구본 화면으로 전환 |
| `2D 지도로 바꿔줘` | `MAP_VIEW` | 2D 지도 화면으로 전환 |
| `현재 화면 설명해줘` | `SCREEN_CONTEXT` | 현재 열린 모달/패널/지도 상태 설명 |
| `현재 시간으로` | `CURRENT_TIME_VIEW` | 시간 선택을 현재 시간으로 이동 |
| `지구본 초기화` | `RESET_GLOBE_VIEW` | 지구본 위치 초기화 |
| `닫아줘` | `CLOSE_MODAL` | 열린 창/모달 닫기. 단, 유튜브 확대 재생 중이면 확인 없이 영상 먼저 닫음 |
| `챗봇 닫아줘` | `CLOSE_CHATBOT_PANEL` | 챗봇 패널 닫기 |
| `챗봇 접어줘` | `MINIMIZE_CHATBOT_PANEL` | 챗봇 패널 최소화 |

## 국가별 이슈

| 사용자 문장 예시 | Intent | 화면 반응 |
| --- | --- | --- |
| `미국 이슈 알려줘` | `COUNTRY_ISSUE_LIST` | 미국 이슈 목록 열기 |
| `일본 2시간 전 이슈 알려줘` | `COUNTRY_ISSUE_LIST` | 선택 시간 기준 일본 이슈 목록 열기 |
| `일본 2번 이슈 보여줘` | `COUNTRY_ISSUE_DETAIL` | 일본 2번 이슈 상세 열기. 채팅에는 제목만 짧게 답하고 요약, 배경, 관련 영상 버튼 제공 |
| `사우디의 일번 이슈` | `COUNTRY_ISSUE_DETAIL` | 사우디아라비아 1번 이슈 상세 열기 |
| `사우디아 2번 이슈 보여줘` | `COUNTRY_ISSUE_DETAIL` | 제목 토큰 매칭보다 순번을 우선해서 2번 이슈 열기 |
| `대한민국 이슈 요약해줘` | `COUNTRY_ISSUE_LIST` | 대한민국 이슈 목록 열기 |

주의 사항:

- `1번`, `일번`, `첫 번째` 같은 순번 표현은 제목 매칭보다 우선한다.
- 국가명이 이슈 제목에도 포함될 수 있으므로, 명시 순번이 있으면 제목 토큰 매칭이 끼어들면 안 된다.
- 이슈 목록과 상세 열기는 현재 사용자가 보고 있는 시간(`selectedDateTimeIso`) 기준 데이터를 사용한다.

## 이슈 Q&A / 하위 이슈

| 사용자 문장 예시 | Intent | 화면 반응 |
| --- | --- | --- |
| `2번이슈 설명해줘` | `ISSUE_QA` | 현재 국가 문맥의 2번 이슈 요약을 읽고, 배경이나 관련 영상을 이어서 안내 |
| `이 이슈 요약해줘` | `ISSUE_QA` | 현재 선택된 이슈의 요약을 다시 읽고, 배경이나 관련 영상을 이어서 안내 |
| `이 이슈 배경 알려줘` | `ISSUE_QA` | 현재 이슈의 배경을 읽고, 요약이나 관련 영상을 이어서 안내 |
| `2번 이슈 관련 영상 보여줘` | `ISSUE_QA` | 현재 이슈 기준 관련 영상을 조회하고 영상 목록 열기 버튼 제공 |
| `하위 이슈 보여줘` | `SUB_ISSUE_LIST` | 현재 이슈의 하위 이슈 목록 열기 |
| `첫 번째 하위 이슈 열어줘` | `SUB_ISSUE_DETAIL` | 현재 이슈의 1번 하위 이슈 열기 |
| `이슈로 돌아가` | `SUB_ISSUE_BACK` | 하위 이슈에서 부모 이슈 화면으로 복귀 |

## 주요 / 맞춤 이슈

| 사용자 문장 예시 | Intent | 화면 반응 |
| --- | --- | --- |
| `오늘 주요 이슈 보여줘` | `WORLD_TOP_ISSUE` | 세계 Top 이슈 모달 열기 |
| `세계 주요 이슈 보여줘` | `WORLD_TOP_ISSUE` | 세계 Top 이슈 모달 열기 |
| `나에게 중요한 이슈 보여줘` | `PERSONAL_ISSUE` | 맞춤 이슈 모달 열기 |
| `맞춤 이슈 설명해줘` | `CAPABILITY_HELP` | 주요/맞춤 이슈 명령어 안내 |

## 관련 영상

| 사용자 문장 예시 | Intent | 화면 반응 |
| --- | --- | --- |
| `영상 틀어줘` | `PLAY_RELATED_VIDEO` | 최근 추천 영상 1번을 확대 모달로 자동 재생 |
| `2번 영상 틀어줘` | `PLAY_RELATED_VIDEO` | 최근 추천 영상 2번을 확대 모달로 자동 재생 |
| `다른 영상 없어?` | `SHOW_RELATED_VIDEO_LIST` | 관련도순 추천 영상 최대 10개를 별도 그리드 모달로 표시 |
| `관련 영상 더 보여줘` | `SHOW_RELATED_VIDEO_LIST` | 관련도순 추천 영상 최대 10개를 별도 그리드 모달로 표시 |
| `이슈에 대한 영상 보여줘` | `SHOW_RELATED_VIDEO_LIST` | 현재 이슈 관련 영상 목록을 챗봇 오른쪽 패널에 표시 |

권장 대화 흐름:

- `4번 이슈 보여줘`는 상세 패널을 열고 `4번 이슈는 {이슈제목}입니다.`처럼 짧게 응답한 뒤 `대한민국 4번 이슈 요약해줘`, `대한민국 4번 이슈 배경 알려줘`, `대한민국 4번 이슈 관련 영상 보여줘`처럼 바로 실행 가능한 질의문 버튼을 제공한다.
- `이 이슈 요약해줘`, `4번이슈 설명해줘`는 요약만 읽고 `대한민국 4번 이슈 배경 알려줘`, `대한민국 4번 이슈 관련 영상 보여줘` 같은 후속 버튼을 제공한다.
- `이 이슈의 배경은?`은 배경만 읽고 `대한민국 4번 이슈 요약해줘`, `대한민국 4번 이슈 관련 영상 보여줘` 같은 후속 버튼을 제공한다.
- `관련 영상 보기` 버튼은 현재 이슈 기준으로 영상을 먼저 찾고, 영상 목록을 열 수 있는 버튼을 이어서 제공한다.
- `이슈에 대한 영상 보여줘`는 이미 조회된 관련 영상 목록을 오른쪽 패널로 연다.

## 날씨

| 사용자 문장 예시 | Intent | 화면 반응 |
| --- | --- | --- |
| `서울 날씨 어때?` | `WEATHER` | 서울 날씨 조회 및 날씨 모달 열기 |
| `도쿄 내일 날씨 알려줘` | `WEATHER` | 도쿄 내일 날씨 조회 |
| `뉴욕 비 와?` | `WEATHER` | 뉴욕 날씨 조회 |
| `한국 날씨 알려줘` | `WEATHER` | 대한민국 날씨 조회. 도움말이나 이슈로 새면 안 됨 |
| `날씨는 어떻게 물어봐?` | `CAPABILITY_HELP` | 날씨 명령어 안내 |

주의 사항:

- `날씨 알려줘`처럼 위치가 없으면 지역을 다시 물어본다.
- `날씨는 어떻게 물어봐?`는 실제 날씨 조회가 아니라 도움말이다.

## 유튜브 / 관련 영상

| 사용자 문장 예시 | Intent | 화면 반응 |
| --- | --- | --- |
| `영상 틀어줘` | `PLAY_RELATED_VIDEO` | 최근 추천 영상 1번을 확대 모달로 재생 |
| `1번 영상 재생해줘` | `PLAY_RELATED_VIDEO` | 1번 추천 영상을 확대 모달로 재생 |
| `이번 영상 틀어줘` | `PLAY_RELATED_VIDEO` | 2번 추천 영상을 확대 모달로 재생 |
| `2번 영상 확대해줘` | `PLAY_RELATED_VIDEO` | 2번 추천 영상을 확대 모달로 재생 |
| `영상 멈춰줘` | `PLAY_RELATED_VIDEO` | 확대 영상 닫기 |
| `영상 꺼줘` | `PLAY_RELATED_VIDEO` | 확대 영상 닫기 |
| `닫아줘` | `CLOSE_MODAL` | 유튜브 확대 재생 중에는 일반 닫기 확인 없이 영상 모달 먼저 닫기 |

기본 정책:

- 영상 재생은 자동으로 확대 모달에서 실행한다.
- 영상 닫기/멈춤/꺼짐 계열 명령은 확대 모달을 닫는다.
- `이번 영상`은 음성 인식 맥락상 2번 영상으로 본다.

## 음성 모드

| 사용자 문장 예시 | Intent 또는 처리 | 화면 반응 |
| --- | --- | --- |
| `음성모드 켜줘` | `ENABLE_VOICE_MODE` | 음성 모드 시작 |
| `음성답변 켜줘` | `ENABLE_SPEECH_ANSWER` | 챗봇 답변 TTS 켜기 |
| `음성답변 꺼줘` | `DISABLE_SPEECH_ANSWER` | 챗봇 답변 TTS 끄기 |
| `마이크 권한 확인해줘` | `REQUEST_MICROPHONE_PERMISSION` | 마이크 권한 상태 안내 |
| `하이 보니` | 호출어 | 호출 대기 상태에서 듣기 모드 ON |
| `바이 보니` | 종료어 | 듣기 모드에서 호출 대기 상태로 복귀 |
| `아이보리` | 상황별 alias | 호출 대기 중이면 `하이 보니`, 듣기 모드 중이면 `바이 보니`로 표시 및 처리 |

음성 입력 정책:

- 호출 대기 상태에서는 `하이 보니` 계열만 듣기 모드 ON으로 처리한다.
- 호출 대기 상태에서 `바이 보니` 계열은 음성 모달을 닫지 않고 무시한다.
- 듣기 모드에서 `바이 보니` 계열은 음성 모달을 닫지 않고 호출 대기 상태로 돌아간다.
- 음성 입력에서 최종 intent가 `UNKNOWN`이면 채팅에 유저 메시지와 봇 메시지를 표시하지 않는다.
- 텍스트 입력의 `UNKNOWN`은 명령어 목록 도움말을 보여준다.

## 일반 대화 / UNKNOWN

| 입력 소스 | 최종 intent | 화면 반응 |
| --- | --- | --- |
| 텍스트 | `UNKNOWN` | 명령어 목록 카드 안내 |
| 음성 | `UNKNOWN` | 채팅에 표시하지 않고 조용히 스킵 |

음성에서 스킵되어야 하는 예시:

- `집사람은`
- `스터디 응답을 다시 하기`
- `개발자 김도연 씨`
- `1월 1일`
- `세금 계산기`
- `100원도 해 봐`
- `동전을 부를 수 있으면 여기`
- `내가 내가 돌려 줘야 되는데`
- `난 나보다 돈 버는 돈 잘 버는 사람 돼서 왔어`

## 테스트 정책

Intent나 도움말 문장을 수정할 때는 아래 테스트를 함께 갱신한다.

| 테스트 파일 | 목적 |
| --- | --- |
| `apps/frontend/src/features/main/components/chatbot/intent/chatbot.intent.test.ts` | 명령어 문장, intent 분류, 회귀 케이스 검증 |
| `apps/frontend/src/features/main/components/chatbot/voice/chatbot.voice-command.test.ts` | 음성 호출어 alias와 wake/close 분리 검증 |

검증 명령:

```bash
pnpm test
pnpm exec tsc --noEmit
pnpm lint
```

현재 문서 기준 주요 회귀 테스트:

- `사우디아 2번 이슈 보여 줘`는 6번으로 새면 안 된다.
- `사우디의 일번 이슈`는 7번이 아니라 1번이어야 한다.
- `한국 날씨 알려줘`는 도움말이나 이슈가 아니라 `WEATHER`여야 한다.
- `도쿄 내일 날씨 알려줘`는 날씨 도움말이 아니라 `WEATHER`여야 한다.
- `오늘 주요 이슈 보여줘`는 국가별 이슈가 아니라 `WORLD_TOP_ISSUE`여야 한다.
- 도움말 카드에 노출된 실행 문장은 모두 기대 intent로 분류되어야 한다.
- 음성 잡담성 오인식 문장은 `UNKNOWN`으로 남아야 한다.
