import requests
import json
import re
import logging
import time
from app.core.config import settings

logger = logging.getLogger("ai_service")


class GeminiClient:
    def __init__(self):
        self.url = (
            f"https://gms.ssafy.io/gmsapi/generativelanguage.googleapis.com/v1beta/models/"
            f"{settings.gemini_model}:generateContent?key={settings.gms_key}"
        )
        self.headers = {"Content-Type": "application/json"}

    def summarize_all_issues(self, issues_payload: list[dict], root_title: str | None = None) -> list[dict]:
        """
        국가 정보가 포함된 이슈 뭉치를 받아 '반드시' 한국어로 요약합니다.
        root_title이 있으면 SUB 이슈 명명 모드 (세부 관점 분리).
        """
        if not issues_payload:
            return []

        current_country = issues_payload[0].get('country', 'Unknown')

        formatted_input = ""
        for idx, item in enumerate(issues_payload):
            max_titles = 3 if root_title else 5
            titles_text = "\n".join([f"- {t}" for t in item['titles'][:max_titles]])
            formatted_input += f"### 이슈 번호: {idx}\n{titles_text}\n\n"

        if root_title:
            prompt = self._build_sub_prompt(current_country, root_title, formatted_input)
        else:
            prompt = self._build_root_prompt(current_country, formatted_input)

        payload = {"contents": [{"parts": [{"text": prompt}]}]}

        max_retries = 2
        for attempt in range(max_retries + 1):
            try:
                response = requests.post(self.url, headers=self.headers, json=payload, timeout=60)
                response.raise_for_status()

                res_data = response.json()
                raw_text = res_data['candidates'][0]['content']['parts'][0]['text']
                logger.debug("[GeminiClient] [%s] 원본 응답: %s", current_country, raw_text[:200])

                return self._parse_issue_summary_response(raw_text)

            except Exception as e:
                if attempt < max_retries:
                    wait = 2 ** attempt
                    logger.warning(
                        "[GeminiClient] [%s] 호출 실패 (시도 %d/%d) — %s | %ds 후 재시도",
                        current_country, attempt + 1, max_retries, e, wait,
                    )
                    time.sleep(wait)
                else:
                    logger.error("[GeminiClient] [%s] 최종 실패 (시도 %d회): %s", current_country, max_retries + 1, e)
                    return []

    def _build_root_prompt(self, country: str, formatted_input: str) -> str:
        return f"""
당신은 글로벌 뉴스 헤드라인 분석가이자 검색 전문가입니다.
현재 분석 국가: {country}

## 역할
이것은 **계층형 이벤트 클러스터링의 상위 이슈(ROOT) 이름 생성**입니다.
각 뉴스 그룹은 동일한 사건·트렌드를 다룬 기사들의 묶음입니다.
그룹별로 다음 두 가지를 생성하세요.
1. headline: "어떤 사건/트렌드인가"를 10~15자 **한국어**로 요약
2. search_query: GNews 검색용 {country} 언어 핵심 키워드 1~2단어

## Few-shot 예시

[입력]
### 이슈 번호: 0
- 삼성전자 파업 총파업 찬반투표 가결
- 삼성전자 노사 협상 결렬, 긴급조정권 거론
- 정부, 삼성전자 긴급조정권 카드 발동 검토

[출력]
[{{"issue": 0, "headline": "삼성전자 파업 긴급조정권", "search_query": "삼성전자 파업"}}]

---

[입력]
### 이슈 번호: 0
- 두바이 초콜릿 국내 품절 대란, 어디서 사나
- GS25 두바이 초콜릿 입점 확정
- 두바이 초콜릿 3만원 가격 거품 논란

[출력]
[{{"issue": 0, "headline": "두바이 초콜릿 열풍", "search_query": "Dubai chocolate"}}]

---

[입력]
### 이슈 번호: 0
- 阪神タイガース連勝で首位浮上
- タイガース、今季最多得点で快勝
- 岡田監督「打線つながった」阪神5連勝

[출력]
[{{"issue": 0, "headline": "한신 타이거즈 연승 행진", "search_query": "阪神タイガース 連勝"}}]

---

[입력]
### 이슈 번호: 0
- نيمار يعود إلى الملاعب بعد إصابته الطويلة
- الهلال يفوز بثلاثية على النصر في الديربي
- ديربي الرياض ينتهي بفوز الهلال

[출력]
[{{"issue": 0, "headline": "사우디 더비 알힐랄 승리", "search_query": "ديربي الرياض الهلال"}}]

## 규칙
1. **headline**: 반드시 한국어. 모든 고유명사 한국어 발음 표기. 10~15자 엄수. 명사로 끝내기. 따옴표 금지.
2. **search_query**: {country} 공식 언어로 핵심 명사 1~2단어.

## 출력 형식
JSON 배열만 반환. 설명 금지.

## 입력 데이터
{formatted_input}
"""

    def _build_sub_prompt(self, country: str, root_title: str, formatted_input: str) -> str:
        return f"""
당신은 글로벌 뉴스 헤드라인 분석가이자 검색 전문가입니다.
현재 분석 국가: {country}

## 역할
이것은 **계층형 이벤트 클러스터링의 하위 이슈(SUB) 이름 생성**입니다.
상위 이슈(ROOT): **{root_title}**

각 뉴스 그룹은 위 ROOT 이슈 안에서 **사람들이 주목하는 특정 측면·관점**을 다룬 기사들의 묶음입니다.
"어떤 사건인가"가 아니라 **"그 사건의 어떤 측면/관점인가"**를 10~15자 한국어로 표현하세요.

## Few-shot 예시

ROOT: 두바이 초콜릿 열풍

[입력]
### 이슈 번호: 0
- 두바이 초콜릿 어디서 사나, 웨이팅 2시간
- 품절 대란에 오픈런까지
- 구매 후기 공유 열풍

### 이슈 번호: 1
- GS25 두바이 초콜릿 입점, 편의점 한정판
- 스타벅스 두바이 초콜릿 라떼 출시
- 카페 콜라보 메뉴 연이어 등장

### 이슈 번호: 2
- 두바이 초콜릿 3만원, 가격 거품 논란
- 원가 대비 마진 과도하다는 지적
- 소비자단체 가격 적정성 문의 급증

[출력]
[
  {{"issue": 0, "headline": "품절 대란 및 구매 후기", "search_query": "Dubai chocolate sold out"}},
  {{"issue": 1, "headline": "카페·편의점 출시 현황", "search_query": "Dubai chocolate cafe"}},
  {{"issue": 2, "headline": "가격 거품 논란", "search_query": "Dubai chocolate price"}}
]

---

ROOT: 삼성전자 파업 긴급조정권

[입력]
### 이슈 번호: 0
- 파업 장기화 시 반도체 생산라인 중단 우려
- 수출 차질 수조원 피해 전망

### 이슈 번호: 1
- 노조, 협상 테이블 복귀 거부
- 노사 입장차 좁혀지지 않아 교착

[출력]
[
  {{"issue": 0, "headline": "파업 시 경제 피해 전망", "search_query": "삼성전자 파업 피해"}},
  {{"issue": 1, "headline": "노사 협상 교착 상태", "search_query": "삼성전자 노사 협상"}}
]

---

ROOT: سعودي أرامكو نتائج مالية

[입력]
### 이슈 번호: 0
- تراجع أرباح أرامكو بسبب انخفاض أسعار النفط
- أرامكو تسجل أدنى أرباح منذ ثلاث سنوات

### 이슈 번호: 1
- أرامكو تعلن توزيع أرباح ثابتة للمساهمين
- المستثمرون يترقبون قرار أرامكو بشأن الأرباح

[출력]
[
  {{"issue": 0, "headline": "아람코 유가 하락 수익 감소", "search_query": "أرامكو أرباح النفط"}},
  {{"issue": 1, "headline": "아람코 주주 배당 결정", "search_query": "أرامكو توزيع أرباح"}}
]

## 규칙
1. **headline**: ROOT 이름을 반복하지 말 것. "그 안의 관점"만 표현. 반드시 한국어. 10~15자 엄수. 명사로 끝내기. 따옴표 금지.
2. **search_query**: {country} 공식 언어로 핵심 명사 1~2단어.

## 출력 형식
JSON 배열만 반환. 설명 금지.

## 입력 데이터
{formatted_input}
"""

    def check_issue_resolved(self, issue_title: str, article_titles: list[str]) -> bool:
        """최근 기사 제목을 분석해 이슈가 종결됐는지 판단. True = RESOLVED."""
        titles_text = "\n".join(f"- {t}" for t in article_titles[:10])
        prompt = f"""다음 이슈와 최근 기사들을 보고 이슈가 완전히 종결·해결됐는지 판단하세요.

이슈: {issue_title}

최근 기사:
{titles_text}

규칙:
- 합의·타결·해제·종료·마무리가 명확히 확인되면 is_resolved: true
- 단순 진전·협상 중·예정이면 is_resolved: false
- 불확실하면 is_resolved: false

JSON만 반환: {{"is_resolved": true/false}}"""
        payload = {"contents": [{"parts": [{"text": prompt}]}]}
        try:
            response = requests.post(self.url, headers=self.headers, json=payload, timeout=30)
            response.raise_for_status()
            raw = response.json()["candidates"][0]["content"]["parts"][0]["text"]
            match = re.search(r'\{.*?\}', raw, re.DOTALL)
            if match:
                return json.loads(match.group()).get("is_resolved", False)
        except Exception as e:
            logger.warning("[GeminiClient] check_issue_resolved 실패: %s", e)
        return False

    def _parse_issue_summary_response(self, raw_text: str) -> list[dict]:
        normalized_text = raw_text.strip()
        code_block_match = re.search(
            r"```(?:json)?\s*(.*?)\s*```",
            normalized_text,
            re.DOTALL | re.IGNORECASE,
        )
        if code_block_match:
            normalized_text = code_block_match.group(1).strip()

        try:
            parsed = json.loads(normalized_text)
        except json.JSONDecodeError:
            json_match = re.search(r'\[.*\]', normalized_text, re.DOTALL)
            if not json_match:
                object_match = re.search(r'\{.*\}', normalized_text, re.DOTALL)
                if not object_match:
                    return []
                parsed = json.loads(object_match.group())
            else:
                parsed = json.loads(json_match.group())

        if isinstance(parsed, list):
            return [item for item in parsed if isinstance(item, dict)]

        if isinstance(parsed, dict):
            for key in ("issues", "results", "headlines"):
                value = parsed.get(key)
                if isinstance(value, list):
                    return [item for item in value if isinstance(item, dict)]

            return []

        return []
