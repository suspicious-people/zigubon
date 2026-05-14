from app.jobs import on_demand_article_title_translation as job


def test_on_demand_title_translation_updates_successful_translation(monkeypatch):
    updated: dict[str, str] = {}
    failed: list[str] = []

    monkeypatch.setattr(
        job,
        "find_article_title_translation_state",
        lambda article_id: {
            "id": article_id,
            "status": "PROCESSING",
            "title": "Toyota announces new model",
            "language": "en",
        },
    )
    monkeypatch.setattr(
        job,
        "translate_titles_to_ko",
        lambda items: {0: "토요타, 신형 모델 발표"},
    )
    monkeypatch.setattr(
        job,
        "update_article_translated_titles",
        lambda translations: updated.update(translations) or len(translations),
    )
    monkeypatch.setattr(
        job,
        "mark_article_title_translation_failures",
        lambda article_ids: failed.extend(article_ids) or len(article_ids),
    )

    job.run_on_demand_article_title_translation("article-1")

    assert updated == {"article-1": "토요타, 신형 모델 발표"}
    assert failed == []


def test_on_demand_title_translation_marks_failure_when_translation_is_missing(
    monkeypatch,
):
    failed: list[str] = []

    monkeypatch.setattr(
        job,
        "find_article_title_translation_state",
        lambda article_id: {
            "id": article_id,
            "status": "PROCESSING",
            "title": "Toyota announces new model",
            "language": "en",
        },
    )
    monkeypatch.setattr(job, "translate_titles_to_ko", lambda items: {})
    monkeypatch.setattr(
        job,
        "mark_article_title_translation_failures",
        lambda article_ids: failed.extend(article_ids) or len(article_ids),
    )

    job.run_on_demand_article_title_translation("article-1")

    assert failed == ["article-1"]


def test_on_demand_title_translation_skips_when_status_changed(monkeypatch):
    calls: list[str] = []

    monkeypatch.setattr(
        job,
        "find_article_title_translation_state",
        lambda article_id: {
            "id": article_id,
            "status": "COMPLETED",
            "title": "Toyota announces new model",
            "language": "en",
        },
    )
    monkeypatch.setattr(
        job,
        "translate_titles_to_ko",
        lambda items: calls.append("translated") or {},
    )

    job.run_on_demand_article_title_translation("article-1")

    assert calls == []


def test_on_demand_title_translation_marks_failure_when_exception_occurs(
    monkeypatch,
):
    failure_details: list[str] = []

    monkeypatch.setattr(
        job,
        "find_article_title_translation_state",
        lambda article_id: {
            "id": article_id,
            "status": "PROCESSING",
            "title": "Toyota announces new model",
            "language": "en",
        },
    )

    def raise_translation_error(items):
        raise RuntimeError("boom")

    monkeypatch.setattr(job, "translate_titles_to_ko", raise_translation_error)
    monkeypatch.setattr(
        job,
        "mark_article_title_translation_failures",
        lambda article_ids, detail=None: failure_details.append(detail or "") or len(article_ids),
    )

    job.run_on_demand_article_title_translation("article-1")

    assert failure_details == ["On-demand title translation failed: RuntimeError"]
