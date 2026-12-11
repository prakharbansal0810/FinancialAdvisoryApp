# Meridian is a static site: the image is the app/ folder on a non-root nginx.
# Build from the repository root:  docker build -f deploy/Dockerfile -t meridian .
FROM nginxinc/nginx-unprivileged:stable-alpine

COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY app/ /usr/share/nginx/html/

EXPOSE 8080
