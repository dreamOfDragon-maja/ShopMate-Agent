import type {
  AdditionalInfo,
  AdditionalOrder,
  AdditionalProduct,
  ComparisonInfo,
  KnowledgeSource,
} from './types';

export function normalizeAdditionalInfo(raw: unknown): AdditionalInfo[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    if (raw.length === 0) return [];
    if (looksLikeOrders(raw)) return orderInfo(raw);
    if (looksLikeProducts(raw)) return productInfo(raw, '推荐商品');
    return sourceInfo(raw);
  }
  if (typeof raw !== 'object') return [];

  const record = raw as Record<string, unknown>;
  const groups: AdditionalInfo[] = [];

  const rawSources = record.knowledge_sources ?? record.sources;
  if (rawSources) {
    groups.push(...sourceInfo(rawSources));
  }

  const rawProducts =
    record.candidate_products ?? record.plan_items ?? record.products;
  if (rawProducts) {
    const title = record.plan_items
      ? '已保存的购物方案'
      : record.candidate_products
        ? '推荐商品'
        : '商品';
    groups.push(...productInfo(rawProducts, title));
  }

  const rawOrders = record.orders;
  if (rawOrders) {
    groups.push(...orderInfo(rawOrders));
  }

  const rawComparison = record.comparison;
  if (rawComparison && typeof rawComparison === 'object') {
    groups.push({
      type: 'comparison',
      comparison: rawComparison as ComparisonInfo,
    });
  }

  if (groups.length > 0) {
    return groups;
  }

  if (looksLikeOrder(record)) {
    return orderInfo([record]);
  }

  return sourceInfo(record);
}

function sourceInfo(raw: unknown): AdditionalInfo[] {
  const sources = normalizeSources(raw);
  return sources.length ? [{ type: 'sources', sources }] : [];
}

function productInfo(raw: unknown, title: string): AdditionalInfo[] {
  const products = normalizeProducts(raw);
  return products.length ? [{ type: 'products', title, products }] : [];
}

function orderInfo(raw: unknown): AdditionalInfo[] {
  const orders = normalizeOrders(raw);
  return orders.length ? [{ type: 'orders', title: '订单信息', orders }] : [];
}

function normalizeSources(raw: unknown): KnowledgeSource[] {
  if (typeof raw === 'object' && !Array.isArray(raw) && raw !== null && 'source_id' in raw) {
    return [raw as KnowledgeSource];
  }
  const entries: Array<[string | undefined, unknown]> = Array.isArray(raw)
    ? raw.map((item) => [undefined, item])
    : Object.entries(raw as Record<string, unknown>);
  return entries
    .filter((entry): entry is [string | undefined, Record<string, unknown>] =>
      Boolean(entry[1]) && typeof entry[1] === 'object',
    )
    .map(([sourceId, item]) => ({
      ...item,
      source_id: String(item.source_id ?? sourceId ?? ''),
    }))
    .filter((item) => item.source_id);
}

function normalizeProducts(raw: unknown): AdditionalProduct[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is AdditionalProduct => Boolean(item) && typeof item === 'object');
}

function normalizeOrders(raw: unknown): AdditionalOrder[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is AdditionalOrder =>
    Boolean(item) && typeof item === 'object' && looksLikeOrder(item as Record<string, unknown>),
  );
}

function looksLikeOrders(items: unknown[]): boolean {
  return items.some((item) =>
    Boolean(item) && typeof item === 'object' && looksLikeOrder(item as Record<string, unknown>),
  );
}

function looksLikeProducts(items: unknown[]): boolean {
  return items.some(
    (item) =>
      item !== null &&
      typeof item === 'object' &&
      ('product_id' in item || 'min_price' in item || 'unit_price' in item),
  );
}

function looksLikeOrder(record: Record<string, unknown>): boolean {
  return Boolean(
    record.order_number ||
    record.order_id ||
    record.total_amount ||
    record.shipping_info ||
    record.paid_at,
  );
}

export function attachInfoToLastAssistantMessage<T extends { role: string; additionalInfo?: AdditionalInfo[] }>(
  messages: T[],
  info: AdditionalInfo[],
): T[] {
  if (info.length === 0) return messages;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index].role === 'assistant') {
      const next = [...messages];
      next[index] = {
        ...messages[index],
        additionalInfo: [...(messages[index].additionalInfo ?? []), ...info],
      };
      return next;
    }
  }
  return messages;
}
