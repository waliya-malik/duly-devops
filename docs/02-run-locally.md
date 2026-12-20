# Step 2: Run the app on your computer

Before any cloud server, we make sure the app works on our own laptop. **Docker Compose** starts all 5 parts (frontend, backend, worker, database, queue) with one command.

## 2.1 Start everything

In a terminal, inside the project folder:

```bash
docker compose up --build
```

- `--build` means "build our images first".
- The first time takes a few minutes (it downloads Python, PostgreSQL, Redis…).
- Leave this terminal open; it shows the live logs of every part.

Open **http://localhost:8080** in your browser. Add a task. After a moment the **Reminder worker** tile picks it up and the task gets a lime ✉ "Reminder sent" badge.

In the logs you will see the worker's line, for example:

```
worker-1  | ... INFO worker REMINDER: task 1 'Submit the lab report' (2026-12-20T10:00:00)
```

That is the whole chain working: website → backend → Redis queue → worker → database → website.

Stop everything with `Ctrl + C`, then `docker compose down`.

## 2.2 Run the unit tests

These test the backend code without needing a database (they use a temporary SQLite file).

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
pytest -v
```

You should see `6 passed`.

## 2.3 Run the browser tests (Playwright)

With `docker compose up` running in another terminal:

```bash
pip install -r tests/e2e/requirements.txt
python -m playwright install --with-deps chromium
pytest tests/e2e --base-url http://localhost:8080
```

Playwright opens a hidden Chrome, adds a task, ticks it, deletes it, and waits for the worker's reminder. You should see `3 passed`.

## 2.4 (Optional) SonarQube on your laptop

```bash
docker compose --profile sonar up sonarqube
```

Open **http://localhost:9000** (login `admin` / `admin`, then change the password). This needs about 2 GB of free memory. For the pipeline we use SonarQube Cloud instead (step 5), because GitHub Actions can't reach your laptop.

➡️ Next: [Put the code on GitHub](03-github.md)
