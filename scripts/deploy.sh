#!/usr/bin/env bash
# Runs ON the server. The GitHub Actions pipeline copies the project there and calls it.
# It puts the newest images into Kubernetes, and rolls back if the new version does not start.
#
# Needs these environment variables:
#   BACKEND_IMAGE    e.g. docker.io/yourname/duly-backend:a1b2c3d
#   FRONTEND_IMAGE   e.g. docker.io/yourname/duly-frontend:a1b2c3d
#   REG_USER / REG_PASS   Docker Hub username + access token (read-only is enough),
#                         so Kubernetes can download private images
#
# Monitoring is NOT deployed here: Ansible installs it once (scripts/deploy-monitoring.sh),
# so it keeps working even when a pipeline run fails.
set -euo pipefail
cd "$(dirname "$0")/.."
# Use this user's own kubeconfig (Ansible puts it in ~/.kube/config)
if [ -z "${KUBECONFIG:-}" ] && [ -r "$HOME/.kube/config" ]; then export KUBECONFIG="$HOME/.kube/config"; fi
: "${BACKEND_IMAGE:?}" "${FRONTEND_IMAGE:?}"

kubectl apply -f k8s/00-namespaces.yaml

# Login details for Docker Hub (updated on every deploy)
if [ -n "${REG_USER:-}" ] && [ -n "${REG_PASS:-}" ]; then
  kubectl -n taskapp create secret docker-registry regcred \
    --docker-server=https://index.docker.io/v1/ --docker-username="$REG_USER" --docker-password="$REG_PASS" \
    --dry-run=client -o yaml | kubectl apply -f -
fi

# Random database password, created only the first time (never stored in git)
kubectl -n taskapp get secret db-secret >/dev/null 2>&1 || \
  kubectl -n taskapp create secret generic db-secret --from-literal=POSTGRES_PASSWORD="$(openssl rand -hex 16)"

# Swap the image placeholders for the real image names, then apply everything
for f in k8s/*.yaml; do
  echo "---"
  sed -e "s|IMAGE_BACKEND|$BACKEND_IMAGE|g" -e "s|IMAGE_FRONTEND|$FRONTEND_IMAGE|g" "$f"
done | kubectl apply -f -

# Wait until the new version is really running; roll back if it does not start
for d in postgres redis backend worker frontend; do
  if ! kubectl -n taskapp rollout status deployment/$d --timeout=240s; then
    echo "Deployment $d failed: rolling back to the previous version"
    kubectl -n taskapp rollout undo deployment/$d || true
    exit 1
  fi
done
kubectl -n taskapp get pods
echo "Deployed $BACKEND_IMAGE and $FRONTEND_IMAGE"
