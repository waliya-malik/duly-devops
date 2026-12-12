"""The background worker.

It waits for task IDs on the Redis queue and sends a reminder for each one.
Here "sending" means writing a log line; in a real app this is where an email would go out.
"""
import logging
import os

import redis
from prometheus_client import Counter, start_http_server

from .db import SessionLocal, Task, init_db

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s worker %(message)s")
log = logging.getLogger("worker")

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
QUEUE_NAME = "reminders"
REMINDERS_SENT = Counter("reminders_sent_total", "Number of reminders sent")


def handle(task_id: int) -> bool:
    """Send the reminder for one task. Returns True if a reminder was sent."""
    with SessionLocal() as db:
        task = db.get(Task, task_id)
        if task is None or task.reminded:
            return False
        due = task.due_at.isoformat() if task.due_at else "no due date"
        log.info("REMINDER: task %s '%s' (%s)", task.id, task.title, due)
        task.reminded = True
        db.commit()
    REMINDERS_SENT.inc()
    return True


def main() -> None:
    init_db()
    start_http_server(8001)  # Prometheus reads worker metrics from :8001/metrics
    queue = redis.from_url(REDIS_URL)
    log.info("worker started, waiting for tasks")
    while True:
        item = queue.blpop(QUEUE_NAME, timeout=5)  # waits up to 5s for a new task
        if item:
            try:
                handle(int(item[1]))
            except Exception:
                log.exception("failed to handle %r", item)


if __name__ == "__main__":
    main()
