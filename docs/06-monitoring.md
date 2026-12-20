# Step 6: Monitoring with Grafana

Once the app is live, we need to **see** how it's doing: how many requests, any errors, what the worker is writing in its logs. Three tools work together:

| Tool | Job | Simple picture |
|---|---|---|
| **Prometheus** | Every 15 seconds it collects numbers: from `/metrics` on every backend and worker pod (requests, response time, tasks, reminders), from the node (CPU and memory of every container) and from **kube-state-metrics** (pod health, restarts). It also checks the **alert rules**. | A person with a clipboard writing down the meter readings, who rings a bell when one is wrong. |
| **Loki** + **Alloy** | Alloy reads the log files of our containers and sends each line to Loki, which stores them. | A filing cabinet for every message the app prints. |
| **Grafana** | Draws graphs from Prometheus and shows logs from Loki, on one dashboard. | The TV screen in the control room. |

All of them were installed by **Ansible** (`scripts/deploy-monitoring.sh` applies the files in `monitoring/`), separately from the CI/CD pipeline, so monitoring keeps working even when a deploy fails. Grafana is set up automatically with both data sources and a ready-made dashboard.

## 6.1 Open Grafana

1. Get the admin password (it was made randomly on the first deploy):

   ```bash
   bash scripts/grafana-password.sh
   ```

2. Open **http://<server-ip>:30300**, log in as `admin` with that password.
3. Go to **Dashboards → Duly → Duly overview**.

## 6.2 What the dashboard shows

| Panel | Where the number comes from |
|---|---|
| **Tasks created** / **Reminders sent** | `tasks_created_total` (backend) and `reminders_sent_total` (worker). Add a task and watch both go up. |
| **API pods up** | `up{job="backend"}`: green with 2 or more, red at 0. |
| **Response time** (p50 / p95) | `http_request_duration_seconds`, a histogram the backend fills for every request. |
| **API requests per second** | `http_requests_total`, one line per API route. |
| **CPU per pod** / **Memory per pod** | cAdvisor, built into the Kubernetes node (`container_cpu_usage_seconds_total`, `container_memory_working_set_bytes`). |
| **Pods ready** / **Container restarts** | kube-state-metrics (`kube_pod_status_ready`, `kube_pod_container_status_restarts_total`). This is the container health; restarts show Kubernetes healing crashed pods. |
| **Errors (5xx) per second** | Should stay at 0. |
| **Firing alerts** | Every alert that is firing right now (empty table = all good). |
| **App logs** | Live log lines from the backend and worker (Loki), including each `REMINDER:` line. |

## 6.3 Alerts

Prometheus checks these rules every 15 seconds (`monitoring/prometheus.yaml`, section `alerts.yml`):

| Alert | Fires when |
|---|---|
| **AppDown** | no backend pod answers for 1 minute |
| **WorkerDown** | the reminder worker is gone for 2 minutes |
| **HighCPU** | a pod uses more than 40% of a CPU core for 2 minutes |
| **HighMemory** | a container is above 90% of its memory limit for 5 minutes |
| **PodRestarting** | a pod restarted more than twice in 10 minutes |
| **SlowResponses** | 95% of API requests take longer than 1 second |
| **HighErrorRate** | more than 5% of API requests fail |

See them: Grafana's **Firing alerts** panel, or `kubectl -n monitoring port-forward svc/prometheus 9090` on the server and open **http://localhost:9090/alerts** (through an SSH tunnel: `ssh -i ~/.ssh/duly -L 9090:localhost:9090 ubuntu@<server-ip>`).

**Make AppDown fire (demo):**

```bash
kubectl -n taskapp scale deployment backend --replicas=0   # the HPA is paused while at 0
# wait ~1-2 minutes: "API pods up" turns red, AppDown appears under Firing alerts
kubectl -n taskapp scale deployment backend --replicas=2   # back to normal
```

## 6.4 Try it

- In Grafana's left menu choose **Explore → Prometheus** and type `rate(http_requests_total[1m])`. Click Run query.
- Choose **Explore → Loki** and type `{filename=~".*worker.*"} |= "REMINDER"` to see only the worker's reminders.

## Where the numbers come from

In `backend/app/main.py`:

```python
TASKS_CREATED = Counter("tasks_created_total", "Number of tasks created")
REQUEST_LATENCY = Histogram("http_request_duration_seconds", "Time to answer an HTTP request", ["method", "path"])
...
TASKS_CREATED.inc()                                   # +1 every time a task is created
REQUEST_LATENCY.labels(method, path).observe(seconds) # response time of every request
```

The `prometheus_client` library publishes these counters on the `/metrics` page, which is only reachable **inside** Kubernetes, never from the public website.

➡️ Next: [Demo day, and deleting everything afterwards](07-demo-and-cleanup.md)
