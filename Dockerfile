# Builds one app: docker build --build-arg APP=user|admin -t template7-frontend-<app> .
FROM node:24-alpine AS build
ARG APP
RUN test "$APP" = user || test "$APP" = admin || { echo "build with --build-arg APP=user or APP=admin" >&2; exit 1; }
WORKDIR /src
RUN corepack enable
# dependencies first: this layer is reused until the lockfile changes
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store pnpm fetch --frozen-lockfile
COPY tsconfig.base.json ./
COPY packages ./packages
COPY apps ./apps
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --offline && pnpm --filter "@t7/${APP}" build

FROM nginxinc/nginx-unprivileged:1.29-alpine
ARG APP
# where /api (and for admin, /admin/v1) is forwarded
ENV BACKEND_URL=http://backend:8080
# where /chat is forwarded (the assistant); leave empty when the assistant isn't deployed
ENV CHATBOT_URL=
COPY --chmod=755 nginx/chat.sh /docker-entrypoint.d/40-chat.sh
COPY nginx/security.inc nginx/gzip.inc /etc/nginx/
COPY nginx/proxy.inc.template /etc/nginx/templates/proxy.inc.template
COPY nginx/${APP}.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /src/apps/${APP}/dist /usr/share/nginx/html
EXPOSE 8080
