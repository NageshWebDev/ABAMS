from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models.user import User
from app.schemas.user import AuthResponse, LoginRequest, SignupRequest, UserOut
from app.services import auth_service, project_service
from app.schemas.project import ProjectOut

router = APIRouter(tags=["auth"])


@router.post("/api/auth/signup", response_model=AuthResponse)
def signup(payload: SignupRequest, db: Session = Depends(get_db)) -> AuthResponse:
    user = auth_service.signup(
        db,
        email=payload.email,
        password=payload.password,
        name=payload.name or "",
    )
    return AuthResponse(token=auth_service.issue_token(user.id), user=UserOut.model_validate(user))


@router.post("/api/auth/login", response_model=AuthResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> AuthResponse:
    user = auth_service.login(db, email=payload.email, password=payload.password)
    return AuthResponse(token=auth_service.issue_token(user.id), user=UserOut.model_validate(user))


@router.get("/api/auth/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)) -> User:
    return user


@router.get("/api/me/projects", response_model=list[ProjectOut])
def my_projects(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ProjectOut]:
    return project_service.list_projects_for_user(db, user.id)
