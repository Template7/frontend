#!/bin/sh
# Writes the /chat/ location for the user app: forwarded to CHATBOT_URL when it is set,
# otherwise answered with 404 (so nginx starts even where the assistant isn't deployed).
set -eu
out=/etc/nginx/conf.d/chat.inc
if [ -n "${CHATBOT_URL:-}" ]; then
  cat > "$out" <<CONF
location /chat/ {
  proxy_pass ${CHATBOT_URL};
  proxy_set_header Host \$host;
  proxy_set_header X-Real-IP \$remote_addr;
  proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto \$scheme;
  # replies stream as server-sent events
  proxy_http_version 1.1;
  proxy_buffering off;
  proxy_read_timeout 300s;
}
CONF
else
  echo 'location /chat/ { default_type application/json; return 404 "{\"error\":\"The assistant isn'"'"'t available on this server.\"}"; }' > "$out"
fi
