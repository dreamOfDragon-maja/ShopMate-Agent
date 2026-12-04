from uuid import UUID, uuid4

from sqlalchemy import BigInteger, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.common.models import Base, CreateAtMixin
# 注册 users、chat_threads 表到 Base.metadata，否则外键无法解析
from app.modules.user.models import User  # noqa: F401
from app.modules.chat_thread.models import ChatThread  # noqa: F401


class ChatFeedback(Base, CreateAtMixin):
    """用户对助手回答的反馈"""

    __tablename__ = "chat_feedback"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        default=uuid4,
    )
    user_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("users.id"),
    )
    thread_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("chat_threads.id", ondelete="CASCADE"),
    )
    message_id: Mapped[str | None] = mapped_column(String(80))
    rating: Mapped[str] = mapped_column(String(10))
    reason: Mapped[str | None] = mapped_column(Text)
