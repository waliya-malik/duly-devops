#!/usr/bin/env bash
# Runs ON the server (the GitLab pipeline copies the project there and calls it).
# It puts the newest images into Kubernetes.
#
# Needs these environment variables:
#   IMAGE_TAG        the git commit, e.g. a1b2c3d4
#   REGISTRY_IMAGE   e.g. registry.gitlab.com/your-group/duly
#   REGISTRY         e.g. registry.gitlab.com
#   REG_USER / REG_PASS   a GitLab deploy token, so Kubernetes can download the images
set -euo pipefail
cd "$(dirname "$0")/.."

kubectl apply -f k8s/00-namespaces.yaml

# Login details for the GitLab image registry (updated on every deploy)
kubectl -n taskapp create secret docker-registry regcred \
  --docker-server="$REGISTRY" --docker-username="$REG_USER" --docker-password="$REG_PASS" \
  --dry-run=client -o yaml | kubectl apply -f -

# Random passwords, created only the first time (never stored in git)
kubectl -n taskapp get secret db-secret >/dev/null 2>&1 || \
  kubectl -n taskapp create secret generic db-secret --from-literal=POSTGRES_PASSWORD="$(openssl rand -hex 16)"
kubectl -n monitoring get secret grafana-secret >/dev/null 2>&1 || \
  kubectl -n monitoring create secret generic grafana-secret --from-literal=admin-password="$(openssl rand -hex 12)"

# Swap the image placeholders for the real image names, then apply everything
for f in k8s/*.yaml; do
  echo "---"
  sed -e "s|IMAGE_BACKEND|$REGISTRY_IMAGE/backend:$IMAGE_TAG|g" \
      -e "s|IMAGE_FRONTEND|$REGISTRY_IMAGE/frontend:$IMAGE_TAG|g" "$f"
done | kubectl apply -f -
kubectl apply -f monitoring/

# Wait until the new version is really running (fails the pipeline if it doesn't start)
for d in backend worker frontend; do
  kubectl -n taskapp rollout status deployment/$d --timeout=180s
done
echo "Deployed $IMAGE_TAG"
