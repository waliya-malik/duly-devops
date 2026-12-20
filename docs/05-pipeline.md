# Step 5: Set up the CI/CD pipeline (GitHub Actions)

**CI/CD** = Continuous Integration / Continuous Deployment. In plain words: every time someone pushes code or opens a pull request, **GitHub Actions** automatically tests it, checks it for security problems, packs it into Docker images, pushes them to **Docker Hub** and (on `main`) puts them on the AWS server. Nobody copies files by hand.

The recipe is the file **`.github/workflows/ci-cd.yml`**. GitHub finds it on every push and pull request.

## 5.1 The stages (DevSecOps)

```mermaid
flowchart LR
  A[push / pull request] --> B[unit-tests]
  A --> C[gitleaks]
  A --> D[bandit]
  A --> E[semgrep]
  A --> F[pip-audit]
  A --> G[trivy-code]
  B --> S[sonarqube<br/>Quality Gate]
  D --> S
  B & C & D & E & F & G & S --> H[build-test-push<br/>build → Trivy image + SBOM →<br/>Playwright → Docker Hub]
  H -->|main only| I[deploy<br/>SSH → EC2 → Kubernetes]
  I --> J[smoke-test<br/>Playwright live + OWASP ZAP]
```

Security is checked **four times**: in the code, in the settings files, in the finished images, and on the live website. Any red job stops everything after it.

| Job | What it does | If it fails |
|---|---|---|
| `unit-tests` | Runs the pytest tests and measures code coverage. | Pipeline stops. Broken code never gets further. |
| `gitleaks` | Searches the **whole git history** for leaked passwords, API keys and tokens. | Pipeline stops. |
| `bandit` | **SAST** for Python: finds unsafe code such as SQL injection, `eval`, weak crypto, hard-coded passwords. | Pipeline stops on medium/high issues. |
| `semgrep` | **SAST** with security rule packs for Python, Dockerfiles, JavaScript and secrets. | Pipeline stops. |
| `pip-audit` | Checks every Python package in `requirements.txt` against known vulnerabilities. | Pipeline stops. |
| `trivy-code` | Checks Terraform, Kubernetes and Dockerfiles for risky settings (root containers, open firewall...), and the source tree for vulnerable dependencies and secrets. Accepted exceptions are explained in `.trivyignore`. | Pipeline stops on HIGH/CRITICAL. |
| `sonarqube` | SonarQube looks for bugs, security hotspots and messy code (with coverage and Bandit's findings), then waits for its **Quality Gate** verdict. | Pipeline stops if the gate fails. |
| `build-test-push` | 1. Builds the backend and frontend images, tagged with the commit ID.<br/>2. **Trivy** checks every package inside them: any fixable **HIGH/CRITICAL** fails the job. Saves an **SBOM** (list of everything inside each image).<br/>3. Starts the whole app with docker compose and runs the **Playwright** UI tests on it.<br/>4. Only on `main`: pushes the images to **Docker Hub** (`:<commit>` and `:latest`). | Pipeline stops. **Nothing unsafe or broken is pushed or deployed.** |
| `deploy` | Only on `main`. Logs into the EC2 server over SSH as the `deploy` user, copies the Kubernetes files, runs `scripts/deploy.sh`. | Rolls back automatically; the old version keeps running. |
| `smoke-test` | Only on `main`. Playwright opens the **live** website (adds, ticks and deletes a task, waits for the reminder, checks security headers, XSS and that `/metrics` is private), then **OWASP ZAP** scans it from the outside like an attacker (DAST). | Shows the new version is broken. |

Reports (test results, coverage, Bandit, Semgrep, SBOMs, ZAP) are saved with each run: **Actions → the run → Artifacts**.

### Security inside the cluster and on the server

| Where | Protection |
|---|---|
| Kubernetes | The `taskapp` namespace enforces **Pod Security "restricted"**: every container runs as a non-root user, with a read-only disk, no Linux capabilities and no privilege escalation. |
| Kubernetes | **NetworkPolicies** (`k8s/30-network-policies.yaml`): only frontend → backend → database/Redis traffic is allowed; everything else is blocked. |
| Website | nginx sends security headers (Content-Security-Policy, X-Frame-Options, nosniff) and hides its version. |
| Server | Ansible turns on automatic security updates, fail2ban, key-only SSH without root, kernel hardening, and k3s Secret encryption on disk. |
| AWS | Encrypted disk, IMDSv2, Grafana open to **your IP only** (Terraform refuses `0.0.0.0/0`). |

## 5.2 Create a Docker Hub access token

1. Sign up at **hub.docker.com** (free).
2. Your avatar → **Account settings → Personal access tokens → Generate new token**. Description: `github-actions`. Access: **Read & Write**. Copy the token (you only see it once).

The pipeline creates the repositories `duly-backend` and `duly-frontend` on the first push.

## 5.3 Add the secrets and variables to GitHub

They live in GitHub, never in the code. Repository → **Settings → Secrets and variables → Actions**.

**Variables** tab → New repository variable:

| Name | Value |
|---|---|
| `DOCKERHUB_USERNAME` | your Docker Hub username |
| `EC2_HOST` | the server IP from step 4 |

**Secrets** tab → New repository secret:

| Name | Value |
|---|---|
| `DOCKERHUB_TOKEN` | the Docker Hub token from 5.2 |
| `EC2_SSH_KEY` | the **whole content** of `~/.ssh/duly-deploy` (run `cat ~/.ssh/duly-deploy` and copy everything, including the BEGIN and END lines) |

Optional but recommended: **Settings → Environments → New environment → `production`** → tick **Required reviewers** and add yourself. Then every deploy waits for a click on **Approve**.

## 5.4 Connect SonarQube Cloud

SonarQube Cloud is the online version of SonarQube, so GitHub Actions can reach it.

1. Go to **sonarcloud.io** → log in **with GitHub**.
2. Create an **organization** (import your GitHub account) and add the `duly-devops` repository. Choose the **free** plan.
3. **Administration → Analysis Method**: turn **off** "Automatic Analysis" (our pipeline runs it). Pick **GitHub Actions**: it shows a **token**.
4. Add four more GitHub **secrets**:

| Name | Value |
|---|---|
| `SONAR_HOST_URL` | `https://sonarcloud.io` |
| `SONAR_TOKEN` | the token |
| `SONAR_PROJECT_KEY` | the project key (Information page) |
| `SONAR_ORGANIZATION` | the organization key |

Until these exist, the `sonarqube` job is skipped with a warning, so the rest of the pipeline still works.

## 5.5 Run it

Merge a pull request into `main` (or **Actions → CI/CD (DevSecOps) → Run workflow**). Watch the jobs turn green one by one. The first run takes about 10 minutes.

When `deploy` is green, open `http://<server-ip>`. Your app is live on AWS 🎉

## What `scripts/deploy.sh` does on the server

1. Creates the two **namespaces** (`taskapp`, `monitoring`), like folders inside Kubernetes.
2. Saves the Docker Hub login as a Kubernetes **secret** called `regcred`, so Kubernetes can download the images.
3. The first time only, makes a **random database password** and stores it as a secret. No password is ever written in our code.
4. Swaps the placeholders `IMAGE_BACKEND` / `IMAGE_FRONTEND` in `k8s/20-app.yaml` for the real image names and applies all the Kubernetes files (app, network policies, autoscaling).
5. Waits until every pod is really running. If one does not start, it **rolls back** to the previous version.

Kubernetes swaps the pods one at a time (a **rolling update**), so the website never goes down during a deploy.

Monitoring is **not** part of the pipeline: Ansible installs it once (`scripts/deploy-monitoring.sh`), so it keeps watching even when a deploy fails.

➡️ Next: [Monitoring with Grafana](06-monitoring.md)
