#!/usr/bin/env bash
# Runs ON the server (Ansible calls it). Installs/updates the monitoring stack:
# Prometheus (+ alert rules), kube-state-metrics, Grafana, Loki and Alloy, in the "monitoring" namespace.
# It is separate from the CI/CD pipeline, so monitoring keeps running even if a deploy fails.
set -euo pipefail
cd "$(dirname "$0")/.."
# Use this user's own kubeconfig (Ansible puts it in ~/.kube/config)
if [ -z "${KUBECONFIG:-}" ] && [ -r "$HOME/.kube/config" ]; then export KUBECONFIG="$HOME/.kube/config"; fi

kubectl apply -f k8s/00-namespaces.yaml
# Random Grafana admin password, created only the first time (see scripts/grafana-password.sh)
kubectl -n monitoring get secret grafana-secret >/dev/null 2>&1 || \
  kubectl -n monitoring create secret generic grafana-secret --from-literal=admin-password="$(openssl rand -hex 12)"

kubectl apply -f monitoring/
# Prometheus and Grafana read their config only at start: restart them so changes take effect
kubectl -n monitoring rollout restart deployment/prometheus deployment/grafana
for d in kube-state-metrics prometheus grafana loki; do
  kubectl -n monitoring rollout status deployment/$d --timeout=300s
done
kubectl -n monitoring rollout status daemonset/alloy --timeout=300s
kubectl -n monitoring get pods
