import re

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, field_validator

from app.config import get_settings
from app.deps import get_current_user
from app.models.user import User
from app.services.mail_service import send_html_email

router = APIRouter(tags=["mail"])

_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class SendEmailRequest(BaseModel):
    to: str = Field(min_length=3, max_length=320)
    subject: str = Field(min_length=1, max_length=200)
    html: str = Field(min_length=1, max_length=2_000_000)

    @field_validator("to")
    @classmethod
    def recipient_is_email(cls, value: str) -> str:
        cleaned = value.strip()
        if not _EMAIL.match(cleaned):
            raise ValueError("Enter a valid email address")
        return cleaned


class SendEmailResponse(BaseModel):
    ok: bool = True
    test: bool = False


@router.post("/api/email/send", response_model=SendEmailResponse)
def send_email(
    payload: SendEmailRequest,
    _user: User = Depends(get_current_user),
) -> SendEmailResponse:
    test = send_html_email(
        get_settings(),
        to=str(payload.to),
        subject=payload.subject,
        html=payload.html,
    )
    return SendEmailResponse(test=test)
