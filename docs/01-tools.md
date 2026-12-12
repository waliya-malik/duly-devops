# Step 1: Install the tools

We work on **Windows**, but Terraform, Ansible and our scripts are Linux tools. So we use **WSL** (Windows Subsystem for Linux), which gives us a real Ubuntu Linux inside Windows.

## 1.1 Docker Desktop (on Windows)

1. Download **Docker Desktop** from docker.com and install it.
2. Open it once and wait until it says **Engine running**.
3. In Docker Desktop: Settings → Resources → WSL integration → turn on **Ubuntu**.

## 1.2 WSL with Ubuntu

Open **PowerShell** and run:

```powershell
wsl --install -d Ubuntu
```

Restart if asked. Then open **Ubuntu** from the Start menu and pick a username and password. From now on, "the Ubuntu terminal" means this window.

Our project folder on the Desktop is reachable from Ubuntu at:

```
/mnt/c/Users/<your-windows-name>/Desktop/Dev OPs project
```

Tip: the space in the folder name needs quotes: `cd "/mnt/c/Users/<you>/Desktop/Dev OPs project"`.

## 1.3 Tools inside Ubuntu

Run these in the Ubuntu terminal, one block at a time.

**Basic tools, Python, Ansible:**

```bash
sudo apt update
sudo apt install -y git curl unzip python3-pip python3-venv ansible
```

**Terraform** (from HashiCorp's official package list):

```bash
wget -O- https://apt.releases.hashicorp.com/gpg | sudo gpg --dearmor -o /usr/share/keyrings/hashicorp-archive-keyring.gpg
echo "deb [signed-by=/usr/share/keyrings/hashicorp-archive-keyring.gpg] https://apt.releases.hashicorp.com $(lsb_release -cs) main" | sudo tee /etc/apt/sources.list.d/hashicorp.list
sudo apt update && sudo apt install -y terraform
```

**AWS command line:**

```bash
curl "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o awscliv2.zip
unzip awscliv2.zip && sudo ./aws/install && rm -rf aws awscliv2.zip
```

## 1.4 Check everything works

```bash
git --version
docker --version
terraform -version
ansible --version
aws --version
```

Each command should print a version number. If one says "command not found", repeat its install step.

➡️ Next: [Run the app on your computer](02-run-locally.md)
