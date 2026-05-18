FROM node:20-alpine

WORKDIR /app

COPY package.json ./

RUN npm install

COPY . .

RUN npm run build

EXPOSE 4000

CMD ["npx", "next", "start", "-p", "4000"]