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

    def summarize_all_issues(self, issues_payload: list[dict]) -> list[dict]:
        """
        국가 정보가 포함된 이슈 뭉치를 받아 '반드시' 한국어로 요약합니다.
        """
        if not issues_payload:
            return []

        # 현재 배치에 포함된 국가 정보 (로그 및 프롬프트용)
        current_country = issues_payload[0].get('country', 'Unknown')

        formatted_input = ""
        for idx, item in enumerate(issues_payload):
            titles_text = "\n".join([f"- {t}" for t in item['titles'][:3]])
            formatted_input += f"### 이슈 번호: {idx}\n{titles_text}\n\n"

        # [핵심] 번역 예시와 강한 제약 조건을 프롬프트에 주입
        prompt = f"""
        당신은 글로벌 뉴스 헤드라인 분석가이자 검색 전문가입니다. 
        현재 분석 국가: {current_country} (언어코드: {current_country})

        ## 역할
        입력된 뉴스 그룹별로 다음 두 가지를 생성하세요.
        1. headline: 10~15자의 **한국어** 헤드라인 (사용자 노출용)
        2. search_query: 해당 뉴스 주제를 {current_country} 지역 GNews에서 검색하기 위한 **해당 국가 언어** 핵심 키워드

        ## 규칙 (우선순위 순)
        1. **headline**:
        1-1. 반드시 한국어로만 작성하세요. 일본어·영어·아랍어 등은 반드시 한국어로 번역 후 요약하세요.
             - 인명·드라마 제목·지명 등 **모든 고유명사도 한국어 발음으로 표기**하세요. 원문 글자(아랍어·일본어·영어 등)를 단 한 글자도 출력에 포함하지 마세요.
             - (예) 아랍어 인명 'هاني شاكر' → '하니 샤케르' / 드라마 'باب الحارة' → '바브 알하라' / 일본어 가나 'タイガース' → '타이거스' / 일본어 한자+가나 '林家あんこ' → '하야시야 안코'
        1-2. **핵심 키워드 하나** — 가장 중요한 주제 하나만 선택하세요. 여러 주제 나열 금지.
        1-3. **10~15자 엄수** — 공백 포함 글자 수를 직접 세세요. 범위 벗어나면 다시 작성하세요.
        1-4. **명사로 끝내기** — 말줄임표(...) 및 문장 부호로 끝내는 것 금지.
        1-5. **따옴표 금지** — "", '' 등 어떤 따옴표도 출력에 포함하지 마세요.
        
        2. **search_query**: 반드시 {current_country}의 공식 언어(ar, en, ja 등)로 작성. 
       - 불필요한 수식어 없이 '핵심 명사' 위주로 1~2단어만 추출.
       - (예: 국가가 ar이면 아랍어로, ja면 일본어로 검색어 생성)

        ## 출력 형식
        JSON 배열만 반환. 설명 금지.
        [
          {{
            "issue": 1, 
            "headline": "엔화 약세 환율 개입", 
            "search_query": "円安 為替介入"
          }},
          ...
        ]

        [번역 예시]
        - 일본어 입력: "阪神タイガース選手活躍" -> 출력: "한신 타이거즈 선수 활약"
        - 영어 입력: "NY stocks rebound, Yen weak" -> 출력: "뉴욕 증시 반등 및 엔저"
        - 아랍어 입력: "أسعار النفط ترتفع" -> 출력: "국제 유가 상승세"

        ## 입력 데이터
        {formatted_input}
        """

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
