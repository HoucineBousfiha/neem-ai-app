# The live server for a host (PLAN.md 7.10, L6). Built from the repository's root, because it shares
# src/shared/live with the app:  docker build -f realtime/Dockerfile -t neem-live .
FROM node:24-slim
WORKDIR /neem/realtime
COPY realtime/package.json realtime/package-lock.json ./
RUN npm ci --omit=dev
COPY realtime/src ./src
COPY src/shared/live ../src/shared/live
USER node
ENV PORT=8090
EXPOSE 8090
CMD ["node", "src/main.ts"]
