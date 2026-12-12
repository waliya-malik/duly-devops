# Step 5: Set up the CI/CD pipeline

**CI/CD** = Continuous Integration / Continuous Deployment. In plain words: every time someone pushes code, GitLab automatically tests it, checks it for security problems, packs it into Docker images and (on `main`) puts it on the server. Nobody copies files by hand.

The recipe is the file **`.gitlab-ci.yml`**. GitLab finds it on every push.

## 5.1 The six stages

```
test ─▶ quality ─▶ build ─▶ security ─▶ deploy ─▶ e2e
```

| Stage | Job | What it does | If it fails |
|---|---|---|---|
| test | `unit-tests` | Runs the 6 pytest tests and measures code coverage. | Pipeline stops. Broken code never gets further. |
| quality | `sonarqube` | Sends our code to SonarQube, which looks for bugs, security holes and messy code, then waits for its **Quality Gate** verdict. | Pipeline stops if the gate fails. |
| build | `build-images` | Builds the backend and frontend Docker images and pushes them to GitLab's registry, tagged with the commit ID. | Pipeline stops. |
| security | `trivy-scan` | Trivy checks every package inside our images against a database of known vulnerabilities. Any **HIGH** or **CRITICAL** one that has a fix fails the job. It also checks our Kubernetes and Terraform files for risky settings (report only). | Pipeline stops. **Nothing unsafe is deployed.** |
| deploy | `deploy` | Only on `main`. Logs into the EC2 server over SSH, copies the Kubernetes files, runs `scripts/deploy.sh`. | Pipeline stops, the old version keeps running. |
| e2e | `e2e-tests` | Only on `main`. Playwright opens the **live** website in a browser, adds a task, ticks it, deletes it, and waits for the worker's reminder. | Shows the new version is broken. |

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
