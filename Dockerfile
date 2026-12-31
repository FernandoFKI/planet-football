# Planet Football 3D — imagem única: a API serve também o frontend.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm ci
COPY . .
RUN npm run build -w @pf/web

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3333 \
    WEB_DIST=/app/apps/web/dist
COPY --from=build /app/package.json /app/package-lock.json /app/.npmrc ./
COPY --from=build /app/apps/api/package.json apps/api/
COPY --from=build /app/apps/web/package.json apps/web/
COPY --from=build /app/packages/shared packages/shared
RUN npm ci --omit=dev --workspace @pf/api --include-workspace-root=false
COPY --from=build /app/apps/api apps/api
COPY --from=build /app/apps/web/dist apps/web/dist
# sem root: o processo só escreve no cache de escudos (.cache/media)
RUN mkdir -p apps/api/.cache && chown -R node:node apps/api/.cache
USER node
WORKDIR /app/apps/api
EXPOSE 3333
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s CMD node -e "fetch('http://localhost:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["npm", "run", "start:prod"]
