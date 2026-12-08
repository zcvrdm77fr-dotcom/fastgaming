FROM node:24-alpine
WORKDIR /app
COPY railway.mjs .
COPY kortteli ./kortteli
COPY harbor-and-deed ./harbor-and-deed
ENV NODE_ENV=production
CMD ["node", "railway.mjs"]
