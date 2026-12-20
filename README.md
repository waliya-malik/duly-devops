# Duly: a DevOps lab project

Duly is a small task tracker. You add a task, and a **background worker** sends a reminder for it.

The app is small on purpose. The real project is everything **around** it: how the code is stored, packaged, tested, scanned for security problems, put on a cloud server and watched while it runs. That is what DevOps is.

## What we used, and why

| Requirement | Tool we used | What it does in this project |
|---|---|---|
| Version control | **Git + GitLab** | Stores the code and its history. Every push starts the pipeline. |
| Containerization | **Docker** | Packs each part of the app into a "container" that runs the same everywhere. |
| Orchestration | **Kubernetes (k3s)** | Runs the containers on the server, restarts them if they crash, keeps 2 copies of the website. |
| Infrastructure as Code | **Terraform** | Creates the AWS EC2 server from a text file instead of clicking around. |
| Configuration management | **Ansible** | Logs into the new server and installs Kubernetes on it automatically. |
| CI/CD | **GitLab CI** | Tests, scans, builds and deploys the app on every push. |
| Testing | **pytest + Playwright** | pytest checks the code; Playwright opens a real browser and clicks through the live site. |
| Monitoring | **Prometheus + Grafana + Loki** | Prometheus collects numbers, Loki collects logs, Grafana shows both as a dashboard. |
| Security (DevSecOps) | **SonarQube, Trivy, Gitleaks, Bandit, Semgrep, pip-audit, OWASP ZAP** | Code-level security on every push: leaked secrets (Gitleaks), unsafe Python (Bandit, Semgrep), vulnerable packages (pip-audit, Trivy), risky Terraform/Kubernetes settings (Trivy), code quality gate (SonarQube), image scan + SBOM (Trivy), live attack scan (ZAP). Plus non-root read-only containers, Pod Security "restricted", NetworkPolicies, security headers and a hardened server. |
| Scripts | **Bash scripts** in `scripts/` | One-command setup, deploy and teardown. |

## How the app works

```
  Browser
     │
     ▼
 ┌──────────┐   /api    ┌──────────┐        ┌────────────┐
 │ Frontend │ ────────▶ │ Backend  │ ─────▶ │ PostgreSQL │  (saves tasks)
 │ (nginx)  │           │ (FastAPI)│        └────────────┘
 └──────────┘           └────┬─────┘              ▲
                             │ "new task #41"     │ "reminder sent"
                             ▼                    │
                        ┌─────────┐         ┌──────────┐
                        │  Redis  │ ──────▶ │  Worker  │
                        │ (queue) │         │ (Python) │
                        └─────────┘         └──────────┘
```

1. You add a task on the website.
2. The **backend** saves it in the **database** and drops the task's number into a **queue** (Redis).
3. The **worker** picks it up from the queue and "sends" the reminder. Here that means writing a log line; a real app would send an email.
4. The website shows **Reminder sent** next to the task.

## How the code gets to the server

```
 git push ─▶ GitLab pipeline:
             test ─▶ code security ─▶ SonarQube ─▶ build images ─▶ Trivy ─▶ deploy to EC2 ─▶ Playwright ─▶ ZAP
             (Gitleaks, Bandit, Semgrep, pip-audit, Trivy IaC)
                                                             │
                     Terraform made this server ──▶  [ AWS EC2: k3s Kubernetes ]
                     Ansible set it up                 app + Prometheus + Grafana + Loki
```

## Folder map

```
backend/         Python API + worker, their tests and Dockerfile
frontend/        The website (one HTML file) and its Dockerfile
k8s/             Kubernetes files for the app
monitoring/      Kubernetes files for Prometheus, Grafana, Loki
terraform/       Creates the AWS server
ansible/         Sets the server up
scripts/         setup.sh, deploy.sh, teardown.sh, grafana-password.sh
tests/e2e/       Playwright browser tests
.gitlab-ci.yml   The pipeline
docker-compose.yml  Runs everything on your own computer
docs/            The step-by-step guide (start here)
```

## Step-by-step guide

Follow these in order:

1. [Install the tools](docs/01-tools.md)
2. [Run the app on your computer](docs/02-run-locally.md)
3. [Put the code on GitLab](docs/03-gitlab.md)
4. [Create the AWS server (Terraform + Ansible)](docs/04-aws-server.md)
5. [Set up the CI/CD pipeline](docs/05-pipeline.md)
6. [Monitoring with Grafana](docs/06-monitoring.md)
7. [Demo day, and deleting everything afterwards](docs/07-demo-and-cleanup.md)

## Words you will see

- **Container:** a packed-up program with everything it needs to run. Like a lunchbox: the same box works in any kitchen.
- **Image:** the recipe for a container. We build images, then run containers from them.
- **Registry:** a storage place for images. We use GitLab's built-in one.
- **Pod:** Kubernetes' name for a running container (or a few that belong together).
- **Deployment:** tells Kubernetes "keep 2 copies of this pod running, always".
- **Service:** a fixed name (like `backend`) that other pods use to find a pod.
- **Ingress:** the front door that lets internet traffic reach the website.
- **Pipeline:** a list of jobs GitLab runs automatically after every push.
- **EC2 instance:** a virtual computer rented from Amazon.
- **Security group:** the firewall around an EC2 instance: which ports are open.
- **Queue:** a waiting line. The backend puts jobs in, the worker takes them out.
