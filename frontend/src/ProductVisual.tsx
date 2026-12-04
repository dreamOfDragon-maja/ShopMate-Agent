import {
  AudioOutlined,
  HeartOutlined,
  SkinOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { useState } from 'react';

import { CATEGORY_LABELS } from './categoryLabels';

type VisualSize = 'sm' | 'md' | 'lg' | 'hero';

interface ProductVisualProps {
  name: string;
  brand?: string | null;
  category?: string | null;
  imageUrl?: string | null;
  size?: VisualSize;
  className?: string;
}

const CATEGORY_META: Record<
  string,
  { icon: React.ReactNode; tone: string }
> = {
  digital: { icon: <AudioOutlined />, tone: 'ink' },
  appliance: { icon: <ThunderboltOutlined />, tone: 'sand' },
  beauty: { icon: <SkinOutlined />, tone: 'rose' },
  maternal: { icon: <HeartOutlined />, tone: 'sky' },
};

export function ProductVisual({
  name,
  brand,
  category,
  imageUrl,
  size = 'md',
  className = '',
}: ProductVisualProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const meta = CATEGORY_META[category ?? ''] ?? {
    icon: <span>·</span>,
    tone: 'stone',
  };
  const label = CATEGORY_LABELS[category ?? ''] ?? '优选商品';

  return (
    <div
      className={`product-visual product-visual--${meta.tone} product-visual--${size} ${className}`.trim()}
      aria-label={name}
    >
      {imageUrl && !imageFailed ? (
        <img
          src={imageUrl}
          alt={name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImageFailed(true)}
        />
      ) : (
        <>
          <span className="product-visual__ring" />
          <span className="product-visual__icon">{meta.icon}</span>
          <span className="product-visual__label">{label}</span>
          {brand ? <span className="product-visual__brand">{brand}</span> : null}
          <span className="product-visual__name">{name}</span>
        </>
      )}
    </div>
  );
}
