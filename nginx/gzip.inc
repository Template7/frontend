# compress the app's own files; proxied API and chat (event-stream) answers are left alone
gzip on;
gzip_comp_level 5;
gzip_min_length 1024;
gzip_vary on;
gzip_types text/css application/javascript application/json image/svg+xml text/plain;
