"""The Task Tracker API (FastAPI).

Every new task is also pushed onto a Redis queue, so the worker can send a reminder for it.
"""
import logging
import os
import time
from contextlib import asynccontextmanager
from datetime import datetime

import redis
from fastapi import FastAPI, HTTPException, Request
from prometheus_client import Counter, Histogram, make_asgi_app
from pydantic import BaseModel, Field

from .db import SessionLocal, Task, init_db

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s api %(message)s")
log = logging.getLogger("api")

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
QUEUE_NAME = "reminders"
redis_client = redis.from_url(REDIS_URL)  # connects lazily, on first use

# Prometheus metrics (shown in Grafana)
TASKS_CREATED = Counter("tasks_created_total", "Number of tasks created")
HTTP_REQUESTS = Counter("http_requests_total", "HTTP requests", ["method", "path", "status"])
REQUEST_LATENCY = Histogram(
    "http_request_duration_seconds", "Time to answer an HTTP request (response time)", ["method", "path"],
    buckets=(0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5),
)


def enqueue(task_id: int) -> None:
    """Hand the task to the worker through Redis."""
    redis_client.rpush(QUEUE_NAME, task_id)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(title="Task Tracker", lifespan=lifespan)
app.mount("/metrics", make_asgi_app())  # not under /api, so the public website never exposes it


@app.middleware("http")
async def count_requests(request: Request, call_next):
    start = time.perf_counter()
    response = await call_next(request)
    route = request.scope.get("route")
    # use the route template (/api/tasks/{task_id}), not the real URL, so the metric stays small
    path = route.path if route else "other"
    HTTP_REQUESTS.labels(request.method, path, response.status_code).inc()
    REQUEST_LATENCY.labels(request.method, path).observe(time.perf_counter() - start)
    return response


class TaskIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    due_at: datetime | None = None


class TaskUpdate(BaseModel):
    done: bool


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/tasks")
def list_tasks():
    with SessionLocal() as db:
        return [t.to_dict() for t in db.query(Task).order_by(Task.id.desc()).all()]


@app.post("/api/tasks", status_code=201)
def create_task(body: TaskIn):
    with SessionLocal() as db:
        task = Task(title=body.title.strip(), due_at=body.due_at)
        db.add(task)
        db.commit()
    TASKS_CREATED.inc()
    try:
        enqueue(task.id)
    except redis.RedisError:
        # the task is already saved; a missing reminder should not fail the request
        log.exception("could not queue reminder for task %s", task.id)
    log.info("created task %s", task.id)
    return task.to_dict()


@app.patch("/api/tasks/{task_id}")
def update_task(task_id: int, body: TaskUpdate):
    with SessionLocal() as db:
        task = db.get(Task, task_id)
        if task is None:
            raise HTTPException(404, "Task not found")
        task.done = body.done
        db.commit()
        return task.to_dict()


@app.delete("/api/tasks/{task_id}", status_code=204)
def delete_task(task_id: int):
    with SessionLocal() as db:
        task = db.get(Task, task_id)
        if task is None:
            raise HTTPException(404, "Task not found")
        db.delete(task)
        db.commit()
