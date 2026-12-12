#!/usr/bin/env bash
# One command to create AND prepare the server:
#   1. Terraform creates the EC2 server on AWS
#   2. we write the server's IP into Ansible's inventory
#   3. Ansible installs k3s (Kubernetes) on it
# Run from the project folder, inside WSL:  bash scripts/setup.sh
set -euo pipefail
cd "$(dirname "$0")/.."

echo "==> 1/3 Creating the server with Terraform"
terraform -chdir=terraform init -input=false
terraform -chdir=terraform apply -auto-approve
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

echo "==> 3/3 Installing Kubernetes with Ansible"
# Options passed directly: Ansible ignores ansible.cfg in Windows folders opened from WSL (/mnt/c)
(cd ansible && ANSIBLE_HOST_KEY_CHECKING=False ansible-playbook -i inventory.ini playbook.yml)

echo
echo "Done. Server IP: $IP"
echo "Next: put this IP in GitLab as the EC2_HOST variable (see docs/05-pipeline.md)."
