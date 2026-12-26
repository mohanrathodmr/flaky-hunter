# FlakyHunter web app — static files served by nginx.
#   docker build -t flakyhunter .
#   docker run --rm -p 8080:80 flakyhunter
# Then open http://localhost:8080
FROM nginx:1.27-alpine

COPY index.html icon.svg manifest.json robots.txt sitemap.xml \
     /usr/share/nginx/html/
COPY assets /usr/share/nginx/html/assets

# Long-cache fingerprinted-by-hand static assets, never cache the shell.
RUN printf '%s\n' \
  'server {' \
  '    listen 80;' \
  '    root /usr/share/nginx/html;' \
  '    index index.html;' \
  '    location = /index.html { add_header Cache-Control "no-cache"; }' \
  '    location /assets/ { expires 7d; add_header Cache-Control "public"; }' \
  '    location / { try_files $uri $uri/ =404; }' \
  '}' > /etc/nginx/conf.d/default.conf

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s \
  CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
