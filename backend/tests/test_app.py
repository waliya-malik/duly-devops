import pytest
from fastapi.testclient import TestClient

from app import main, worker


@pytest.fixture
def client(monkeypatch):
    queued = []
    monkeypatch.setattr(main, "enqueue", queued.append)  # fake Redis
    with TestClient(main.app) as c:
        c.queued = queued
        yield c


def test_health(client):
    assert client.get("/api/health").json() == {"status": "ok"}


def test_create_list_update_delete(client):
    r = client.post("/api/tasks", json={"title": "Write report", "due_at": "2026-12-20T10:00:00"})
    assert r.status_code == 201
    task = r.json()
    assert task["title"] == "Write report" and task["done"] is False
    assert client.queued == [task["id"]]  # the task was handed to the worker

    assert any(t["id"] == task["id"] for t in client.get("/api/tasks").json())

    r = client.patch(f"/api/tasks/{task['id']}", json={"done": True})
    assert r.json()["done"] is True

    assert client.delete(f"/api/tasks/{task['id']}").status_code == 204
    assert client.delete(f"/api/tasks/{task['id']}").status_code == 404


@pytest.mark.parametrize("title", ["", "x" * 201])
def test_rejects_bad_title(client, title):
    assert client.post("/api/tasks", json={"title": title}).status_code == 422


def test_worker_sends_reminder_once(client):
    task_id = client.post("/api/tasks", json={"title": "Pay rent"}).json()["id"]
    assert worker.handle(task_id) is True
    assert worker.handle(task_id) is False  # no duplicate reminder
    assert worker.handle(999999) is False  # unknown task is ignored
    task = next(t for t in client.get("/api/tasks").json() if t["id"] == task_id)
    assert task["reminded"] is True


def test_metrics_exposed(client):
    client.post("/api/tasks", json={"title": "Check metrics"})
    text = client.get("/metrics/").text
    assert "tasks_created_total" in text
    assert "http_request_duration_seconds_bucket" in text  # response time, for Grafana and alerts
