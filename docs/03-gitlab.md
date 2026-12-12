# Step 3: Put the code on GitLab

**Git** keeps the history of our code on our computer. **GitLab** is the website that stores it online, so the whole team can work on it, and it runs our pipeline.

## 3.1 Create the project on GitLab

1. Sign up at **gitlab.com**.
2. GitLab asks you to **verify your account** (phone or card) before it runs pipelines for free. Do it now, or the pipeline will not start.
3. Click **New project → Create blank project**. Name: `duly`. Visibility: **Private** is fine. Untick "Initialize repository with a README".

## 3.2 Push our code

In the project folder (Ubuntu terminal):

```bash
git init -b main
git add .
git commit -m "First version of Duly"
git remote add origin https://gitlab.com/<your-username>/duly.git
git push -u origin main
```

When it asks for a password, use a **Personal Access Token** (GitLab → your avatar → Preferences → Access tokens, with the `write_repository` scope), not your account password.

The `.gitignore` file makes sure secrets are **never** uploaded: Terraform state, `.tfvars` files, SSH keys and `.env` files.

## 3.3 Work with branches (examiners look for this)

Never work straight on `main`. For each change:

```bash
git checkout -b feature/better-reminders   # 1. make a branch
# ...edit files...
git add . && git commit -m "Show reminder time"   # 2. save the change
git push -u origin feature/better-reminders       # 3. upload the branch
```

4. GitLab shows a button **Create merge request**. A teammate reviews it and clicks **Merge**.

Protect `main` so nobody pushes to it directly: Settings → Repository → Protected branches → `main` → Allowed to push: **No one**, Allowed to merge: **Maintainers**.

On a branch the pipeline runs the tests and scans. Only `main` gets deployed.

## 3.4 Create the deploy token

The server needs permission to download our Docker images from GitLab.

1. Settings → Repository → **Deploy tokens** → Add token.
2. Name it exactly **`gitlab-deploy-token`** (GitLab then gives it to the pipeline automatically).
3. Tick **`read_registry`**. Click Create. You don't need to copy anything.

➡️ Next: [Create the AWS server](04-aws-server.md)
