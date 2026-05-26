from dataclasses import dataclass, field
import os

from dotenv import load_dotenv

load_dotenv()


def _split_csv(value: str | None) -> list[str]:
    if not value:
        return []
    return [item.strip() for item in value.split(",") if item.strip()]


def _optional_float(value: str | None) -> float | None:
    if value is None or not value.strip():
        return None
    return float(value)


@dataclass(frozen=True)
class Settings:
    app_name: str = "ai-service"
    app_port: int = int(os.getenv("AI_SERVICE_PORT", "8000"))
    log_level: str = os.getenv("AI_SERVICE_LOG_LEVEL", "INFO")
    llm_provider: str = os.getenv("LLM_PROVIDER", "stub")
    gms_chat_completions_url: str = os.getenv(
        "GMS_CHAT_COMPLETIONS_URL",
        "https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions",
    )
    gms_speech_url: str = os.getenv(
        "GMS_SPEECH_URL",
        "https://gms.ssafy.io/gmsapi/api.openai.com/v1/audio/speech",
    )
    gms_key: str = os.getenv("GMS_KEY", "")
    GOOGLE_API_KEY: str = os.getenv("GMS_KEY", "")
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-2.5-flash-lite")
    openai_model: str = os.getenv("OPENAI_MODEL", "gpt-5-mini")
    tts_provider: str = os.getenv(
        "TTS_PROVIDER",
        os.getenv("OPENAI_TTS_PROVIDER", "openai"),
    )
    openai_tts_model: str = os.getenv("OPENAI_TTS_MODEL", "gpt-4o-mini-tts")
    openai_tts_voice: str = os.getenv("OPENAI_TTS_VOICE", "nova")
    openai_tts_response_format: str = os.getenv("OPENAI_TTS_RESPONSE_FORMAT", "mp3")
    openai_tts_instructions: str = os.getenv(
        "OPENAI_TTS_INSTRUCTIONS",
        "Speak naturally in a warm, clear Korean assistant voice.",
    )
    openai_tts_timeout_seconds: float = float(
        os.getenv("OPENAI_TTS_TIMEOUT_SECONDS", "20")
    )
    openai_tts_max_input_chars: int = int(os.getenv("OPENAI_TTS_MAX_INPUT_CHARS", "6000"))
    openai_tts_cache_enabled: bool = (
        os.getenv("OPENAI_TTS_CACHE_ENABLED", "true").lower() == "true"
    )
    openai_tts_cache_dir: str = os.getenv("OPENAI_TTS_CACHE_DIR", ".tts-cache")
    openai_tts_cache_version: str = os.getenv(
        "TTS_CACHE_VERSION",
        os.getenv("OPENAI_TTS_CACHE_VERSION", "v5"),
    )
    elevenlabs_base_url: str = os.getenv(
        "ELEVENLABS_BASE_URL",
        "https://api.elevenlabs.io",
    )
    elevenlabs_api_key: str = os.getenv("ELEVENLABS_API_KEY", "")
    elevenlabs_model_id: str = os.getenv(
        "ELEVENLABS_MODEL_ID",
        "eleven_multilingual_v2",
    )
    elevenlabs_output_format: str = os.getenv(
        "ELEVENLABS_OUTPUT_FORMAT",
        "mp3_44100_128",
    )
    elevenlabs_language_code: str = os.getenv("ELEVENLABS_LANGUAGE_CODE", "ko")
    elevenlabs_apply_text_normalization: str = os.getenv(
        "ELEVENLABS_APPLY_TEXT_NORMALIZATION",
        "auto",
    )
    elevenlabs_stability: float | None = _optional_float(
        os.getenv("ELEVENLABS_STABILITY")
    )
    elevenlabs_similarity_boost: float | None = _optional_float(
        os.getenv("ELEVENLABS_SIMILARITY_BOOST")
    )
    elevenlabs_style: float | None = _optional_float(os.getenv("ELEVENLABS_STYLE"))
    elevenlabs_speed: float | None = _optional_float(os.getenv("ELEVENLABS_SPEED"))
    elevenlabs_use_speaker_boost: bool = (
        os.getenv("ELEVENLABS_USE_SPEAKER_BOOST", "false").lower() == "true"
    )
    openai_intent_model: str = os.getenv(
        "OPENAI_INTENT_MODEL",
        os.getenv("OPENAI_MODEL", "gpt-5-nano"),
    )
    openai_intent_reasoning_effort: str = os.getenv(
        "OPENAI_INTENT_REASONING_EFFORT",
        "minimal",
    )
    openai_intent_max_completion_tokens: int = int(
        os.getenv("OPENAI_INTENT_MAX_COMPLETION_TOKENS", "512")
    )
    openai_explanation_model: str = os.getenv(
        "OPENAI_EXPLANATION_MODEL",
        os.getenv("OPENAI_MODEL", "gpt-5-mini"),
    )
    openai_country_impact_selection_model: str = os.getenv(
        "OPENAI_COUNTRY_IMPACT_SELECTION_MODEL",
        os.getenv("OPENAI_INTENT_MODEL", "gpt-5-nano"),
    )
    openai_country_impact_selection_max_completion_tokens: int = int(
        os.getenv("OPENAI_COUNTRY_IMPACT_SELECTION_MAX_COMPLETION_TOKENS", "600")
    )
    openai_country_impact_selection_reasoning_effort: str = os.getenv(
        "OPENAI_COUNTRY_IMPACT_SELECTION_REASONING_EFFORT",
        "minimal",
    )
    openai_country_impact_selection_timeout_seconds: float = float(
        os.getenv(
            "OPENAI_COUNTRY_IMPACT_SELECTION_TIMEOUT_SECONDS",
            os.getenv("OPENAI_NEWS_SUMMARY_TIMEOUT_SECONDS", "20"),
        )
    )
    openai_country_impact_model: str = os.getenv(
        "OPENAI_COUNTRY_IMPACT_MODEL",
        os.getenv("OPENAI_INTENT_MODEL", "gpt-5-nano"),
    )
    openai_country_impact_max_completion_tokens: int = int(
        os.getenv("OPENAI_COUNTRY_IMPACT_MAX_COMPLETION_TOKENS", "360")
    )
    openai_country_impact_reasoning_effort: str = os.getenv(
        "OPENAI_COUNTRY_IMPACT_REASONING_EFFORT",
        "minimal",
    )
    openai_country_impact_timeout_seconds: float = float(
        os.getenv(
            "OPENAI_COUNTRY_IMPACT_TIMEOUT_SECONDS",
            os.getenv("OPENAI_NEWS_SUMMARY_TIMEOUT_SECONDS", "20"),
        )
    )
    openai_country_impact_parallelism: int = int(
        os.getenv("OPENAI_COUNTRY_IMPACT_PARALLELISM", "6")
    )
    openai_weather_speech_model: str = os.getenv(
        "OPENAI_WEATHER_SPEECH_MODEL",
        os.getenv("OPENAI_EXPLANATION_MODEL", os.getenv("OPENAI_MODEL", "gpt-5-mini")),
    )
    openai_weather_speech_max_completion_tokens: int = int(
        os.getenv("OPENAI_WEATHER_SPEECH_MAX_COMPLETION_TOKENS", "256")
    )
    openai_weather_speech_reasoning_effort: str = os.getenv(
        "OPENAI_WEATHER_SPEECH_REASONING_EFFORT",
        "minimal",
    )
    openai_news_summary_model: str = os.getenv(
        "OPENAI_NEWS_SUMMARY_MODEL",
        os.getenv("OPENAI_EXPLANATION_MODEL", os.getenv("OPENAI_MODEL", "gpt-5-mini")),
    )
    openai_news_summary_max_completion_tokens: int = int(
        os.getenv("OPENAI_NEWS_SUMMARY_MAX_COMPLETION_TOKENS", "700")
    )
    openai_news_summary_reasoning_effort: str = os.getenv(
        "OPENAI_NEWS_SUMMARY_REASONING_EFFORT",
        "minimal",
    )
    openai_news_summary_repair_model: str = os.getenv(
        "OPENAI_NEWS_SUMMARY_REPAIR_MODEL",
        os.getenv("OPENAI_INTENT_MODEL", os.getenv("OPENAI_MODEL", "gpt-5-nano")),
    )
    openai_news_summary_repair_max_completion_tokens: int = int(
        os.getenv("OPENAI_NEWS_SUMMARY_REPAIR_MAX_COMPLETION_TOKENS", "500")
    )
    openai_news_summary_repair_reasoning_effort: str = os.getenv(
        "OPENAI_NEWS_SUMMARY_REPAIR_REASONING_EFFORT",
        "minimal",
    )
    openai_news_summary_repair_max_attempts: int = int(
        os.getenv("OPENAI_NEWS_SUMMARY_REPAIR_MAX_ATTEMPTS", "1")
    )
    openai_title_translation_model: str = os.getenv(
        "OPENAI_TITLE_TRANSLATION_MODEL",
        os.getenv(
            "OPENAI_NEWS_SUMMARY_REPAIR_MODEL",
            os.getenv("OPENAI_INTENT_MODEL", os.getenv("OPENAI_MODEL", "gpt-5-nano")),
        ),
    )
    openai_title_translation_batch_size: int = int(
        os.getenv("OPENAI_TITLE_TRANSLATION_BATCH_SIZE", "25")
    )
    article_title_translation_max_items_per_run: int = int(
        os.getenv("ARTICLE_TITLE_TRANSLATION_MAX_ITEMS_PER_RUN", "100")
    )
    openai_title_translation_min_completion_tokens: int = int(
        os.getenv("OPENAI_TITLE_TRANSLATION_MIN_COMPLETION_TOKENS", "300")
    )
    openai_title_translation_max_completion_tokens: int = int(
        os.getenv("OPENAI_TITLE_TRANSLATION_MAX_COMPLETION_TOKENS", "1600")
    )
    openai_title_translation_completion_tokens_per_item: int = int(
        os.getenv("OPENAI_TITLE_TRANSLATION_COMPLETION_TOKENS_PER_ITEM", "60")
    )
    openai_title_translation_reasoning_effort: str = os.getenv(
        "OPENAI_TITLE_TRANSLATION_REASONING_EFFORT",
        "minimal",
    )
    article_title_translation_inline_enabled: bool = (
        os.getenv("ARTICLE_TITLE_TRANSLATION_INLINE_ENABLED", "false").lower() == "true"
    )
    article_title_translation_retry_failed: bool = (
        os.getenv("ARTICLE_TITLE_TRANSLATION_RETRY_FAILED", "true").lower() == "true"
    )
    article_title_translation_processing_timeout_minutes: int = int(
        os.getenv("ARTICLE_TITLE_TRANSLATION_PROCESSING_TIMEOUT_MINUTES", "30")
    )
    openai_news_summary_relevance_model: str = os.getenv(
        "OPENAI_NEWS_SUMMARY_RELEVANCE_MODEL",
        os.getenv(
            "OPENAI_NEWS_SUMMARY_REPAIR_MODEL",
            os.getenv("OPENAI_INTENT_MODEL", os.getenv("OPENAI_MODEL", "gpt-5-nano")),
        ),
    )
    openai_news_summary_relevance_max_completion_tokens: int = int(
        os.getenv("OPENAI_NEWS_SUMMARY_RELEVANCE_MAX_COMPLETION_TOKENS", "900")
    )
    news_summary_relevance_max_candidate_articles: int = int(
        os.getenv("NEWS_SUMMARY_RELEVANCE_MAX_CANDIDATE_ARTICLES", "100")
    )
    news_summary_relevance_batch_articles: int = int(
        os.getenv("NEWS_SUMMARY_RELEVANCE_BATCH_ARTICLES", "12")
    )
    news_summary_max_articles_for_prompt: int = int(
        os.getenv("NEWS_SUMMARY_MAX_ARTICLES_FOR_PROMPT", "8")
    )
    news_summary_vector_selection_enabled: bool = (
        os.getenv("NEWS_SUMMARY_VECTOR_SELECTION_ENABLED", "false").lower() == "true"
    )
    news_summary_vector_candidate_limit: int = int(
        os.getenv("NEWS_SUMMARY_VECTOR_CANDIDATE_LIMIT", "20")
    )
    news_summary_vector_expansion_enabled: bool = (
        os.getenv("NEWS_SUMMARY_VECTOR_EXPANSION_ENABLED", "false").lower() == "true"
    )
    news_summary_vector_expansion_include_sub_issues: bool = (
        os.getenv("NEWS_SUMMARY_VECTOR_EXPANSION_INCLUDE_SUB_ISSUES", "false").lower()
        == "true"
    )
    news_summary_vector_expansion_limit: int = int(
        os.getenv("NEWS_SUMMARY_VECTOR_EXPANSION_LIMIT", "50")
    )
    news_summary_vector_expansion_lookback_days: int = int(
        os.getenv("NEWS_SUMMARY_VECTOR_EXPANSION_LOOKBACK_DAYS", "3")
    )
    news_summary_hnsw_ef_search: int = int(
        os.getenv("NEWS_SUMMARY_HNSW_EF_SEARCH", "100")
    )
    news_summary_vector_mmr_lambda: float = float(
        os.getenv("NEWS_SUMMARY_VECTOR_MMR_LAMBDA", "0.7")
    )
    news_summary_root_max_articles: int = int(
        os.getenv("NEWS_SUMMARY_ROOT_MAX_ARTICLES", "8")
    )
    news_summary_sub_max_articles: int = int(
        os.getenv("NEWS_SUMMARY_SUB_MAX_ARTICLES", "5")
    )
    openai_news_summary_relevance_reasoning_effort: str = os.getenv(
        "OPENAI_NEWS_SUMMARY_RELEVANCE_REASONING_EFFORT",
        "minimal",
    )
    openai_news_summary_relevance_review_model: str = os.getenv(
        "OPENAI_NEWS_SUMMARY_RELEVANCE_REVIEW_MODEL",
        os.getenv(
            "OPENAI_NEWS_SUMMARY_MODEL",
            os.getenv("OPENAI_EXPLANATION_MODEL", os.getenv("OPENAI_MODEL", "gpt-5-mini")),
        ),
    )
    openai_news_summary_relevance_review_max_completion_tokens: int = int(
        os.getenv("OPENAI_NEWS_SUMMARY_RELEVANCE_REVIEW_MAX_COMPLETION_TOKENS", "600")
    )
    openai_news_summary_relevance_review_reasoning_effort: str = os.getenv(
        "OPENAI_NEWS_SUMMARY_RELEVANCE_REVIEW_REASONING_EFFORT",
        "minimal",
    )
    news_summary_relevance_llm_enabled: bool = (
        os.getenv("NEWS_SUMMARY_RELEVANCE_LLM_ENABLED", "false").lower() == "true"
    )
    openai_news_summary_timeout_seconds: float = float(
        os.getenv("OPENAI_NEWS_SUMMARY_TIMEOUT_SECONDS", "20")
    )
    news_summary_generation_enabled: bool = (
        os.getenv("NEWS_SUMMARY_GENERATION_ENABLED", "true").lower() == "true"
    )
    news_summary_root_limit_per_country: int = int(
        os.getenv("NEWS_SUMMARY_ROOT_LIMIT_PER_COUNTRY", "3")
    )
    openai_weather_qa_model: str = os.getenv(
        "OPENAI_WEATHER_QA_MODEL",
        os.getenv("OPENAI_EXPLANATION_MODEL", os.getenv("OPENAI_MODEL", "gpt-5-mini")),
    )
    openai_weather_qa_max_completion_tokens: int = int(
        os.getenv("OPENAI_WEATHER_QA_MAX_COMPLETION_TOKENS", "512")
    )
    openai_weather_qa_reasoning_effort: str = os.getenv(
        "OPENAI_WEATHER_QA_REASONING_EFFORT",
        "low",
    )
    openai_general_qa_model: str = os.getenv(
        "OPENAI_GENERAL_QA_MODEL",
        os.getenv("OPENAI_EXPLANATION_MODEL", os.getenv("OPENAI_MODEL", "gpt-5-mini")),
    )
    openai_general_qa_max_completion_tokens: int = int(
        os.getenv("OPENAI_GENERAL_QA_MAX_COMPLETION_TOKENS", "512")
    )
    openai_general_qa_reasoning_effort: str = os.getenv(
        "OPENAI_GENERAL_QA_REASONING_EFFORT",
        "low",
    )
    brave_search_api_key: str = os.getenv("BRAVE_SEARCH_API_KEY", "")
    brave_search_url: str = os.getenv(
        "BRAVE_SEARCH_URL",
        "https://api.search.brave.com/res/v1/web/search",
    )
    brave_search_timeout_seconds: float = float(
        os.getenv("BRAVE_SEARCH_TIMEOUT_SECONDS", "8")
    )
    company_context_draft_max_results: int = int(
        os.getenv("COMPANY_CONTEXT_DRAFT_MAX_RESULTS", "8")
    )
    embedding_model_warmup_enabled: bool = (
        os.getenv("EMBEDDING_MODEL_WARMUP_ENABLED", "true").lower() == "true"
    )
    embedding_model_warmup_required: bool = (
        os.getenv("EMBEDDING_MODEL_WARMUP_REQUIRED", "false").lower() == "true"
    )
    embedding_model_name: str = os.getenv(
        "EMBEDDING_MODEL_NAME",
        "Qwen/Qwen3-Embedding-0.6B",
    )
    embedding_model_local_files_only: bool = (
        os.getenv("EMBEDDING_MODEL_LOCAL_FILES_ONLY", "false").lower() == "true"
    )
    embedding_model_cache_folder: str = os.getenv("EMBEDDING_MODEL_CACHE_FOLDER", "")
    openai_company_context_draft_model: str = os.getenv(
        "OPENAI_COMPANY_CONTEXT_DRAFT_MODEL",
        os.getenv("OPENAI_EXPLANATION_MODEL", os.getenv("OPENAI_MODEL", "gpt-5-mini")),
    )
    openai_company_context_draft_max_completion_tokens: int = int(
        os.getenv("OPENAI_COMPANY_CONTEXT_DRAFT_MAX_COMPLETION_TOKENS", "900")
    )
    openai_company_context_draft_reasoning_effort: str = os.getenv(
        "OPENAI_COMPANY_CONTEXT_DRAFT_REASONING_EFFORT",
        "minimal",
    )
    openai_company_context_draft_timeout_seconds: float = float(
        os.getenv("OPENAI_COMPANY_CONTEXT_DRAFT_TIMEOUT_SECONDS", "20")
    )
    issue_country_perspective_max_results: int = int(
        os.getenv("ISSUE_COUNTRY_PERSPECTIVE_MAX_RESULTS", "6")
    )
    openai_issue_country_perspective_model: str = os.getenv(
        "OPENAI_ISSUE_COUNTRY_PERSPECTIVE_MODEL",
        os.getenv("OPENAI_INTENT_MODEL", os.getenv("OPENAI_MODEL", "gpt-5-nano")),
    )
    openai_issue_country_perspective_max_completion_tokens: int = int(
        os.getenv("OPENAI_ISSUE_COUNTRY_PERSPECTIVE_MAX_COMPLETION_TOKENS", "700")
    )
    openai_issue_country_perspective_reasoning_effort: str = os.getenv(
        "OPENAI_ISSUE_COUNTRY_PERSPECTIVE_REASONING_EFFORT",
        "minimal",
    )
    openai_issue_country_perspective_timeout_seconds: float = float(
        os.getenv("OPENAI_ISSUE_COUNTRY_PERSPECTIVE_TIMEOUT_SECONDS", "20")
    )
    youtube_api_key: str = os.getenv("YOUTUBE_API_KEY", os.getenv("GOOGLE_API_KEY", ""))
    youtube_search_url: str = os.getenv(
        "YOUTUBE_SEARCH_URL",
        "https://www.googleapis.com/youtube/v3/search",
    )
    youtube_related_video_max_candidates: int = int(
        os.getenv("YOUTUBE_RELATED_VIDEO_MAX_CANDIDATES", "10")
    )
    youtube_related_video_recent_days: int = int(
        os.getenv("YOUTUBE_RELATED_VIDEO_RECENT_DAYS", "90")
    )
    youtube_related_video_fallback_days: int = int(
        os.getenv("YOUTUBE_RELATED_VIDEO_FALLBACK_DAYS", "365")
    )
    youtube_related_video_embeddable_only: bool = (
        os.getenv("YOUTUBE_RELATED_VIDEO_EMBEDDABLE_ONLY", "false").lower() == "true"
    )
    openai_video_filter_model: str = os.getenv(
        "OPENAI_VIDEO_FILTER_MODEL",
        os.getenv("OPENAI_INTENT_MODEL", os.getenv("OPENAI_MODEL", "gpt-5-nano")),
    )
    openai_video_filter_max_completion_tokens: int = int(
        os.getenv("OPENAI_VIDEO_FILTER_MAX_COMPLETION_TOKENS", "700")
    )
    openai_video_filter_reasoning_effort: str = os.getenv(
        "OPENAI_VIDEO_FILTER_REASONING_EFFORT",
        "minimal",
    )
    weather_speech_cache_enabled: bool = (
        os.getenv("WEATHER_SPEECH_CACHE_ENABLED", "true").lower() == "true"
    )
    weather_speech_cache_ttl_seconds: int = int(
        os.getenv("WEATHER_SPEECH_CACHE_TTL_SECONDS", "1200")
    )
    weather_speech_cache_version: str = os.getenv("WEATHER_SPEECH_CACHE_VERSION", "v1")
    openai_timeout_seconds: float = float(os.getenv("OPENAI_TIMEOUT_SECONDS", "8"))
    chat_intent_min_confidence: float = float(
        os.getenv("CHAT_INTENT_MIN_CONFIDENCE", "0.6")
    )
    chat_intent_cache_enabled: bool = (
        os.getenv("CHAT_INTENT_CACHE_ENABLED", "true").lower() == "true"
    )
    chat_intent_cache_ttl_seconds: int = int(
        os.getenv("CHAT_INTENT_CACHE_TTL_SECONDS", "86400")
    )
    chat_intent_cache_min_confidence: float = float(
        os.getenv("CHAT_INTENT_CACHE_MIN_CONFIDENCE", "0.8")
    )
    chat_intent_cache_version: str = os.getenv("CHAT_INTENT_CACHE_VERSION", "v1")
    redis_timeout_ms: int = int(os.getenv("REDIS_TIMEOUT_MS", "50"))
    cors_origins: list[str] = field(
        default_factory=lambda: _split_csv(
            os.getenv(
                "AI_SERVICE_CORS_ORIGINS",
                "http://localhost:3000,http://127.0.0.1:3000",
            )
        )
    )
    postgres_host: str = os.getenv("POSTGRES_HOST", "localhost")
    postgres_port: int = int(os.getenv("POSTGRES_PORT", "5432"))
    postgres_db: str = os.getenv("POSTGRES_DB", "earth")
    postgres_user: str = os.getenv("POSTGRES_USER", "earth")
    postgres_password: str = os.getenv("POSTGRES_PASSWORD", "earth")
    redis_host: str = os.getenv("REDIS_HOST", "localhost")
    redis_port: int = int(os.getenv("REDIS_PORT", "6379"))
    redis_password: str = os.getenv("REDIS_PASSWORD", "")
    # 뉴스 수집 API 키 — .env 파일에 넣고 .gitignore에 .env 추가 필수
    # 한국은 네이버 크롤링 방식이라 API 키 불필요
    nyt_api_key:   str = os.getenv("NYT_API_KEY", "")
    gnews_api_key: str = os.getenv("GNEWS_API_KEY", "")
    collect_country_kr: bool = os.getenv("COLLECT_COUNTRY_KR", "true").lower() == "true"
    collect_country_jp: bool = os.getenv("COLLECT_COUNTRY_JP", "true").lower() == "true"
    collect_country_us: bool = os.getenv("COLLECT_COUNTRY_US", "true").lower() == "true"
    collect_country_sa: bool = os.getenv("COLLECT_COUNTRY_SA", "true").lower() == "true"
    collect_country_cn: bool = os.getenv("COLLECT_COUNTRY_CN", "true").lower() == "true"
    collect_country_in: bool = os.getenv("COLLECT_COUNTRY_IN", "true").lower() == "true"
    collect_country_br: bool = os.getenv("COLLECT_COUNTRY_BR", "true").lower() == "true"
    collect_country_au: bool = os.getenv("COLLECT_COUNTRY_AU", "true").lower() == "true"
    collect_country_ru: bool = os.getenv("COLLECT_COUNTRY_RU", "true").lower() == "true"
    collect_country_gb: bool = os.getenv("COLLECT_COUNTRY_GB", "true").lower() == "true"
    collect_country_no: bool = os.getenv("COLLECT_COUNTRY_NO", "true").lower() == "true"
    collect_country_eg: bool = os.getenv("COLLECT_COUNTRY_EG", "true").lower() == "true"
    collect_country_ir: bool = os.getenv("COLLECT_COUNTRY_IR", "true").lower() == "true"
    clustering_visualization_enabled: bool = (
        os.getenv("CLUSTERING_VISUALIZATION_ENABLED", "false").lower() == "true"
    )
    clustering_labeling_enabled: bool = (
        os.getenv("CLUSTERING_LABELING_ENABLED", "false").lower() == "true"
    )
    pipeline_scheduler_enabled: bool = (
        os.getenv("PIPELINE_SCHEDULER_ENABLED", "false").lower() == "true"
    )


settings = Settings()
