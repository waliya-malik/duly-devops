# Step 5: Set up the CI/CD pipeline

**CI/CD** = Continuous Integration / Continuous Deployment. In plain words: every time someone pushes code, GitLab automatically tests it, checks it for security problems, packs it into Docker images and (on `main`) puts it on the server. Nobody copies files by hand.

The recipe is the file **`.gitlab-ci.yml`**. GitLab finds it on every push.

## 5.1 The eight stages (DevSecOps)

```
test ─▶ code-security ─▶ quality ─▶ build ─▶ image-security ─▶ deploy ─▶ e2e ─▶ dast
```

Security is checked **four times**: in the code, in the settings files, in the finished images, and on the live website.

| Stage | Job | What it does | If it fails |
|---|---|---|---|
| test | `unit-tests` | Runs the pytest tests and measures code coverage. | Pipeline stops. Broken code never gets further. |
| code-security | `gitleaks` | Searches the **whole git history** for leaked passwords, API keys and tokens. | Pipeline stops. |
| code-security | `bandit` | **SAST** for Python: finds unsafe code such as SQL injection, `eval`, weak crypto, hard-coded passwords. | Pipeline stops on medium/high issues. |
| code-security | `semgrep` | **SAST** with security rule packs for Python, Dockerfiles and JavaScript. Results also appear in GitLab's Security tab. | Pipeline stops. |
| code-security | `pip-audit` | Checks every Python package in `requirements.txt` against known vulnerabilities. | Pipeline stops. |
| code-security | `trivy-iac` | Checks Terraform, Kubernetes and Dockerfiles for risky settings (root containers, open firewall...). Accepted exceptions are explained in `.trivyignore`. | Pipeline stops on HIGH/CRITICAL. |
| code-security | `trivy-deps` | Vulnerable dependencies and secrets in the source tree. | Pipeline stops. |
| quality | `sonarqube` | SonarQube looks for bugs, security hotspots and messy code (Bandit's findings are imported too), then waits for its **Quality Gate** verdict. | Pipeline stops if the gate fails. |
| build | `build-images` | Builds the backend and frontend Docker images and pushes them to GitLab's registry, tagged with the commit ID. Runs only if **all** security jobs passed. | Pipeline stops. |
| image-security | `trivy-images` | Trivy checks every package inside the images. Any **HIGH** or **CRITICAL** one that has a fix fails the job. Also saves an **SBOM** (list of everything inside each image). | Pipeline stops. **Nothing unsafe is deployed.** |
| deploy | `deploy` | Only on `main`. Logs into the EC2 server over SSH, copies the Kubernetes files, runs `scripts/deploy.sh`. | Pipeline stops, the old version keeps running. |
| e2e | `e2e-tests` | Only on `main`. Playwright opens the **live** website: adds, ticks and deletes a task, waits for the worker's reminder, and checks security headers, XSS and that `/metrics` is private. | Shows the new version is broken. |
| dast | `zap-dast` | Only on `main`. **OWASP ZAP** scans the live website from the outside like an attacker (DAST) and saves an HTML report. | Pipeline goes red on real problems. |

### Security inside the cluster and on the server

| Where | Protection |
|---|---|
| Kubernetes | The `taskapp` namespace enforces **Pod Security "restricted"**: every container runs as a non-root user, with a read-only disk, no Linux capabilities and no privilege escalation. |
| Kubernetes | **NetworkPolicies** (`k8s/30-network-policies.yaml`): only frontend → backend → database/Redis traffic is allowed; everything else is blocked. |
| Website | nginx sends security headers (Content-Security-Policy, X-Frame-Options, nosniff) and hides its version. |
| Server | Ansible turns on automatic security updates, fail2ban, key-only SSH without root, kernel hardening, and k3s Secret encryption on disk. |
| AWS | Encrypted disk, IMDSv2, Grafana open to **your IP only** (Terraform refuses `0.0.0.0/0`). |

## 5.2 Add the variables

The pipeline needs a few secrets. They live in GitLab, never in the code.

GitLab project → **Settings → CI/CD → Variables → Add variable**:

| Key | Value | Settings |
|---|---|---|
| `EC2_HOST` | The server IP from step 4 | Visible |
| `SSH_PRIVATE_KEY` | The **whole content** of `~/.ssh/duly` (run `cat ~/.ssh/duly` and copy everything, including the BEGIN and END lines) | **Type: File**, Protect variable |

Also make sure you created the **`gitlab-deploy-token`** in [step 3.4](03-gitlab.md#34-create-the-deploy-token).

## 5.3 Connect SonarQube Cloud

SonarQube Cloud is the online version of SonarQube, so GitLab can reach it.

1. Go to **sonarcloud.io** → log in **with GitLab**.
2. Create an **organization** (import it from your GitLab group/username) and add the `duly` project. Choose the **free** plan.
3. When it asks how to analyze, pick **GitLab CI**. It shows you a **token**, the **project key** and the **organization key**.
4. Add four more GitLab variables:

| Key | Value | Settings |
|---|---|---|
| `SONAR_HOST_URL` | `https://sonarcloud.io` | Visible |
| `SONAR_TOKEN` | the token | **Masked**, Protect variable |
| `SONAR_PROJECT_KEY` | the project key | Visible |
| `SONAR_ORGANIZATION` | the organization key | Visible |

Until these exist, the `sonarqube` job is simply skipped, so the rest of the pipeline still works.

## 5.4 Run it

Push anything to `main` (or click **Build → Pipelines → Run pipeline**). Watch the stages turn green one by one. The first run takes about 10 minutes.

When `deploy` is green, open `http://<server-ip>`. Your app is live on AWS 🎉

## What `scripts/deploy.sh` does on the server

1. Creates the two **namespaces** (`taskapp`, `monitoring`), like folders inside Kubernetes.
2. Saves the deploy token as a Kubernetes **secret** called `regcred`, so Kubernetes can download our private images.
3. The first time only, makes **random passwords** for the database and Grafana and stores them as secrets. No password is ever written in our code.
4. Swaps the placeholders `IMAGE_BACKEND` / `IMAGE_FRONTEND` in `k8s/20-app.yaml` for the real image names and applies all the Kubernetes files.
5. Waits until the new backend, worker and frontend pods are really running.

Because the backend and frontend run **2 copies** each, Kubernetes swaps them one at a time (a **rolling update**). The website never goes down during a deploy.

➡️ Next: [Monitoring with Grafana](06-monitoring.md)
