# Asset Builder Backend

FastAPI + SQLAlchemy + PostgreSQL API for the Asset Builder **Projects** explorer.

## Stack

- Python 3.11+
- FastAPI
- SQLAlchemy 2
- PostgreSQL (psycopg3)
- Alembic

## Setup

```bash
cd asset-builder-be
python -m venv .venv

# Windows
.venv\Scripts\activate

# macOS / Linux
source .venv/bin/activate

pip install -r requirements.txt
copy .env.example .env   # or: cp .env.example .env
```

Create the database (once):

```bash
psql -U postgres -c "CREATE DATABASE asset_builder;"
```

Run migrations and seed:

```bash
alembic upgrade head
python -m app.seed
```

Start the API:

```bash
uvicorn app.main:app --reload --port 8000
```

- Health: http://127.0.0.1:8000/health
- Docs: http://127.0.0.1:8000/docs

## Dummy user

Until auth exists, the FE uses `user_id = 1` (Alice from the seed).

## CORS

`CORS_ORIGINS` in `.env` defaults to the Next.js dev origin (`http://localhost:3000`).
