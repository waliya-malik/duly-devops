# nginx-unprivileged runs as a normal user (not root), which is safer
FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html /usr/share/nginx/html/index.html
COPY app.css app.js theme-init.js /usr/share/nginx/html/
COPY assets /usr/share/nginx/html/assets
# uid 101 = the "nginx" user of this image; set explicitly so Kubernetes can verify it is not root
USER 101
EXPOSE 8080
