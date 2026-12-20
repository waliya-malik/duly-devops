# Duly: a DevOps lab project

Duly is a small task tracker. You add a task, and a **background worker** sends a reminder for it.

The app is small on purpose. The real project is everything **around** it: how the code is stored, packaged, tested, scanned for security problems, put on a cloud server and watched while it runs. That is what DevOps is.

## What we used, and why

| Requirement | Tool we used | What it does in this project |
|---|---|---|
| Version control | **Git + GitHub** | Stores the code and its history. Branches `main` / `dev` / `feature/*`, every change goes through a **pull request with review**. |
| Containerization | **Docker + Docker Hub** | Packs each part of the app into a "container" that runs the same everywhere. Images are stored on **Docker Hub**. `docker-compose.yml` runs all 3 tiers locally. |
| Orchestration | **Kubernetes (k3s)**, Minikube for local tests | Runs the containers, restarts them if they crash (self-healing), keeps 2 copies of the website and **auto-scales** the API from 2 to 5 copies (HPA). |
| Infrastructure as Code | **Terraform** | Creates the whole AWS setup from text files: **VPC, subnet, internet gateway, route table**, security group, EC2 server, Elastic IP. |
| Configuration management | **Ansible** | Sets the new server up with no manual steps: Docker, users, security hardening, Kubernetes, the monitoring stack and the app. |
| CI/CD | **GitHub Actions** | On every push and pull request: tests, security scans, SonarQube, build, Trivy, UI tests, push to Docker Hub, deploy to EC2. |
| Testing | **pytest + Playwright** | pytest checks the code; Playwright opens a real browser and clicks through the live site. |
| Monitoring | **Prometheus + Grafana + Loki** (+ kube-state-metrics) | CPU, memory, response time, pod health, logs on one dashboard, plus **alerts** (AppDown, HighCPU, ...). |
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

## Architecture

```mermaid
flowchart TB
  dev([Developer]) -->|feature branch → pull request → review| gh[(GitHub repo)]
  gh -->|push / PR| ci

  subgraph ci [GitHub Actions: CI/CD + DevSecOps]
    direction LR
    t[pytest] --> sec[Gitleaks · Bandit · Semgrep<br/>pip-audit · Trivy IaC] --> sq[SonarQube<br/>Quality Gate] --> b[docker build] --> tv[Trivy image<br/>+ SBOM] --> pw[Playwright] --> push[push]
  end

  push --> hub[(Docker Hub<br/>duly-backend · duly-frontend)]
  ci -->|main: SSH deploy| k3s

  tf[Terraform] -->|creates| aws
  an[Ansible] -->|configures: Docker, users,<br/>hardening, k3s, monitoring| ec2

  subgraph aws [AWS · own VPC 10.0.0.0/16 · public subnet · internet gateway]
    subgraph ec2 [EC2 Ubuntu 24.04 + Elastic IP]
      subgraph k3s [Kubernetes k3s]
        subgraph app [namespace taskapp · Pod Security restricted · NetworkPolicies]
          ing[Traefik ingress :80] --> fe[frontend nginx ×2]
          fe -->|/api| be[backend FastAPI ×2-5 · HPA]
          be --> pg[(PostgreSQL)]
          be --> rd[(Redis queue)]
          rd --> wk[worker]
          wk --> pg
        end
        subgraph mon [namespace monitoring]
          prom[Prometheus + alerts] --> graf[Grafana :30300]
          ksm[kube-state-metrics] --> prom
          alloy[Alloy] --> loki[Loki] --> graf
        end
      end
    end
  end

  hub -->|image pull| app
  user([User browser]) --> ing
  be -. metrics .-> prom
  wk -. metrics .-> prom
  app -. logs .-> alloy
```

## How the code gets to the server

```
 feature/* ──PR + review──▶ dev ──PR + review──▶ main
                                                   │
 GitHub Actions: tests ─▶ code security ─▶ SonarQube ─▶ build ─▶ Trivy ─▶ Playwright ─▶ Docker Hub ─▶ deploy to EC2 ─▶ Playwright (live) ─▶ ZAP
                 (Gitleaks, Bandit, Semgrep, pip-audit, Trivy IaC)
                                                   │
             Terraform made the network + server ──▶ [ AWS EC2: k3s Kubernetes ]
             Ansible set it up                         app + Prometheus + Grafana + Loki
```

## Quick start

```bash
# 1. Run everything on your own computer (needs Docker)
docker compose up -d --build          # open http://localhost:8080

# 2. Unit tests
cd backend && pip install -r requirements.txt -r requirements-dev.txt && pytest

# 3. UI tests (app must be running)
pip install -r tests/e2e/requirements.txt && playwright install chromium
pytest tests/e2e --base-url http://localhost:8080

# 4. Put it on AWS (needs aws configure, Terraform, Ansible)
cp terraform/terraform.tfvars.example terraform/terraform.tfvars   # set grafana_cidr to your IP/32
bash scripts/setup.sh                 # Terraform + Ansible; then add the GitHub secrets (docs/05)
```

The full step-by-step guide is below.

## Folder map

```
backend/         Python API + worker, their tests and Dockerfile
frontend/        The website (one HTML file) and its Dockerfile
k8s/             Kubernetes files for the app (deployments, network policies, autoscaling)
monitoring/      Kubernetes files for Prometheus (+ alerts), kube-state-metrics, Grafana, Loki
terraform/       Creates the AWS network (VPC) and server
ansible/         Sets the server up
scripts/         setup.sh, deploy.sh, deploy-monitoring.sh, teardown.sh, grafana-password.sh
tests/e2e/       Playwright browser tests
.github/workflows/ci-cd.yml   The pipeline (GitHub Actions)
docker-compose.yml  Runs everything on your own computer
docs/            The step-by-step guide (start here)
```

## Step-by-step guide

Follow these in order:

1. [Install the tools](docs/01-tools.md)
2. [Run the app on your computer](docs/02-run-locally.md)
3. [Put the code on GitHub (branches, pull requests)](docs/03-github.md)
4. [Create the AWS server (Terraform + Ansible)](docs/04-aws-server.md)
5. [Set up the CI/CD pipeline](docs/05-pipeline.md)
6. [Monitoring with Grafana](docs/06-monitoring.md)
7. [Demo day, scaling, self-healing, and deleting everything afterwards](docs/07-demo-and-cleanup.md)
8. [Optional: test the Kubernetes files locally with Minikube](docs/08-minikube.md)

## Words you will see

- **Container:** a packed-up program with everything it needs to run. Like a lunchbox: the same box works in any kitchen.
- **Image:** the recipe for a container. We build images, then run containers from them.
- **Registry:** a storage place for images. We use Docker Hub.
- **Pod:** Kubernetes' name for a running container (or a few that belong together).
- **Deployment:** tells Kubernetes "keep 2 copies of this pod running, always".
- **Service:** a fixed name (like `backend`) that other pods use to find a pod.
- **Ingress:** the front door that lets internet traffic reach the website.
- **Pipeline:** a list of jobs GitHub Actions runs automatically after every push.
- **Pull request:** a request to merge a branch; a teammate reviews it first.
- **HPA:** Horizontal Pod Autoscaler, adds or removes copies of a pod depending on CPU.
- **EC2 instance:** a virtual computer rented from Amazon.
- **Security group:** the firewall around an EC2 instance: which ports are open.
- **Queue:** a waiting line. The backend puts jobs in, the worker takes them out.
