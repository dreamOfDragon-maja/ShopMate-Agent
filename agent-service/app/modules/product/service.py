from sqlalchemy.ext.asyncio import AsyncSession
from decimal import Decimal
from app.modules.product.repository import ProductRepository
from app.modules.product.models import Product


class ProductService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.repository = ProductRepository(session)

    async def list_products(
        self,
        category: str | None = None,
    ) -> list[Product]:
        return await self.repository.query_by_category(category)

    async def search_products(
        self,
        keyword: str | None,
        category: str | None,
        brand: str | None,
        min_price: Decimal | None,
        max_price: Decimal | None,
        sort: str,
        page: int,
        page_size: int,
    ) -> tuple[list[Product], int]:
        return await self.repository.search(
            keyword=keyword,
            category=category,
            brand=brand,
            min_price=min_price,
            max_price=max_price,
            sort=sort,
            page=page,
            page_size=page_size,
        )

    async def list_brands(self) -> list[str]:
        return await self.repository.list_brands()

    async def list_candidates(
            self,
            categories: list[str],
            max_price: Decimal | None,
            limit_per_category: int,
    ) -> list[Product]:
        candidate_products: list[Product] = []
        # 利用 dict.fromkeys() 对分类去重
        for category in dict.fromkeys(categories):
            products = await self.repository.find_limited_by_category(
                category=category,
                max_price=max_price,
                limit=limit_per_category,
            )
            candidate_products.extend(products)

        return candidate_products