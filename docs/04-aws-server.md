# Step 4: Create the AWS server (Terraform + Ansible)

Here we rent a computer from Amazon (an **EC2 instance**) and get it ready to run our app. We don't click through the AWS website to build it. We **describe** the server in code (Terraform) and **set it up** with code (Ansible). That way anyone can rebuild the exact same server with one command, and delete it with another.

> ⚠️ **Money warning.** This is a normal AWS account with a card attached. AWS charges you if you go past the free tier or forget to delete things. Do step 4.1 first, and always do [the cleanup step](07-demo-and-cleanup.md) when you're finished.

## 4.1 Set a budget alert (do this first)

1. Log into the AWS console with your main (root) account.
2. Search **Budgets** → Create budget → **Use a template** → **Zero spend budget**.
3. Enter your email. AWS now emails you the moment anything starts costing money.

## 4.2 Make a separate user for Terraform

Using the main account for everyday work is risky. We make a separate user that only Terraform uses.

1. Search **IAM** → Users → **Create user**. Name: `terraform`.
2. Permissions: **Attach policies directly** → tick **AmazonEC2FullAccess** → Create.
3. Open the new user → **Security credentials** → **Create access key** → choose "Command Line Interface (CLI)".
4. You get an **Access key ID** and a **Secret access key**. Keep the page open for the next step. Never paste these into a file in the project or into GitLab.

In the Ubuntu terminal:

```bash
aws configure
```

Paste the two keys, region `us-east-1`, output format `json`. Test it:

```bash
aws sts get-caller-identity
```

It should print your account number and `user/terraform`.

## 4.3 Choose the server size

Our server runs Kubernetes, the app, Prometheus, Grafana and Loki together, so it needs some memory.

1. In the AWS console go to **EC2 → Launch instance** (just to look; don't launch anything).
2. Open the **Instance type** list and look for the ones marked **Free tier eligible**.
3. Pick the one with the most memory:
   - `m7i-flex.large` or `c7i-flex.large` (8 / 4 GB) if your account shows them: best.
   - `t3.small` (2 GB): works, a bit slow. This is our default.
   - `t3.micro` or `t2.micro` (1 GB): too small for everything; expect it to struggle.
4. Close the page without launching.

Copy the settings file and put your choice in it:

```bash
cp terraform/terraform.tfvars.example terraform/terraform.tfvars
nano terraform/terraform.tfvars      # set grafana_cidr to YOUR IP/32 (required), change instance_type if needed, then Ctrl+O, Enter, Ctrl+X
```

## 4.4 Make an SSH key

An SSH key is a pair of files: a **private key** (stays secret, like a house key) and a **public key** (goes on the server, like the lock).

```bash
ssh-keygen -t ed25519 -f ~/.ssh/duly -N ""
```

This makes `~/.ssh/duly` (private) and `~/.ssh/duly.pub` (public). Terraform uploads the public one to AWS.

## 4.5 Create and set up the server: one command

From the project folder:

```bash
bash scripts/setup.sh
```

What happens, step by step:

1. **`terraform init`** downloads the AWS plugin for Terraform.
2. **`terraform apply`** reads `terraform/main.tf` and creates:
   - the **key pair** (our public key, uploaded),
   - the **security group**, the server's firewall. It opens port **22** (SSH, so we and GitLab can log in), **80** (the website) and **30300** (Grafana),
   - the **EC2 instance**: Ubuntu 24.04, a 20 GB encrypted disk.
3. The script writes the new server's IP into `ansible/inventory.ini` (Ansible's list of servers).
4. **Ansible** runs `ansible/playbook.yml` on the server:
   - adds 2 GB of **swap** (spare memory on disk),
   - installs **k3s**, a small but complete Kubernetes,
   - waits until Kubernetes says the node is **Ready**.

At the end you see the server's **IP address**. Write it down; GitLab needs it in the next step.

You can log into the server yourself to look around:

```bash
ssh -i ~/.ssh/duly ubuntu@<server-ip>
kubectl get nodes        # shows the Kubernetes node as Ready
exit
```

## If something goes wrong

- **"No valid credential sources"**: run `aws configure` again (4.2).
- **"InvalidParameterCombination ... not eligible for Free Tier"**: pick another instance type (4.3).
- **Ansible can't connect**: the server needs a minute to boot. Run just the Ansible part again:
  `cd ansible && ANSIBLE_HOST_KEY_CHECKING=False ansible-playbook -i inventory.ini playbook.yml`

➡️ Next: [Set up the CI/CD pipeline](05-pipeline.md)
