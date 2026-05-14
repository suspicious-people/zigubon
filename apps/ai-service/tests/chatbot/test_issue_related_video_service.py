from types import SimpleNamespace

from app.chatbot import issue_related_video_service as service


def _candidate(video_id: str, title: str) -> service.CandidateVideo:
    return service.CandidateVideo(
        videoId=video_id,
        title=title,
        channelTitle="테스트 채널",
        description="",
        publishedAt="2026-05-12T00:00:00Z",
        thumbnailUrl="https://example.com/thumb.jpg",
        url=f"https://www.youtube.com/watch?v={video_id}",
        embedUrl=f"https://www.youtube.com/embed/{video_id}",
        query="한국 반도체 수출 회복",
    )


def test_find_issue_related_videos_uses_llm_filter(monkeypatch):
    monkeypatch.setattr(
        service,
        "settings",
        SimpleNamespace(
            llm_provider="openai",
            gms_key="test-key",
            openai_video_filter_model="gpt-test",
            openai_video_filter_reasoning_effort="minimal",
            openai_video_filter_max_completion_tokens=256,
            openai_timeout_seconds=1,
            gms_chat_completions_url="https://example.com/chat",
        ),
    )
    monkeypatch.setattr(
        service,
        "_search_youtube_videos_with_fallbacks",
        lambda queries, trace_id=None: [
            _candidate("direct", "한국 반도체 수출 회복, 시장 전망 분석"),
            _candidate("other", "축구 경기 하이라이트"),
        ],
    )
    monkeypatch.setattr(
        service,
        "_request_video_filter",
        lambda request_payload, candidates, trace_id=None: {
            "choices": [
                {
                    "message": {
                        "content": '{"videos":[{"videoId":"direct","relevanceScore":0.92,"reason":"이슈 제목과 직접 관련됩니다."}]}'
                    }
                }
            ]
        },
    )

    result = service.find_issue_related_videos(
        service.IssueRelatedVideosRequest(issueTitle="한국 반도체 수출 회복"),
    )

    assert [video.videoId for video in result.videos] == ["direct"]
    assert result.videos[0].relevanceScore == 0.92


def test_keyword_fallback_filters_unrelated_candidates(monkeypatch):
    monkeypatch.setattr(
        service,
        "settings",
        SimpleNamespace(llm_provider="stub", gms_key=""),
    )
    monkeypatch.setattr(
        service,
        "_search_youtube_videos_with_fallbacks",
        lambda queries, trace_id=None: [
            _candidate("direct", "한국 반도체 수출 회복 뉴스"),
            _candidate("other", "게임 출시 트레일러"),
        ],
    )

    result = service.find_issue_related_videos(
        service.IssueRelatedVideosRequest(issueTitle="한국 반도체 수출 회복"),
    )

    assert [video.videoId for video in result.videos] == ["direct"]


def test_keyword_fallback_returns_up_to_ten_videos(monkeypatch):
    monkeypatch.setattr(
        service,
        "settings",
        SimpleNamespace(llm_provider="stub", gms_key=""),
    )
    monkeypatch.setattr(
        service,
        "_search_youtube_videos_with_fallbacks",
        lambda queries, trace_id=None: [
            _candidate(f"direct-{index}", f"한국 반도체 수출 회복 뉴스 {index}")
            for index in range(12)
        ],
    )

    result = service.find_issue_related_videos(
        service.IssueRelatedVideosRequest(issueTitle="한국 반도체 수출 회복"),
    )

    assert len(result.videos) == 10
    assert [video.videoId for video in result.videos] == [
        f"direct-{index}" for index in range(10)
    ]


def test_build_search_queries_starts_with_issue_title():
    request = service.IssueRelatedVideosRequest(issueTitle="  한국 반도체 수출 회복  ")

    assert service._build_search_queries(request)[:3] == [
        "한국 반도체 수출 회복",
        "한국 반도체 수출 회복 뉴스",
        "한국 반도체 수출 회복 news",
    ]
