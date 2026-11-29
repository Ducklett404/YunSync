FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app
COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/app ./app
COPY miniapp/src/data/cookbook.json miniapp/src/data/howtocook.json miniapp/src/data/howtocook-LICENSE.txt /miniapp/src/data/
COPY backend/alembic ./alembic
COPY backend/alembic.ini ./alembic.ini
COPY backend/seeds ./seeds
COPY backend/scripts ./scripts

EXPOSE 8000
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port 8000"]
