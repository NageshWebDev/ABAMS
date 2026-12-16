from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.asset_comment import AssetComment
from app.models.asset_comment_pin import AssetCommentPin
from app.models.asset_comment_reaction import AssetCommentReaction
from app.models.user import User
from app.schemas.comment import (
    REACTION_EMOJIS,
    CommentDeleteOut,
    CommentMessageOut,
    CommentOut,
    CommentPinOut,
    CommentReactionOut,
)
from app.services import project_service


def _to_out(row: AssetComment, author: User) -> CommentOut:
    return CommentOut(
        id=row.id,
        package_id=row.package_id,
        body=row.body,
        created_at=row.created_at,
        author_id=author.id,
        author_name=author.name,
    )


def list_comments(db: Session, package_id: int, user_id: int) -> list[CommentOut]:
    project_service.assert_owns_node(db, package_id, user_id)
    rows = db.scalars(
        select(AssetComment)
        .where(AssetComment.package_id == package_id)
        .order_by(AssetComment.created_at.asc(), AssetComment.id.asc())
    ).all()
    authors = {
        user.id: user
        for user in db.scalars(
            select(User).where(User.id.in_({row.user_id for row in rows} or {-1}))
        ).all()
    }
    return [
        _to_out(row, authors[row.user_id])
        for row in rows
        if row.user_id in authors
    ]


def add_comment(
    db: Session, package_id: int, user: User, body: str
) -> CommentOut:
    project_service.assert_owns_node(db, package_id, user.id)
    text = body.strip()
    if not text:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Comment is empty")
    row = AssetComment(package_id=package_id, user_id=user.id, body=text[:2000])
    db.add(row)
    db.commit()
    db.refresh(row)
    return _to_out(row, user)


def _message(
    row: AssetComment,
    author: User,
    reactions: list[CommentReactionOut] | None = None,
) -> CommentMessageOut:
    return CommentMessageOut(
        id=row.id,
        body=row.body,
        created_at=row.created_at,
        updated_at=row.updated_at,
        author_id=author.id,
        author_name=author.name,
        reactions=reactions or [],
    )


def _authors(db: Session, user_ids: set[int]) -> dict[int, User]:
    if not user_ids:
        return {}
    return {
        user.id: user
        for user in db.scalars(select(User).where(User.id.in_(user_ids))).all()
    }


def _reaction_map(
    rows: list[AssetCommentReaction], viewer_id: int
) -> dict[int, list[CommentReactionOut]]:
    grouped: dict[int, dict[str, CommentReactionOut]] = {}
    for row in rows:
        bucket = grouped.setdefault(row.comment_id, {})
        current = bucket.get(row.emoji)
        if current is None:
            current = CommentReactionOut(emoji=row.emoji, count=0, reacted=False)
            bucket[row.emoji] = current
        current.count += 1
        if row.user_id == viewer_id:
            current.reacted = True
    order = {emoji: index for index, emoji in enumerate(REACTION_EMOJIS)}
    return {
        comment_id: sorted(
            bucket.values(),
            key=lambda item: order.get(item.emoji, len(order)),
        )
        for comment_id, bucket in grouped.items()
    }


def _load_reactions(
    db: Session, comment_ids: list[int], viewer_id: int
) -> dict[int, list[CommentReactionOut]]:
    if not comment_ids:
        return {}
    rows = db.scalars(
        select(AssetCommentReaction).where(
            AssetCommentReaction.comment_id.in_(comment_ids)
        )
    ).all()
    return _reaction_map(list(rows), viewer_id)


def _pin_out(
    pin: AssetCommentPin,
    comments: list[AssetComment],
    authors: dict[int, User],
    reactions: dict[int, list[CommentReactionOut]] | None = None,
) -> CommentPinOut:
    reaction_map = reactions or {}
    messages = [
        _message(row, authors[row.user_id], reaction_map.get(row.id, []))
        for row in comments
        if row.user_id in authors
    ]
    return CommentPinOut(
        id=pin.id,
        package_id=pin.package_id,
        page_key=pin.page_key,
        x=pin.x,
        y=pin.y,
        created_at=pin.created_at,
        resolved=pin.resolved_at is not None,
        comments=messages,
    )


def list_pins(db: Session, package_id: int, user_id: int) -> list[CommentPinOut]:
    project_service.assert_owns_node(db, package_id, user_id)
    pins = db.scalars(
        select(AssetCommentPin)
        .where(AssetCommentPin.package_id == package_id)
        .order_by(AssetCommentPin.created_at.asc(), AssetCommentPin.id.asc())
    ).all()
    if not pins:
        return []
    pin_ids = [pin.id for pin in pins]
    comments = db.scalars(
        select(AssetComment)
        .where(AssetComment.pin_id.in_(pin_ids))
        .order_by(AssetComment.created_at.asc(), AssetComment.id.asc())
    ).all()
    grouped: dict[int, list[AssetComment]] = {pin_id: [] for pin_id in pin_ids}
    for row in comments:
        if row.pin_id is not None:
            grouped.setdefault(row.pin_id, []).append(row)
    authors = _authors(db, {row.user_id for row in comments})
    comment_ids = [row.id for row in comments]
    reactions = _load_reactions(db, comment_ids, user_id)
    return [
        _pin_out(pin, grouped.get(pin.id, []), authors, reactions) for pin in pins
    ]


def _clean_body(body: str) -> str:
    text = body.strip()
    if not text:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Comment is empty")
    return text[:2000]


def add_pin(
    db: Session,
    package_id: int,
    user: User,
    *,
    x: float,
    y: float,
    page_key: str | None,
    body: str,
) -> CommentPinOut:
    project_service.assert_owns_node(db, package_id, user.id)
    text = _clean_body(body)
    key = page_key.strip() if page_key else None
    pin = AssetCommentPin(
        package_id=package_id,
        page_key=key or None,
        x=x,
        y=y,
        user_id=user.id,
    )
    db.add(pin)
    db.flush()
    row = AssetComment(
        package_id=package_id,
        pin_id=pin.id,
        user_id=user.id,
        body=text,
    )
    db.add(row)
    db.commit()
    db.refresh(pin)
    db.refresh(row)
    return _pin_out(pin, [row], {user.id: user})


def add_pin_reply(
    db: Session, package_id: int, pin_id: int, user: User, body: str
) -> CommentMessageOut:
    project_service.assert_owns_node(db, package_id, user.id)
    pin = db.get(AssetCommentPin, pin_id)
    if pin is None or pin.package_id != package_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Comment pin not found")
    text = _clean_body(body)
    row = AssetComment(
        package_id=package_id,
        pin_id=pin.id,
        user_id=user.id,
        body=text,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _message(row, user)


def _require_pin(db: Session, package_id: int, pin_id: int) -> AssetCommentPin:
    pin = db.get(AssetCommentPin, pin_id)
    if pin is None or pin.package_id != package_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Comment pin not found")
    return pin


def _require_comment(
    db: Session, package_id: int, pin_id: int, comment_id: int
) -> AssetComment:
    row = db.get(AssetComment, comment_id)
    if row is None or row.package_id != package_id or row.pin_id != pin_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Comment not found")
    return row


def _message_for(
    db: Session, row: AssetComment, viewer_id: int
) -> CommentMessageOut:
    author = db.get(User, row.user_id)
    if author is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Comment not found")
    reactions = _load_reactions(db, [row.id], viewer_id)
    return _message(row, author, reactions.get(row.id, []))


def set_pin_resolved(
    db: Session, package_id: int, pin_id: int, user: User, resolved: bool
) -> CommentPinOut:
    project_service.assert_owns_node(db, package_id, user.id)
    pin = _require_pin(db, package_id, pin_id)
    pin.resolved_at = datetime.now(timezone.utc) if resolved else None
    comments = db.scalars(
        select(AssetComment)
        .where(AssetComment.pin_id == pin.id)
        .order_by(AssetComment.created_at.asc(), AssetComment.id.asc())
    ).all()
    db.commit()
    db.refresh(pin)
    authors = _authors(db, {row.user_id for row in comments})
    reactions = _load_reactions(db, [row.id for row in comments], user.id)
    return _pin_out(pin, list(comments), authors, reactions)


def edit_pin_comment(
    db: Session,
    package_id: int,
    pin_id: int,
    comment_id: int,
    user: User,
    body: str,
) -> CommentMessageOut:
    project_service.assert_owns_node(db, package_id, user.id)
    _require_pin(db, package_id, pin_id)
    row = _require_comment(db, package_id, pin_id, comment_id)
    if row.user_id != user.id:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, detail="You can only edit your own comment"
        )
    row.body = _clean_body(body)
    row.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(row)
    return _message_for(db, row, user.id)


def delete_pin_comment(
    db: Session, package_id: int, pin_id: int, comment_id: int, user: User
) -> CommentDeleteOut:
    project_service.assert_owns_node(db, package_id, user.id)
    pin = _require_pin(db, package_id, pin_id)
    row = _require_comment(db, package_id, pin_id, comment_id)
    if row.user_id != user.id:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, detail="You can only delete your own comment"
        )
    db.delete(row)
    db.flush()
    remaining = db.scalars(
        select(AssetComment.id).where(AssetComment.pin_id == pin.id)
    ).first()
    pin_removed = remaining is None
    if pin_removed:
        db.delete(pin)
    db.commit()
    return CommentDeleteOut(pin_removed=pin_removed)


def toggle_reaction(
    db: Session,
    package_id: int,
    pin_id: int,
    comment_id: int,
    user: User,
    emoji: str,
) -> CommentMessageOut:
    project_service.assert_owns_node(db, package_id, user.id)
    if emoji not in REACTION_EMOJIS:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Unknown reaction")
    _require_pin(db, package_id, pin_id)
    row = _require_comment(db, package_id, pin_id, comment_id)
    existing = db.scalars(
        select(AssetCommentReaction).where(
            AssetCommentReaction.comment_id == row.id,
            AssetCommentReaction.user_id == user.id,
            AssetCommentReaction.emoji == emoji,
        )
    ).first()
    if existing is None:
        db.add(
            AssetCommentReaction(comment_id=row.id, user_id=user.id, emoji=emoji)
        )
    else:
        db.delete(existing)
    db.commit()
    db.refresh(row)
    return _message_for(db, row, user.id)
