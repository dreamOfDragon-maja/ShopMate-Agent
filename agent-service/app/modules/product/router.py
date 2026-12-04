from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.infra.database import get_session
from app.modules.product.schemas import ProductResponse, ProductSearchResponse
from app.modules.product.service import ProductService

router = APIRouter(prefix="/api/v1/products", tags=["产品管理相关接口"])


def get_product_service(session: AsyncSession = Depends(get_session)):
    service = ProductService(session)
    yield service


@router.get("/search", response_model=ProductSearchResponse)
async def search_products(
    keyword: str | None = None,
    category: str | None = None,
    brand: str | None = None,
    min_price: Decimal | None = None,
    max_price: Decimal | None = None,
    sort: Literal["recommended", "price_asc", "price_desc", "newest"] = "recommended",
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    service: ProductService = Depends(get_product_service),
) -> ProductSearchResponse:
    items, total = await service.search_products(
        keyword=keyword,
        category=category,
        brand=brand,
        min_price=min_price,
        max_price=max_price,
        sort=sort,
        page=page,
        page_size=page_size,
    )
    return ProductSearchResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/brands", response_model=list[str])
async def list_brands(
    service: ProductService = Depends(get_product_service),
) -> list[str]:
    return await service.list_brands()


@router.get("", response_model=list[ProductResponse])
async def list_products(
    category: str | None = None,
    service: ProductService = Depends(get_product_service),
) -> list[ProductResponse]:
    return await service.list_products(category)


@router.get("/candidates", response_model=list[ProductResponse])
async def list_candidates(
    categories: list[str] = Query(min_length=1),
    max_price: Decimal | None = None,
    limit_per_category: int = 5,
    service: ProductService = Depends(get_product_service),
) -> list[ProductResponse]:
    return await service.list_candidates(
        categories=categories,
        max_price=max_price,
        limit_per_category=limit_per_category,
    )
