# syntax=docker/dockerfile:1
# Railway can send only kortteli/ as the Docker build context. Pull its sibling
# files from the same Git commit. Local context builds use the pinned release SHA.
FROM scratch AS siblings
ARG RAILWAY_GIT_COMMIT_SHA=daf2a978352087ad0ebc847461eeafc641fd733b
ADD https://github.com/zcvrdm77fr-dotcom/fastgaming.git#${RAILWAY_GIT_COMMIT_SHA} /source

FROM node:24-alpine
WORKDIR /app/kortteli
COPY . .
COPY --from=siblings /source/railway.mjs /app/railway.mjs
COPY --from=siblings /source/harbor-and-deed /app/harbor-and-deed
ENV NODE_ENV=production FASTGAMING_GATEWAY=1
CMD ["node", "server.js"]
