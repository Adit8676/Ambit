FROM node:24-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY frontend ./frontend
RUN npm run build

FROM node:24-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY backend ./backend
COPY --from=build /app/frontend/public ./frontend/public
USER node
ENV NODE_ENV=production PORT=8080
EXPOSE 8080
CMD ["npm","start"]
