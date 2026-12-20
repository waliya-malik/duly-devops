#!/usr/bin/env bash
# Prints the Grafana admin password (it was made randomly on the first deploy).
# Run from your computer, inside WSL:  bash scripts/grafana-password.sh
set -euo pipefail
cd "$(dirname "$0")/.."
IP=$(terraform -chdir=terraform output -raw public_ip)
ssh -i ~/.ssh/duly ubuntu@"$IP" \
  "KUBECONFIG=~/.kube/config kubectl -n monitoring get secret grafana-secret -o jsonpath='{.data.admin-password}' | base64 -d; echo"
