from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ChatRequest(BaseModel):
    """基础对话请求"""

    thread_id: UUID
    message: str | None = Field(default=None, min_length=1)
    decision: dict[str, Any] | None = None


class ChatFeedbackCreate(BaseModel):
    """用户对助手回答的反馈"""

    thread_id: UUID
    message_id: str | None = Field(default=None, max_length=80)
    rating: Literal["up", "down"]
    reason: str | None = Field(default=None, max_length=500)


class ChatFeedbackResponse(BaseModel):
    """反馈响应"""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    thread_id: UUID
    message_id: str | None = None
    rating: str
    created_at: datetime