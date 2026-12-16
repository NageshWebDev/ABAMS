from datetime import datetime

from pydantic import BaseModel, Field


class CommentCreate(BaseModel):
    body: str = Field(min_length=1, max_length=2000)


class CommentOut(BaseModel):
    id: int
    package_id: int
    body: str
    created_at: datetime
    author_id: int
    author_name: str


class CommentReactionOut(BaseModel):
    emoji: str
    count: int
    reacted: bool


class CommentMessageOut(BaseModel):
    id: int
    body: str
    created_at: datetime
    updated_at: datetime | None = None
    author_id: int
    author_name: str
    reactions: list[CommentReactionOut] = []


class CommentPinOut(BaseModel):
    id: int
    package_id: int
    page_key: str | None
    x: float
    y: float
    created_at: datetime
    resolved: bool = False
    comments: list[CommentMessageOut]


class CommentEdit(BaseModel):
    body: str = Field(min_length=1, max_length=2000)


class CommentResolve(BaseModel):
    resolved: bool


class CommentReactionIn(BaseModel):
    emoji: str = Field(min_length=1, max_length=16)


class CommentDeleteOut(BaseModel):
    pin_removed: bool


class CommentPinCreate(BaseModel):
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    page_key: str | None = Field(default=None, max_length=128)
    body: str = Field(min_length=1, max_length=2000)


class CommentPinReply(BaseModel):
    body: str = Field(min_length=1, max_length=2000)


REACTION_EMOJIS = ("👍", "👀", "✅", "❤️")
