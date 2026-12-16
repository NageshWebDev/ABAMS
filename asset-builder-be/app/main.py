from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routers import assets, auth, comments, files, mail, projects, users

settings = get_settings()

app = FastAPI(
    title="Asset Builder API",
    description="Projects and nested file/folder trees for Asset Builder.",
    version="0.1.0",
)

# Dev-friendly CORS: FE runs on localhost/127.0.0.1 (any port) and calls :8000.
# Auth uses a bearer token, not cookies, so credentials stay off. Methods are
# explicit so PATCH preflights are never rejected by the browser.
_LOCAL_ORIGINS = list(
    dict.fromkeys(
        [
            *settings.cors_origin_list,
            "http://localhost:3000",
            "http://127.0.0.1:3000",
            "http://localhost:3001",
            "http://127.0.0.1:3001",
        ]
    )
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_LOCAL_ORIGINS,
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1):\d+",
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"],
    allow_headers=["Authorization", "Content-Type", "Accept", "Origin", "X-Requested-With"],
    max_age=600,
)

app.include_router(auth.router)
app.include_router(users.router)
app.include_router(projects.router)
app.include_router(files.router)
app.include_router(assets.router)
app.include_router(comments.router)
app.include_router(mail.router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
