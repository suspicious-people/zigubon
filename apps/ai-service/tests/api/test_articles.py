from types import SimpleNamespace

from fastapi.testclient import TestClient

from app.api import articles as articles_api
from app.main import app


client = TestClient(app)


def test_title_translation_request_transitions_pending_and_enqueues_job(
    monkeypatch,
):
    article_id = "11111111-1111-1111-1111-111111111111"
    jobs: list[str] = []

    monkeypatch.setattr(
        articles_api,
        "find_article_title_translation_state",
        lambda requested_id: {
            "id": requested_id,
            "status": "PENDING",
        },
    )
    monkeypatch.setattr(
        articles_api,
        "transition_article_title_translation_to_processing",
        lambda requested_id, retry_failed=False: {
            "id": requested_id,
            "previous_status": "PENDING",
            "status": "PROCESSING",
        },
    )
    monkeypatch.setattr(
        articles_api,
        "run_on_demand_article_title_translation",
        lambda requested_id: jobs.append(requested_id),
    )

    response = client.post(f"/articles/{article_id}/title-translation/request")

    assert response.status_code == 200
    assert response.json() == {
        "article_id": article_id,
        "previous_status": "PENDING",
        "next_status": "PROCESSING",
        "job_created": True,
        "duplicate_prevented": False,
        "retryable": False,
    }
    assert jobs == [article_id]


def test_title_translation_request_does_not_enqueue_when_already_processing(
    monkeypatch,
):
    article_id = "22222222-2222-2222-2222-222222222222"
    jobs: list[str] = []

    monkeypatch.setattr(
        articles_api,
        "find_article_title_translation_state",
        lambda requested_id: {
            "id": requested_id,
            "status": "PROCESSING",
        },
    )
    monkeypatch.setattr(
        articles_api,
        "transition_article_title_translation_to_processing",
        lambda requested_id, retry_failed=False: None,
    )
    monkeypatch.setattr(
        articles_api,
        "run_on_demand_article_title_translation",
        lambda requested_id: jobs.append(requested_id),
    )

    response = client.post(f"/articles/{article_id}/title-translation/request")

    assert response.status_code == 200
    assert response.json() == {
        "article_id": article_id,
        "previous_status": "PROCESSING",
        "next_status": "PROCESSING",
        "job_created": False,
        "duplicate_prevented": True,
        "retryable": False,
    }
    assert jobs == []


def test_title_translation_request_reports_failed_retryability(monkeypatch):
    article_id = "33333333-3333-3333-3333-333333333333"

    monkeypatch.setattr(
        articles_api,
        "settings",
        SimpleNamespace(article_title_translation_retry_failed=True),
    )
    monkeypatch.setattr(
        articles_api,
        "find_article_title_translation_state",
        lambda requested_id: {
            "id": requested_id,
            "status": "FAILED",
        },
    )
    monkeypatch.setattr(
        articles_api,
        "transition_article_title_translation_to_processing",
        lambda requested_id, retry_failed=False: None,
    )

    response = client.post(f"/articles/{article_id}/title-translation/request")

    assert response.status_code == 200
    assert response.json()["next_status"] == "FAILED"
    assert response.json()["job_created"] is False
    assert response.json()["retryable"] is True


def test_title_translation_request_logs_on_demand_metrics(monkeypatch):
    article_id = "55555555-5555-5555-5555-555555555555"
    logged_messages: list[str] = []

    def fake_log_info(message: str, *args: object) -> None:
        logged_messages.append(message % args)

    monkeypatch.setattr(articles_api.logger, "info", fake_log_info)
    monkeypatch.setattr(
        articles_api,
        "find_article_title_translation_state",
        lambda requested_id: {
            "id": requested_id,
            "status": "PENDING",
        },
    )
    monkeypatch.setattr(
        articles_api,
        "transition_article_title_translation_to_processing",
        lambda requested_id, retry_failed=False: {
            "id": requested_id,
            "previous_status": "PENDING",
            "status": "PROCESSING",
        },
    )
    monkeypatch.setattr(
        articles_api,
        "run_on_demand_article_title_translation",
        lambda requested_id: None,
    )

    response = client.post(
        f"/articles/{article_id}/title-translation/request",
        headers={
            "x-chatbot-trace-id": "trace-1",
            "x-request-id": "request-1",
            "x-user-id": "user-1",
        },
    )

    assert response.status_code == 200
    metrics_log = "\n".join(logged_messages)
    assert "requested_article_id=55555555-5555-5555-5555-555555555555" in metrics_log
    assert "previous_status=PENDING" in metrics_log
    assert "next_status=PROCESSING" in metrics_log
    assert "job_created=True" in metrics_log
    assert "duplicate_prevented=False" in metrics_log


def test_title_translation_request_returns_not_found(monkeypatch):
    monkeypatch.setattr(
        articles_api,
        "find_article_title_translation_state",
        lambda requested_id: None,
    )

    response = client.post(
        "/articles/44444444-4444-4444-4444-444444444444/title-translation/request"
    )

    assert response.status_code == 404
