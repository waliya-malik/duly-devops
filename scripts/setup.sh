#!/usr/bin/env bash
# One command to create AND prepare the server:
#   1. Terraform creates the EC2 server on AWS
#   2. we write the server's IP into Ansible's inventory
#   3. Ansible installs k3s (Kubernetes) on it
# Run from the project folder, inside WSL:  bash scripts/setup.sh
set -euo pipefail
cd "$(dirname "$0")/.."

# A separate SSH key just for the GitHub Actions pipeline (it can only log in as "deploy")
if [ ! -f ~/.ssh/duly-deploy ]; then
  ssh-keygen -t ed25519 -N "" -C "github-actions-deploy" -f ~/.ssh/duly-deploy
fi

echo "==> 1/3 Creating the network and server with Terraform"
terraform -chdir=terraform init -input=false
terraform -chdir=terraform apply   # shows the plan and asks "yes" before creating anything
IP=$(terraform -chdir=terraform output -raw public_ip)

echo "==> 2/3 Writing ansible/inventory.ini for $IP"
cat > ansible/inventory.ini <<EOF
[duly]
$IP ansible_user=ubuntu ansible_ssh_private_key_file=~/.ssh/duly
EOF

echo "==> Waiting for SSH on $IP"
for _ in $(seq 1 30); do
  ssh -i ~/.ssh/duly -o StrictHostKeyChecking=no -o ConnectTimeout=5 ubuntu@"$IP" true 2>/dev/null && break
  sleep 5
done

echo "==> 3/3 Setting up the server with Ansible (Docker, users, hardening, k3s, monitoring, app)"
# Options passed directly: Ansible ignores ansible.cfg in Windows folders opened from WSL (/mnt/c)
(cd ansible && ANSIBLE_HOST_KEY_CHECKING=False ansible-playbook -i inventory.ini playbook.yml \
  -e "dockerhub_username=${DOCKERHUB_USERNAME:-}")

echo
echo "Done. Server IP: $IP"
echo "Next, in GitHub > Settings > Secrets and variables > Actions (see docs/05-pipeline.md):"
echo "  variable EC2_HOST    = $IP"
echo "  secret   EC2_SSH_KEY = the whole content of ~/.ssh/duly-deploy   (cat ~/.ssh/duly-deploy)"
