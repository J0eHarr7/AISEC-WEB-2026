FROM node:20-alpine

# Create the joe user and secret directory (flag mounted via volume)
RUN adduser -D joe && \
    mkdir -p /home/joe/.secret && \
    chown joe:joe /home/joe/.secret

WORKDIR /app

COPY package*.json ./
RUN npm install --production

COPY . .

EXPOSE 3000

CMD ["node", "src/app.js"]
