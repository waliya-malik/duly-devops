# nginx-unprivileged runs as a normal user (not root), which is safer.
# "mainline" gets nginx security fixes first; old version tags stop getting them and Trivy fails the pipeline.
FROM nginxinc/nginx-unprivileged:mainline-alpine
# Install security fixes released after the base image was built
USER root
RUN apk upgrade --no-cache
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html /usr/share/nginx/html/index.html
COPY app.css app.js theme-init.js /usr/share/nginx/html/
COPY assets /usr/share/nginx/html/assets
# uid 101 = the "nginx" user of this image; set explicitly so Kubernetes can verify it is not root
USER 101
EXPOSE 8080
