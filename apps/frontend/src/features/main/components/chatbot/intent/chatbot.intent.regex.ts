export const COUNTRY_REFERENCE_REGEX =
  /(그\s*나라|해당\s*나라|이\s*나라|이\s*국가)/;

export const ISSUE_LIST_REGEX =
  /(이슈|목록|브리핑|현황|소식|뉴스|토픽|정세|국제\s*정세|정치|외교|안보|경제\s*동향|issue)/i;

export const ISSUE_INTENT_REGEX =
  /(이슈|목록|브리핑|현황|소식|뉴스|토픽|정세|국제\s*정세|정치|외교|안보|경제\s*동향|issue|정보)/i;

export const WEATHER_REGEX = /(날씨|기온|온도|비|눈|weather|forecast)/i;

export const QA_TRIGGER_REGEX =
  /(왜|why|왤캐|왤케|왜\s*이렇게|왜\s*이리|와\s*중요|이유|reason|원인|배경|영향|전망|차이|difference|비교|compare|설명|explain|해석|의미|meaning|중요|핵심|어떻게\s*봐|how|what|어떤\s*영향|뭐가\s*문제|무슨\s*뜻)/i;

export const GENERAL_QA_TRIGGER_REGEX =
  /(왜|why|이유|reason|원리|원인|어떻게|how|무엇|what|뭐야|뭐지|차이|difference|비교|compare|설명|explain|뜻|의미|meaning|궁금|일까|걸까|생겨|만들어|동그란|둥근)/i;

export const WEATHER_QA_SUBJECT_REGEX =
  /(날씨|기온|온도|비|눈|강수|습도|바람|풍속|체감|춥|추워|추운|덥|더워|더운|기후|남극|북극|antarctica|arctic|weather|forecast)/i;

export const ISSUE_QA_EXPLICIT_SUBJECT_REGEX =
  /(이\s*이슈|그\s*이슈|해당\s*이슈|현재\s*이슈|이슈|문제|항목|정세|국제\s*정세|정치|외교|안보|issue|news|topic)/i;

export const ISSUE_CONTEXT_REFERENCE_REGEX =
  /(이\s*이슈|그\s*이슈|해당\s*이슈|현재\s*이슈|이\s*문제|그\s*문제|이\s*항목|그\s*항목|이게|이개|이거|그게|그개|그거)/i;

export const CONTEXTUAL_ISSUE_FOLLOW_UP_WORD_REGEX =
  /(이\s*이슈|그\s*이슈|해당\s*이슈|현재\s*이슈|이\s*문제|그\s*문제|이\s*항목|그\s*항목|이게|이개|이거|그게|그개|그거|왜|why|왤캐|왤케|이유|reason|원인|배경|영향|전망|차이|difference|비교|compare|설명|explain|해석|의미|meaning|중요|핵심|어떻게|how|what|어떤\s*영향|뭐가\s*문제|무슨\s*뜻|얼마나|앞으로|현재|지금|좀|알려줘|설명해줘|말해줘|해줘|줘|어때|어때요|돼|되나|될까|인지|건지|일까|걸까|있는지|있어|있나요|해|해요|하니|하냐|하지|임|야|요|은|는|이|가|을|를|의|에|에서)/gi;

export const LIVE_OR_FINANCE_QA_REGEX =
  /((주식|주가|코인|비트코인|가상자산|토큰|환율|실시간|최신|오늘|어제|내일|최근|지금|뉴스|대우건설|삼성전자|테슬라|엔비디아).*(왜|하락|상승|떨어|오르|급등|급락|전망|알아|어때)|(?:왜|하락|상승|떨어|오르|급등|급락|전망|알아|어때).*(주식|주가|코인|비트코인|가상자산|토큰|환율|실시간|최신|오늘|어제|내일|최근|지금|뉴스|대우건설|삼성전자|테슬라|엔비디아))/i;

export const GREETING_REGEX =
  /^(ㅎㅇ|하이|hai|hi|hello|hey|안녕|안녕하세요|반가워|반가워요|반갑습니다)[!?.,~ㅋㅎ\s]*$/i;

export const THANKS_REGEX =
  /^((오|와|우와|헐)\s*)?(감사|감사합니다|고마워|고마워요|고맙습니다|땡큐|thank\s*you|thanks|thx|ty|tysm|tyvm|ㄱㅅ|ㄳ|굿|나이스|대박|최고|쩐다|쩌네|멋지다|멋지네|좋아|좋아요|좋다|좋네|좋네요|좋은데|좋습니다|괜찮네|good|nice|great|cool)[!?.,~ㅋㅎ\s]*$/i;

export const LOGOUT_REGEX = /(로그\s*아웃|logout|sign\s*out)/i;

export const CLOSE_CHATBOT_PANEL_REGEX =
  /((챗봇|채팅창|대화창|도우미|어시스턴트).*(닫아줘|닫아 줘|닫아|닫기|꺼줘|꺼 줘|꺼|끄기|숨겨줘|숨겨 줘|숨겨)|(?:닫아줘|닫아 줘|닫아|닫기|꺼줘|꺼 줘|꺼|끄기|숨겨줘|숨겨 줘|숨겨).*(챗봇|채팅창|대화창|도우미|어시스턴트))/i;

export const MINIMIZE_CHATBOT_PANEL_REGEX =
  /((챗봇|채팅창|대화창|도우미|어시스턴트).*(최소화|작게|줄여줘|줄여 줘|접어줘|접어 줘|접기|아이콘으로)|(?:최소화|작게|줄여줘|줄여 줘|접어줘|접어 줘|접기|아이콘으로).*(챗봇|채팅창|대화창|도우미|어시스턴트))/i;

export const ENABLE_VOICE_MODE_REGEX =
  /(((음성|보이스|voice)(\s*모드)?|마이크|음성\s*인식).*(켜줘|켜 줘|켜|켜기|시작|시작해|시작해줘|on)|(?:켜줘|켜 줘|켜|켜기|시작|시작해|시작해줘).*((음성|보이스|voice)(\s*모드)?|마이크|음성\s*인식))/i;

export const DISABLE_VOICE_MODE_REGEX =
  /(((음성|보이스|voice)(\s*모드)?|마이크|음성\s*인식).*(꺼줘|꺼 줘|꺼|끄기|꺼라|중지|종료|멈춰|off)|(?:꺼줘|꺼 줘|꺼|끄기|중지|종료|멈춰).*((음성|보이스|voice)(\s*모드)?|마이크|음성\s*인식))/i;

export const ENABLE_SPEECH_ANSWER_REGEX =
  /(((음성\s*답변|답변\s*음성|답변\s*읽기|tts|읽어\s*주기|소리\s*답변|소리로\s*답변|말로\s*답변).*(켜줘|켜 줘|켜|켜기|시작|시작해|시작해줘|on)|(?:켜줘|켜 줘|켜|켜기|시작|시작해|시작해줘).*(음성\s*답변|답변\s*음성|답변\s*읽기|tts|읽어\s*주기|소리\s*답변|소리로\s*답변|말로\s*답변)|답변.*(읽어줘|읽어 줘|말해줘|말해 줘)|읽어줘|읽어 줘))/i;

export const DISABLE_SPEECH_ANSWER_REGEX =
  /(((음성\s*답변|답변\s*음성|답변\s*읽기|tts|읽어\s*주기|소리\s*답변|소리로\s*답변|말로\s*답변).*(꺼줘|꺼 줘|꺼|끄기|중지|종료|멈춰|off)|(?:꺼줘|꺼 줘|꺼|끄기|중지|종료|멈춰).*(음성\s*답변|답변\s*음성|답변\s*읽기|tts|읽어\s*주기|소리\s*답변|소리로\s*답변)|조용히\s*(해|해줘|해 줘|좀|하자)?|그만\s*(말해|말해줘|말해 줘|읽어|읽어줘|읽어 줘)|말\s*(하지마|하지 마|그만해|그만 해)|입\s*닫아))/i;

export const REQUEST_MICROPHONE_PERMISSION_REGEX =
  /((마이크|mic|microphone|음성\s*권한|마이크\s*권한).*(권한|허용|설정|체크|확인|요청)|(?:권한|허용|설정|체크|확인|요청).*(마이크|mic|microphone|음성\s*권한|마이크\s*권한))/i;

export const REQUEST_NOTIFICATION_PERMISSION_REGEX =
  /((알림|notification|브라우저\s*알림).*(권한|허용|설정|체크|확인|요청|켜줘)|(?:권한|허용|설정|체크|확인|요청).*(알림|notification|브라우저\s*알림))/i;

export const READ_TEXT_ALOUD_REGEX =
  /^(.{1,120}?)\s*(?:라고|이라고|라구|이라구)\s*(?:읽어\s*줘|말해\s*줘|해\s*줘)$/i;

export const QUOTED_READ_TEXT_ALOUD_REGEX =
  /^[`"'“‘](.{1,120}?)[`"'”’]\s*(?:라고\s*)?(?:읽어\s*줘|말해\s*줘|해\s*줘)$/i;

export const CLEAR_CHAT_MESSAGES_REGEX =
  /((채팅|대화|메시지|챗)\s*(기록|내용|메시지)?\s*(지워줘|지워 줘|지워|삭제|초기화|비워줘|비워 줘|비워|clear))/i;

export const MAP_VIEW_REGEX =
  /((2d|2\s*d|투\s*d|평면)\s*(화면|뷰|모드)?\s*(로|으로)?\s*(보기|볼래|보고\s*싶어|보여줘|보여 줘|열어줘|열어 줘|켜줘|켜 줘|전환|바꿔줘|바꿔 줘|변환)|(?:구글\s*)?(지도|맵|map)(\s*(화면|뷰|모드))?\s*(로|으로)?\s*(보기|볼래|보고\s*싶어|보여줘|보여 줘|열어줘|열어 줘|켜줘|켜 줘|전환|바꿔줘|바꿔 줘|변환)?|(?:보기|볼래|보고\s*싶어|보여줘|보여 줘|열어줘|열어 줘|켜줘|켜 줘|전환|바꿔줘|바꿔 줘|변환).*(구글\s*)?(지도|맵|map))/i;

export const GLOBE_VIEW_REGEX =
  /((3d|3\s*d|쓰리\s*d|입체|구체|구형)\s*(화면|뷰|모드)?\s*(로|으로)?\s*(보기|볼래|보고\s*싶어|보여줘|보여 줘|열어줘|열어 줘|켜줘|켜 줘|전환|바꿔줘|바꿔 줘|변환|돌아가|돌려줘)|(?:3d\s*)?(지구본|글로브|globe)(\s*(화면|뷰|모드))?\s*(로|으로)?\s*(보기|볼래|보고\s*싶어|보여줘|보여 줘|열어줘|열어 줘|켜줘|켜 줘|전환|바꿔줘|바꿔 줘|변환|돌아가|돌려줘)?|(?:보기|볼래|보고\s*싶어|보여줘|보여 줘|열어줘|열어 줘|켜줘|켜 줘|전환|바꿔줘|바꿔 줘|변환|돌아가|돌려줘).*(3d\s*)?(지구본|글로브|globe))/i;

export const RESET_GLOBE_VIEW_REGEX =
  /((지구본|글로브|globe|화면|뷰|지도).*(초기화|처음으로|원래대로|리셋|reset|전체\s*보기|전체보기)|(?:초기화|처음으로|원래대로|리셋|reset|전체\s*보기|전체보기).*(지구본|글로브|globe|화면|뷰|지도))/i;

export const CURRENT_TIME_VIEW_REGEX =
  /((현재|지금|오늘).*(시간|시각|타임라인|날짜).*(이동|맞춰|돌아가|보여줘|설정|선택)|(?:시간|시각|타임라인|날짜).*(현재|지금|오늘).*(이동|맞춰|돌아가|보여줘|설정|선택)|^(현재\s*시간|지금\s*시간|now|현재로|지금으로)[\s.!?~]*$)/i;

export const SCREEN_CONTEXT_REGEX =
  /((이게|이개|이거|그게|그개|그거|여기|여긴|여기는|여기가|이\s*화면|현재\s*화면|지금\s*화면|이\s*페이지|현재\s*페이지|지금\s*페이지)\s*(뭐야|뭐임|뭔데|뭐지|어디야|어디임|어딘데|어디지|무슨\s*(화면|페이지|곳|장소)(이야|임)?|어떤\s*(화면|페이지|곳|장소)(이야|임)?|설명|설명해줘|설명\s*해줘|알려줘)|^(뭐야|뭐임|뭔데|뭐지|어디야|어디임|어딘데|어디지|어디\s*(보고\s*있어|보는\s*중이야|보는\s*거야)|무슨\s*(화면|페이지|곳|장소)(이야|임)?|어떤\s*(화면|페이지|곳|장소)(이야|임)?)\??$)/i;

export const CLOSE_MODAL_REGEX =
  /(^|\s)(지금\s*)?(창|모달|화면|팝업)?\s*(닫아줘|닫아 줘|닫아|닫기|꺼줘|꺼 줘|꺼|끄기)(\s|$)/i;

export const SUB_ISSUE_BACK_REGEX =
  /^(뒤로\s*가기|뒤로\s*가|뒤로|back|나가기|나가|나갈래|나와|빠져\s*나가|빠져\s*나오기|이슈로\s*(돌아가|돌아가기|가|가기)|목록으로\s*(돌아가|돌아가기|가|가기)?)$/i;

export const PERSONAL_ISSUE_REGEX =
  /(개인\s*맞춤|맞춤\s*이슈|맞춤\s*뉴스|추천\s*이슈|personal)/i;

export const WORLD_TOP_ISSUE_REGEX =
  /((전\s*세계|세계\s*적(?:인)?|세계|글로벌)\s*(top|톱|탑|주요|큰|핫한)?\s*(적인|적)?\s*(이슈|뉴스|토픽)|world\s*top|global\s*top)/i;

export const ISSUE_DATE_TEXT_REGEX =
  /(다음\s*주|내주|내일|모레|어제|어저께|그제|그저께|지난\s*주|저번\s*주|일주일\s*전|1\s*주\s*전|지난\s*달|저번\s*달|20\d{2}[-./년\s]+\d{1,2}[-./월\s]+\d{1,2}일?|\d{1,2}월\s*\d{1,2}일)/;

export const ISSUE_CAPABILITY_QUESTION_REGEX =
  /((특정|원하는|지정한)?\s*(날짜|일자|시점).*(특정|원하는|지정한)?\s*(나라|국가|국가별).*(이슈|뉴스|소식).*(볼\s*수|볼수|가능|지원|되나|돼|되나요|되냐|할\s*수|할수)|(특정|원하는|지정한)?\s*(나라|국가|국가별).*(특정|원하는|지정한)?\s*(날짜|일자|시점).*(이슈|뉴스|소식).*(볼\s*수|볼수|가능|지원|되나|돼|되나요|되냐|할\s*수|할수))/;

export const TRAILING_LOCATION_PARTICLE_REGEX =
  /(은|는|이|가|을|를|에|에서|의|쪽|지역)$/;

export const FOLLOW_UP_TRAILING_LOCATION_PARTICLE_REGEX =
  /(은|는|이|가|을|를|에|에서|의|쪽|지역|도)$/;

export const LEADING_FOLLOW_UP_PREFIX_REGEX =
  /^(그럼|그러면|그렇다면|그건|그거|이번엔|이번에는|그다음|다음은|다음으로)\s*/;

export const HANGUL_JAMO_REGEX = /[ㄱ-ㅎㅏ-ㅣ]/;
