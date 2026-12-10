# AKY-KDS model servisi (FastAPI)
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app

# libgomp: xgboost'un çok çekirdekli hesaplaması için gerekli
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements-service.txt .
RUN pip install -r requirements-service.txt

COPY src ./src
COPY service ./service

# Eğitilmiş model dosyaları imaja KOPYALANMAZ; docker-compose ile
# ./model/artifacts klasörü salt okunur olarak /app/artifacts'a bağlanır.
EXPOSE 8000
CMD ["uvicorn", "service.main:app", "--host", "0.0.0.0", "--port", "8000"]
