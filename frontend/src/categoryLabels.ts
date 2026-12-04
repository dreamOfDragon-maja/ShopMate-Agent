export const CATEGORY_LABELS: Record<string, string> = {
  digital: '数码影音',
  appliance: '家用电器',
  beauty: '美妆个护',
  maternal: '母婴亲子',
};

export function formatCategoryLabel(value: unknown): string {
  if (value === null || value === undefined) return '商品';
  const key = String(value);
  return CATEGORY_LABELS[key] ?? key;
}
