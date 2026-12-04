from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import CurrentUser
from app.infra.database import get_session
from app.modules.after_sales.schemas import AfterSalesTicketResponse
from app.modules.after_sales.service import AfterSalesService

router = APIRouter(prefix="/api/v1/after-sales", tags=["售后接口"])


def get_after_sales_service(
    session: AsyncSession = Depends(get_session),
) -> AfterSalesService:
    return AfterSalesService(session)


@router.get(
    "",
    response_model=list[AfterSalesTicketResponse],
    summary="查询我的售后工单",
)
async def list_after_sales(
    user: CurrentUser,
    service: AfterSalesService = Depends(get_after_sales_service),
) -> list[AfterSalesTicketResponse]:
    return await service.list_tickets(user.id)


@router.get(
    "/{ticket_id}",
    response_model=AfterSalesTicketResponse,
    summary="查询售后工单详情",
)
async def get_after_sales(
    ticket_id: UUID,
    user: CurrentUser,
    service: AfterSalesService = Depends(get_after_sales_service),
) -> AfterSalesTicketResponse:
    return await service.get_ticket(user.id, ticket_id)
