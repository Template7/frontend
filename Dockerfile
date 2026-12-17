# Builds one app: docker build --build-arg APP=user|admin -t template7-frontend-<app> .
FROM node:24-alpine AS build
ARG APP
WORKDIR /src
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages ./packages
COPY apps ./apps
RUN pnpm install --frozen-lockfile && pnpm --filter "@t7/${APP}" build

FROM nginxinc/nginx-unprivileged:1.29-alpine
ARG APP
# where /api (and for admin, /admin/v1) is forwarded
ENV BACKEND_URL=http://backend:18080
# where /chat is forwarded (the assistant); leave empty when the assistant isn't deployed
ENV CHATBOT_URL=
COPY --chmod=755 nginx/chat.sh /docker-entrypoint.d/40-chat.sh
COPY nginx/security.inc /etc/nginx/security.inc
COPY nginx/proxy.inc.template /etc/nginx/templates/proxy.inc.template
COPY nginx/${APP}.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /src/apps/${APP}/dist /usr/share/nginx/html
EXPOSE 8080
