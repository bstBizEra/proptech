# The web app (WP-0158). Build from the repository root. The map style is fixed when the image is built.
FROM docker.io/library/node:22.22.0-alpine@sha256:e4bf2a82ad0a4037d28035ae71529873c069b13eb0455466ae0bc13363826e34 AS build
RUN npm install --global pnpm@10.28.0
WORKDIR /srv
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/web/package.json apps/web/
COPY apps/mobile/package.json apps/mobile/
COPY packages packages
COPY patches patches
RUN pnpm install --frozen-lockfile --filter "@proptech/web..."
COPY apps/web apps/web
ARG NEXT_PUBLIC_MAP_STYLE_URL=
ENV NEXT_PUBLIC_MAP_STYLE_URL=$NEXT_PUBLIC_MAP_STYLE_URL NEXT_TELEMETRY_DISABLED=1 NEXT_STANDALONE=1 API_ORIGIN=http://api:8000
RUN pnpm --filter @proptech/web build

FROM docker.io/library/node:22.22.0-alpine@sha256:e4bf2a82ad0a4037d28035ae71529873c069b13eb0455466ae0bc13363826e34
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /srv
COPY --from=build /srv/apps/web/.next/standalone ./
COPY --from=build /srv/apps/web/.next/static apps/web/.next/static
COPY --from=build /srv/apps/web/public apps/web/public
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=4 CMD wget -q -O /dev/null http://127.0.0.1:3000/about
CMD ["node", "apps/web/server.js"]
