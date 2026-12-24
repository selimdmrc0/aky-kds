# AKY-KDS klinik API (NestJS + Prisma)
FROM node:22-slim

RUN apt-get update && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app/backend

COPY backend/package.json backend/package-lock.json ./
RUN npm ci

COPY backend/ ./
# seed, referans aralıklarını model klasöründeki CSV'den okur
COPY model/src/reference_ranges.csv /app/model/src/reference_ranges.csv
# birim dönüşüm tablosu (çalışma anında da okunur)
COPY model/src/unit_conversions.csv /app/model/src/unit_conversions.csv
RUN npx prisma generate && npm run build

EXPOSE 3000
# Açılışta migration'ları uygula ve demo verisini yükle (seed tekrar çalıştırılabilir), sonra başlat.
CMD ["sh", "-c", "npx prisma migrate deploy && npx prisma db seed && node dist/src/main"]
