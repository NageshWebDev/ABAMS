from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models.user import User
from app.schemas.comment import (
    CommentCreate,
    CommentDeleteOut,
    CommentEdit,
    CommentMessageOut,
    CommentOut,
    CommentPinCreate,
    CommentPinOut,
    CommentPinReply,
    CommentReactionIn,
    CommentResolve,
)
from app.services import comment_service

router = APIRouter(tags=["comments"])


@router.get(
    "/api/asset-packages/{package_id}/comments",
    response_model=list[CommentOut],
)
def get_comments(
    package_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[CommentOut]:
    return comment_service.list_comments(db, package_id, user.id)


@router.post(
    "/api/asset-packages/{package_id}/comments",
    response_model=CommentOut,
    status_code=status.HTTP_201_CREATED,
)
def post_comment(
    package_id: int,
    payload: CommentCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> CommentOut:
    return comment_service.add_comment(db, package_id, user, payload.body)


@router.get(
    "/api/asset-packages/{package_id}/comment-pins",
    response_model=list[CommentPinOut],
)
def get_comment_pins(
    package_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[CommentPinOut]:
    return comment_service.list_pins(db, package_id, user.id)


@router.post(
    "/api/asset-packages/{package_id}/comment-pins",
    response_model=CommentPinOut,
    status_code=status.HTTP_201_CREATED,
)
def post_comment_pin(
    package_id: int,
    payload: CommentPinCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> CommentPinOut:
    return comment_service.add_pin(
        db,
        package_id,
        user,
        x=payload.x,
        y=payload.y,
        page_key=payload.page_key,
        body=payload.body,
    )


@router.post(
    "/api/asset-packages/{package_id}/comment-pins/{pin_id}/comments",
    response_model=CommentMessageOut,
    status_code=status.HTTP_201_CREATED,
)
def post_comment_pin_reply(
    package_id: int,
    pin_id: int,
    payload: CommentPinReply,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> CommentMessageOut:
    return comment_service.add_pin_reply(db, package_id, pin_id, user, payload.body)


@router.patch(
    "/api/asset-packages/{package_id}/comment-pins/{pin_id}",
    response_model=CommentPinOut,
)
def patch_comment_pin(
    package_id: int,
    pin_id: int,
    payload: CommentResolve,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> CommentPinOut:
    return comment_service.set_pin_resolved(
        db, package_id, pin_id, user, payload.resolved
    )


@router.patch(
    "/api/asset-packages/{package_id}/comment-pins/{pin_id}/comments/{comment_id}",
    response_model=CommentMessageOut,
)
def patch_comment_pin_comment(
    package_id: int,
    pin_id: int,
    comment_id: int,
    payload: CommentEdit,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> CommentMessageOut:
    return comment_service.edit_pin_comment(
        db, package_id, pin_id, comment_id, user, payload.body
    )


@router.delete(
    "/api/asset-packages/{package_id}/comment-pins/{pin_id}/comments/{comment_id}",
    response_model=CommentDeleteOut,
)
def delete_comment_pin_comment(
    package_id: int,
    pin_id: int,
    comment_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> CommentDeleteOut:
    return comment_service.delete_pin_comment(
        db, package_id, pin_id, comment_id, user
    )


@router.post(
    "/api/asset-packages/{package_id}/comment-pins/{pin_id}/comments/{comment_id}/reactions",
    response_model=CommentMessageOut,
)
def post_comment_reaction(
    package_id: int,
    pin_id: int,
    comment_id: int,
    payload: CommentReactionIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> CommentMessageOut:
    return comment_service.toggle_reaction(
        db, package_id, pin_id, comment_id, user, payload.emoji
    )
