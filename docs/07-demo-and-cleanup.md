# Step 7: Demo day, and deleting everything afterwards

## 7.1 A 10-minute demo script

Have these tabs open: **GitHub → Actions**, **the live site** (`http://<server-ip>`), **Grafana**, **this repo's README**.

1. **The idea (1 min).** Show the README diagram: "A task tracker whose reminders are sent by a background worker through a queue."
2. **The live app (2 min).** Add a task. Point at the dark **Reminder worker** tile: the task waits in the queue, then turns lime and leaves. Its badge changes to "Reminder sent".
3. **Monitoring (2 min).** Switch to Grafana. "Reminders sent" just went up by one, and the worker's `REMINDER:` line is in the logs panel.
4. **CI/CD live (3 min).** Make a tiny visible change on a branch (for example the placeholder text in `frontend/index.html`), open a pull request, get it reviewed, merge it. Show the pipeline running: tests → security scans → SonarQube → build → Trivy → Docker Hub → deploy → Playwright → ZAP. Refresh the site: the change is live, with no downtime.
5. **Security catches a problem (2 min).** See 7.2.

## 7.2 Show security blocking bad code

**Trivy blocks a vulnerable image.** On a branch, change the first line of `backend/Dockerfile` (both `FROM` lines) to an old image:

```dockerfile
FROM python:3.8-slim-buster
```

Push it. The `trivy-images` job turns **red** and lists HIGH/CRITICAL vulnerabilities, and the pipeline never reaches `deploy`. Don't merge it; delete the branch afterwards.

**SonarQube flags unsafe code.** On a branch, add this to `backend/app/main.py`:

```python
DB_PASSWORD = "admin123"   # hard-coded secret, SonarQube will flag it
```

The SonarQube report shows a **security hotspot** for the hard-coded password.

**Gitleaks blocks a leaked key.** On a branch, add a fake AWS key to any file, for example `backend/app/main.py`:

```python
AWS_KEY = "AKIAZ7QW3LN5TR8KXV2P"   # fake, only for the demo
```

Push it. The `gitleaks` job turns **red** before anything is built. Delete the branch afterwards: the key stays in that branch's git history.

**Bandit blocks unsafe Python.** On a branch, add an endpoint that runs user input as code:

```python
@app.get("/api/calc")
def calc(expr: str):
    return {"result": eval(expr)}   # Bandit B307: use of eval
```

The `bandit` and `semgrep` jobs turn **red**.

**Kubernetes refuses a root container.** On the server:

```bash
kubectl -n taskapp run evil --image=nginx --restart=Never
```

The pod is **rejected** with a `violates PodSecurity "restricted"` warning, because plain nginx wants to run as root.

**NetworkPolicy blocks a stranger.** A pod in another namespace cannot reach the database:

```bash
kubectl run probe --rm -it --image=busybox:1.36 --restart=Never -- nc -zv -w 3 postgres.taskapp 5432
```

It times out: only the backend and worker are allowed to talk to PostgreSQL.

## 7.3 Show scaling and self-healing

**Self-healing: Kubernetes replaces a killed pod.**

```bash
kubectl -n taskapp get pods -l app=backend
kubectl -n taskapp delete pod <one-backend-pod-name>
kubectl -n taskapp get pods -l app=backend -w     # a new pod appears within seconds; Ctrl+C to stop
```

The website keeps working the whole time (the other copy serves it). In Grafana, **Pods ready** dips and comes back.

**Scaling by hand:**

```bash
kubectl -n taskapp scale deployment worker --replicas=3
kubectl -n taskapp get pods -l app=worker
kubectl -n taskapp scale deployment worker --replicas=1
```

**Automatic scaling (HPA):** the backend runs 2 to 5 copies, depending on CPU (`k8s/40-autoscaling.yaml`). Create load and watch it grow:

```bash
# terminal 1: watch the autoscaler
kubectl -n taskapp get hpa backend -w
# terminal 2: send lots of requests for 3 minutes
# (from the monitoring namespace: taskapp only accepts hardened pods, and its NetworkPolicy lets monitoring reach the API)
kubectl -n monitoring run load --rm -it --image=busybox:1.36 --restart=Never -- \
  sh -c 'end=$(($(date +%s)+180)); while [ $(date +%s) -lt $end ]; do wget -q -O- http://backend.taskapp:8000/api/tasks >/dev/null; done'
```

When the CPU target (60%) is passed, `REPLICAS` goes up. About 2 minutes after the load stops, it goes back down to 2. Grafana's **CPU per pod** panel shows the same.

## 7.4 Delete everything when you're done ⚠️

AWS keeps charging while the server exists. When the project is graded:

```bash
bash scripts/teardown.sh
```

That runs `terraform destroy`, which deletes the EC2 server, its disk, the Elastic IP, the security group, the key pair and the whole VPC. Everything Terraform made, it also removes.

Then double-check in the AWS console:

1. **EC2 → Instances**: no running instances (terminated ones disappear after an hour).
2. **EC2 → Volumes**: no leftover disks.
3. **EC2 → Elastic IPs** and **VPC → Your VPCs**: no `duly-` leftovers.
4. **Billing → Bills**: $0.00 this month.
5. Optional: **IAM → Users → terraform → Security credentials**, then deactivate and delete the access key.

Need it again later? `bash scripts/setup.sh` rebuilds it in about 5 minutes, and Ansible redeploys monitoring and (with `DOCKERHUB_USERNAME` set) the app. That's the whole point of Infrastructure as Code.
