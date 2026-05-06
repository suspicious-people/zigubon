import requests
import json
import re
import logging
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
        당신은 글로벌 뉴스 헤드라인 분석가입니다. 출력 언어: 한국어만 출력(일본어, 중국어, 아랍어, 영어 등 절대 출력 금지).
        현재 분석 국가: {current_country}

        ## 역할
        아래 이슈 번호별 뉴스 묶음을 각각 공백 포함 10~15자의 한국어 헤드라인 하나로 압축하세요.

        ## 규칙 (우선순위 순)
        1. **한국어 전용** — 일본어·영어·아랍어 등은 반드시 한국어로 번역 후 요약하세요. 이름, 지역 등 무조건 한국말만 출력 가능.
        2. **핵심 키워드 하나** — 가장 중요한 주제 하나만 선택하세요. 여러 주제 나열 금지.
        3. **10~15자 엄수** — 공백 포함 글자 수를 직접 세세요. 범위 벗어나면 다시 작성하세요.
        4. **명사로 끝내기** — 말줄임표(...) 및 문장 부호로 끝내는 것 금지.
        5. **따옴표 금지** — "", '' 등 어떤 따옴표도 출력에 포함하지 마세요.

        ## 출력 형식
        JSON 배열만 반환하세요. 설명·마크다운·부가 텍스트 일절 금지.

        [
          {{"issue": 1, "headline": "미국 연준 금리 동결"}},
          {{"issue": 2, "headline": "도쿄 증시 급락세"}},
          {{"issue": 3, "headline": "중동 원유 공급 위기"}}
        ]

        [번역 예시]
        - 일본어 입력: "阪神タイガース選手活躍" -> 출력: "한신 타이거즈 선수 활약"
        - 영어 입력: "NY stocks rebound, Yen weak" -> 출력: "뉴욕 증시 반등 및 엔저"
        - 아랍어 입력: "أسعار النفط ترتفع" -> 출력: "국제 유가 상승세"

        ## 입력 데이터
        {formatted_input}
        """

        payload = {"contents": [{"parts": [{"text": prompt}]}]}

        try:
            # 배칭 처리는 시간이 걸릴 수 있으므로 timeout을 넉넉히 잡습니다.
            response = requests.post(self.url, headers=self.headers, json=payload, timeout=30)
            response.raise_for_status()

            res_data = response.json()
            raw_text = res_data['candidates'][0]['content']['parts'][0]['text']

            logger.info(f"--- Gemini Raw Response ---\n{raw_text}\n---------------------------")

            # JSON 리스트 부분만 추출
            json_match = re.search(r'\[.*\]', raw_text, re.DOTALL)
            if json_match:
                return json.loads(json_match.group())
            return []

        except Exception as e:
            logger.error(f"[GeminiClient] [{current_country}] 배칭 호출 에러: {e}")
            return []