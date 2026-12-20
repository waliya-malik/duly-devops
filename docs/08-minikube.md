# Step 8 (optional): Test the Kubernetes files locally with Minikube

Before deploying to AWS you can run the exact same Kubernetes files on your laptop. **Minikube** is a one-node Kubernetes inside Docker. It costs nothing and breaks nothing.

## 8.1 Install and start

Windows (PowerShell): `winget install Kubernetes.minikube` and `winget install Kubernetes.kubectl`.
Ubuntu / WSL:

```bash
curl -LO https://storage.googleapis.com/minikube/releases/latest/minikube-linux-amd64
sudo install minikube-linux-amd64 /usr/local/bin/minikube
```

Start it with the add-ons we need (ingress = the front door, metrics-server = CPU numbers for the autoscaler):

```bash
minikube start --driver=docker --cpus=2 --memory=4g
minikube addons enable ingress
minikube addons enable metrics-server
```

## 8.2 Build the images inside Minikube

No Docker Hub needed: build straight into Minikube's own Docker.

```bash
minikube image build -t duly-backend:dev backend
minikube image build -t duly-frontend:dev frontend
```

## 8.3 Deploy the app

Our ingress asks for Traefik (k3s' ingress). Minikube uses nginx, so we swap that one word on the fly:

```bash
kubectl apply -f k8s/00-namespaces.yaml
kubectl -n taskapp create secret generic db-secret --from-literal=POSTGRES_PASSWORD="$(openssl rand -hex 16)"
kubectl -n taskapp create secret generic regcred --type=kubernetes.io/dockerconfigjson \
  --from-literal=.dockerconfigjson='{"auths":{}}'          # empty: local images need no login

for f in k8s/*.yaml; do echo "---"; sed -e "s|IMAGE_BACKEND|duly-backend:dev|g" -e "s|IMAGE_FRONTEND|duly-frontend:dev|g" \
  -e "s|ingressClassName: traefik|ingressClassName: nginx|" "$f"; done | kubectl apply -f -

kubectl -n taskapp get pods -w        # wait until all are Running, then Ctrl+C
```

The NetworkPolicy that lets the ingress reach the frontend expects the ingress in `kube-system` (k3s). On Minikube it lives in `ingress-nginx`, so allow that too:

```bash
kubectl -n taskapp patch networkpolicy frontend-from-ingress --type=json \
  -p='[{"op":"add","path":"/spec/ingress/0/from/-","value":{"namespaceSelector":{"matchLabels":{"kubernetes.io/metadata.name":"ingress-nginx"}}}}]'
```

## 8.4 Open it

```bash
minikube service -n taskapp frontend --url     # or: kubectl -n taskapp port-forward svc/frontend 8080:80
```

Open the printed URL (or http://localhost:8080). Add a task: the reminder arrives a few seconds later.

## 8.5 Try scaling, self-healing and monitoring

Everything from [7.3](07-demo-and-cleanup.md#73-show-scaling-and-self-healing) works the same here (`kubectl -n taskapp get hpa`, delete a pod, ...).

Monitoring too:

```bash
kubectl -n monitoring create secret generic grafana-secret --from-literal=admin-password=admin
kubectl apply -f monitoring/
minikube service -n monitoring grafana --url     # log in as admin / admin
```

## 8.6 Clean up

```bash
minikube delete
```
