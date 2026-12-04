from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.after_sales.exceptions import (
    AfterSalesOrderNotFoundError,
    AfterSalesOrderStateError,
    AfterSalesTicketNotFoundError,
)
from app.modules.after_sales.models import AfterSalesProgress, AfterSalesTicket
from app.modules.after_sales.repository import AfterSalesRepository
from app.modules.after_sales.schemas import (
    AfterSalesProgressResponse,
    AfterSalesTicketCreate,
    AfterSalesTicketResponse,
)
from app.modules.order.models import ShopOrder
from app.modules.order.repository import OrderRepository
from app.modules.product.models import Product
from app.modules.product.repository import ProductRepository


class AfterSalesService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.repository = AfterSalesRepository(session)
        self.order_repository = OrderRepository(session)
        self.product_repository = ProductRepository(session)

    async def create_ticket(
        self,
        user_id: int,
        data: AfterSalesTicketCreate,
    ) -> UUID:
        order = await self.order_repository.find_owned(data.order_id, user_id)
        if order is None:
            raise AfterSalesOrderNotFoundError
        if order.status not in {"paid", "shipped", "completed"}:
            raise AfterSalesOrderStateError

        try:
            ticket = await self.repository.create_ticket(
                AfterSalesTicket(
                    user_id=user_id,
                    order_id=order.id,
                    product_id=order.product_id,
                    ticket_number=self._new_ticket_number(),
                    issue_type=data.issue_type,
                    issue_description=data.issue_description,
                    desired_resolution=data.desired_resolution,
                )
            )
            # 初始进度：申请已提交 -> 审核处理中
            self.repository.add_progress(
                AfterSalesProgress(
                    ticket_id=ticket.id,
                    node="提交申请",
                    status="done",
                    remark="售后申请提交成功",
                )
            )
            self.repository.add_progress(
                AfterSalesProgress(
                    ticket_id=ticket.id,
                    node="审核处理",
                    status="processing",
                )
            )
            await self.session.commit()
            return ticket.id
        except Exception:
            await self.session.rollback()
            raise

    async def list_by_user(self, user_id: int) -> list[AfterSalesTicket]:
        return await self.repository.list_by_user(user_id)

    async def list_progress(self, ticket_ids: list[UUID]) -> list[AfterSalesProgress]:
        return await self.repository.list_progress(ticket_ids)

    async def list_tickets(self, user_id: int) -> list[AfterSalesTicketResponse]:
        tickets = await self.repository.list_by_user(user_id)
        if not tickets:
            return []

        progress = await self.repository.list_progress([ticket.id for ticket in tickets])
        orders = await self.order_repository.list_by_user(user_id)
        products = await self.product_repository.find_by_ids(
            sorted({ticket.product_id for ticket in tickets})
        )

        order_map = {order.id: order for order in orders}
        product_map = {product.id: product for product in products}
        progress_map: dict[UUID, list[AfterSalesProgress]] = {}
        for item in progress:
            progress_map.setdefault(item.ticket_id, []).append(item)

        return [
            self._to_response(
                ticket,
                order_map.get(ticket.order_id),
                product_map.get(ticket.product_id),
                progress_map.get(ticket.id, []),
            )
            for ticket in tickets
        ]

    async def get_ticket(
        self,
        user_id: int,
        ticket_id: UUID,
    ) -> AfterSalesTicketResponse:
        ticket = await self.repository.find_owned(ticket_id, user_id)
        if ticket is None:
            raise AfterSalesTicketNotFoundError

        progress = await self.repository.list_progress([ticket.id])
        order = await self.order_repository.find_owned(ticket.order_id, user_id)
        products = await self.product_repository.find_by_ids([ticket.product_id])
        product = products[0] if products else None
        return self._to_response(ticket, order, product, progress)

    @staticmethod
    def _to_response(
        ticket: AfterSalesTicket,
        order: ShopOrder | None,
        product: Product | None,
        progress: list[AfterSalesProgress],
    ) -> AfterSalesTicketResponse:
        return AfterSalesTicketResponse(
            id=ticket.id,
            ticket_number=ticket.ticket_number,
            order_id=ticket.order_id,
            order_number=order.order_number if order else None,
            product_id=ticket.product_id,
            product_name=product.name if product else None,
            product_category=product.category if product else None,
            issue_type=ticket.issue_type,
            issue_description=ticket.issue_description,
            desired_resolution=ticket.desired_resolution,
            status=ticket.status,
            created_at=ticket.created_at,
            progress=[
                AfterSalesProgressResponse(
                    node=item.node,
                    status=item.status,
                    remark=item.remark,
                    created_at=item.created_at,
                )
                for item in progress
            ],
        )

    @staticmethod
    def _new_ticket_number() -> str:
        from datetime import datetime, timezone
        from uuid import uuid4

        now = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")
        return f"AS{now}{uuid4().hex[:6].upper()}"
