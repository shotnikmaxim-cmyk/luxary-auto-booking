FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY prisma ./prisma
RUN npx prisma generate
COPY src ./src
COPY package.json ./
EXPOSE 3000
CMD ["sh", "-c", "npm run db:deploy && npm run db:seed && npm start"]
