import { ArrowRightOutlined } from '@ant-design/icons';
import { Button } from 'antd';

import { CATEGORY_LABELS } from './categoryLabels';
import { ProductVisual } from './ProductVisual';
import type { Product } from './types';

interface ProductCardProps {
  product: Product;
  onView: (product: Product) => void;
}

export function ProductCard({ product, onView }: ProductCardProps) {
  return (
    <article className="product-card">
      <button
        className="product-card__visual"
        type="button"
        aria-label={`查看 ${product.name}`}
        onClick={() => onView(product)}
      >
        <ProductVisual
          name={product.name}
          brand={product.brand}
          category={product.category}
          imageUrl={product.image_url}
          size="md"
        />
        <span className="product-card__badge">
          {CATEGORY_LABELS[product.category] ?? '优选商品'}
        </span>
        <span className="product-card__open"><ArrowRightOutlined /></span>
      </button>

      <div className="product-card__body">
        <div className="product-card__eyebrow">
          <span>{product.brand}</span>
          <span>{product.target_group || '通用'}</span>
        </div>
        <h3 title={product.name}>{product.name}</h3>
        <p className="product-card__description">{product.description}</p>
        <ul className="product-card__tags">
          {product.highlights.slice(0, 3).map((highlight) => (
            <li key={highlight}>{highlight}</li>
          ))}
        </ul>
        <div className="product-card__footer">
          <div className="product-card__price">
            <span>参考价</span>
            {product.min_price !== null ? (
              <strong>¥{product.min_price.toLocaleString('zh-CN')}<small> 起</small></strong>
            ) : (
              <strong>价格咨询</strong>
            )}
          </div>
          <Button type="text" onClick={() => onView(product)}>
            查看详情 <ArrowRightOutlined />
          </Button>
        </div>
      </div>
    </article>
  );
}
