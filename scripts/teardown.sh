#!/usr/bin/env bash
# Deletes the AWS server and everything Terraform created, so AWS stops charging.
# Run from the project folder, inside WSL:  bash scripts/teardown.sh
set -euo pipefail
cd "$(dirname "$0")/.."
terraform -chdir=terraform destroy -auto-approve
rm -f ansible/inventory.ini
echo "Server deleted. Check the EC2 console shows no running instances."
