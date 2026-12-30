# TIME WREST — production-образ (Next.js 16 + встроенный node:sqlite)
FROM node:24-alpine

WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    DATA_DIR=/app/data

# Зависимости (включая devDependencies: нужны tsx для seed/backup и TypeScript для сборки)
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# Исходники и сборка
COPY . .
RUN npm run build

# Каталог данных (SQLite-база, загрузки, резервные копии). Подключите volume для сохранности.
RUN mkdir -p /app/data /app/backups
VOLUME ["/app/data", "/app/backups"]

EXPOSE 3000

# AUTO_SEED=true — при первом запуске пустой базы автоматически наполнит её демо-данными
CMD ["sh", "-c", "if [ \"$AUTO_SEED\" = \"true\" ]; then npm run ensure-db; fi && npx next start -H 0.0.0.0 -p ${PORT:-3000}"]
