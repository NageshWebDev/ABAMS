import smtplib
from email.message import EmailMessage
from pathlib import Path

from fastapi import HTTPException, status

from app.config import Settings

_OUTBOX = Path(__file__).resolve().parents[2] / "outbox"


def send_html_email(
    settings: Settings,
    *,
    to: str,
    subject: str,
    html: str,
) -> bool:
    """Send HTML mail. Returns True when the message was only saved for local testing."""
    host = settings.smtp_host.strip().lower()
    sender = settings.smtp_from.strip() or "asset-builder@localhost"
    if host in {"", "test", "local"}:
        _save_test_message(to=to, sender=sender, subject=subject, html=html)
        return True

    message = _build_message(to=to, sender=sender, subject=subject, html=html)
    try:
        with smtplib.SMTP(settings.smtp_host.strip(), settings.smtp_port, timeout=30) as smtp:
            smtp.ehlo()
            if settings.smtp_starttls:
                smtp.starttls()
                smtp.ehlo()
            if settings.smtp_user.strip():
                smtp.login(settings.smtp_user.strip(), settings.smtp_password)
            smtp.send_message(message)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not send email: {exc}",
        ) from exc
    return False


def _build_message(*, to: str, sender: str, subject: str, html: str) -> EmailMessage:
    message = EmailMessage()
    message["Subject"] = subject.replace("\r", " ").replace("\n", " ").strip() or "Email"
    message["From"] = sender
    message["To"] = to.strip()
    message.set_content("This message uses HTML. Open it in a mail client that shows HTML.")
    message.add_alternative(html, subtype="html")
    return message


def _save_test_message(*, to: str, sender: str, subject: str, html: str) -> None:
    _OUTBOX.mkdir(parents=True, exist_ok=True)
    message = _build_message(to=to, sender=sender, subject=subject, html=html)
    safe_to = "".join(ch if ch.isalnum() or ch in "._-" else "_" for ch in to.strip())[:80]
    path = _OUTBOX / f"{safe_to}.eml"
    path.write_bytes(message.as_bytes())
    print(f"[mail test] saved {path}  to={to.strip()}  subject={message['Subject']}", flush=True)
