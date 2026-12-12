# Step 6: Monitoring with Grafana

Once the app is live, we need to **see** how it's doing: how many requests, any errors, what the worker is writing in its logs. Three tools work together:

| Tool | Job | Simple picture |
|---|---|---|
| **Prometheus** | Every 15 seconds it visits `/metrics` on the backend and the worker and saves the numbers. | A person with a clipboard writing down the meter readings. |
| **Loki** + **Alloy** | Alloy reads the log files of our containers and sends each line to Loki, which stores them. | A filing cabinet for every message the app prints. |
| **Grafana** | Draws graphs from Prometheus and shows logs from Loki, on one dashboard. | The TV screen in the control room. |

All of them were installed by the deploy step (the files in `monitoring/`). Grafana is set up automatically with both data sources and a ready-made dashboard.

## 6.1 Open Grafana

1. Get the admin password (it was made randomly on the first deploy):

   ```bash
   bash scripts/grafana-password.sh
   ```

2. Open **http://<server-ip>:30300**, log in as `admin` with that password.
3. Go to **Dashboards → Duly → Duly overview**.

## 6.2 What the dashboard shows

- **Tasks created**: from the counter `tasks_created_total` in the backend.
- **Reminders sent by the worker**: from `reminders_sent_total` in the worker. Add a task and watch it go up by one a few seconds later.
- **API requests per second**: from `http_requests_total`, one line per API route.
- **Errors (5xx) per second**: should stay at 0.
- **App logs**: the live log lines from the backend and worker, including each `REMINDER:` line.

## 6.3 Try it

- In Grafana's left menu choose **Explore → Prometheus** and type `rate(http_requests_total[1m])`. Click Run query.
- Choose **Explore → Loki** and type `{filename=~".*worker.*"} |= "REMINDER"` to see only the worker's reminders.

## Where the numbers come from

In `backend/app/main.py`:

```python
TASKS_CREATED = Counter("tasks_created_total", "Number of tasks created")
...
TASKS_CREATED.inc()   # +1 every time a task is created
```

The `prometheus_client` library publishes these counters on the `/metrics` page, which is only reachable **inside** Kubernetes, never from the public website.

➡️ Next: [Demo day, and deleting everything afterwards](07-demo-and-cleanup.md)
