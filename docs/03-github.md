# Step 3: Put the code on GitHub (branches, pull requests, review)

**Git** keeps the history of our code on our computer. **GitHub** stores it online, so the whole team can work on it, review each other's changes, and run our pipeline (**GitHub Actions**).

## 3.1 Create the repository

1. Sign in at **github.com** → **New repository**. Name: `duly-devops`. Public or private are both fine. Do **not** tick "Add a README" (we already have one).
2. In the project folder (Ubuntu terminal):

```bash
git init -b main
git add .
git commit -m "First version of Duly"
git remote add origin https://github.com/<your-username>/duly-devops.git
git push -u origin main
```

When it asks for a password, use a **Personal Access Token** (GitHub → Settings → Developer settings → Personal access tokens), not your account password. On Windows, Git Credential Manager opens a browser login instead.

The `.gitignore` file makes sure secrets are **never** uploaded: Terraform state, `.tfvars` files, SSH keys and `.env` files.

## 3.2 Our branches

```
main ◀── pull request ── dev ◀── pull request ── feature/<something>
 │                         │                        │
 deployed to AWS           tests + all scans        tests + all scans
```

| Branch | What it is for | Pipeline |
|---|---|---|
| `main` | The version that runs on AWS. Nobody pushes to it directly. | Everything, **plus** push to Docker Hub, deploy, live tests and ZAP |
| `dev` | Where finished features are collected and tested together | Tests, security scans, build, UI tests |
| `feature/...` | One branch per change, e.g. `feature/better-reminders` | Tests, security scans, build, UI tests |

Create `dev` once:

```bash
git checkout -b dev && git push -u origin dev
```

## 3.3 The daily workflow: feature → pull request → review → merge

```bash
git checkout dev && git pull                       # 1. start from the newest dev
git checkout -b feature/better-reminders           # 2. make a branch
# ...edit files...
git add . && git commit -m "Show reminder time"    # 3. save the change
git push -u origin feature/better-reminders        # 4. upload the branch
```

5. On GitHub click **Compare & pull request**. Base: **`dev`**. Write what you changed and why.
6. The pipeline runs on the pull request. A **teammate reviews** the code: **Files changed** tab → comment on lines → **Review changes → Approve** (or **Request changes**).
7. When the pipeline is green **and** a reviewer approved, click **Merge pull request**.
8. When `dev` is ready for release, open one more pull request **`dev` → `main`**. Merging it deploys to AWS.

## 3.4 Protect `main` and `dev`

So the rules above are enforced, not just promised:

**Settings → Branches → Add branch ruleset** (or *Add rule*), for `main` and again for `dev`:

- ✅ **Require a pull request before merging** → Required approvals: **1**
- ✅ **Require status checks to pass** → add `unit-tests`, `gitleaks`, `bandit`, `semgrep`, `pip-audit`, `trivy-code`, `build-test-push`
- ✅ **Block force pushes**

Now nobody can push broken or unreviewed code to `main`.

➡️ Next: [Create the AWS server](04-aws-server.md)
