FROM node:18-alpine

WORKDIR /app

COPY backend/package*.json ./
RUN npm install --omit=dev

COPY backend/ ./
COPY frontend/ ../frontend/

EXPOSE 4000
CMD ["node", "src/server.js"]
