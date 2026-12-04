export type ProductCategory = 'digital' | 'appliance' | 'beauty' | 'maternal';

export interface Product {
  id: number;
  name: string;
  document_name: string;
  category: ProductCategory;
  brand: string;
  image_url: string | null;
  description: string;
  min_price: number | null;
  max_price: number | null;
  target_group: string;
  highlights: string[];
  status: string;
}

export interface UserSummary {
  id: number;
  username: string;
  email: string;
  display_name: string | null;
}

export interface AuthSession {
  token: string;
  user: UserSummary;
}

export interface ChatThread {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id?: string;
  role: 'user' | 'assistant';
  content: string;
  additionalInfo?: AdditionalInfo[];
  additional_info?: unknown;
}

export interface ChatHistory {
  thread_id: string;
  messages: ChatMessage[];
  interrupt: ActionInterrupt | null;
  additional_info?: unknown;
}

export interface ActionInterrupt {
  plan?: unknown;
  ticket?: unknown;
  confirm_info: string;
  action: Array<'approve' | 'reject'>;
}

export interface KnowledgeSource {
  source_id: string;
  document_name?: string | null;
  section_path?: string | string[] | null;
  content?: string | null;
  score?: number | null;
  [key: string]: unknown;
}

export interface AdditionalProduct {
  id?: number | string;
  plan_id?: string | null;
  product_id?: number | string;
  name?: string;
  product_name?: string;
  category?: string;
  brand?: string;
  image_url?: string | null;
  description?: string | null;
  min_price?: number | string | null;
  max_price?: number | string | null;
  unit_price?: number | string | null;
  target_group?: string | null;
  highlights?: string[];
  recommendation_reason?: string | null;
  reason?: string | null;
  status?: string | null;
  [key: string]: unknown;
}

export interface AdditionalOrder {
  id?: string;
  order_number?: string | null;
  status?: string | null;
  created_at?: string | null;
  paid_at?: string | null;
  product_id?: number | string;
  product_name?: string | null;
  product_category?: string | null;
  product_brand?: string | null;
  quantity?: number;
  unit_price?: number | string | null;
  total_amount?: number | string | null;
  shipping_info?: Record<string, unknown> | null;
  delivery_method?: string | null;
  invoice_type?: string | null;
  [key: string]: unknown;
}

export interface ComparisonProduct {
  product_id: number;
  name: string;
  brand: string;
  category: string;
  min_price: number | string | null;
  max_price: number | string | null;
  target_group: string | null;
  highlights: string[];
  warranty: string;
  return_policy: string;
}

export interface ComparisonInfo {
  title: string;
  aspects: string[];
  products: ComparisonProduct[];
}

export type AdditionalInfo =
  | { type: 'sources'; sources: KnowledgeSource[] }
  | { type: 'products'; title: string; products: AdditionalProduct[] }
  | { type: 'orders'; title: string; orders: AdditionalOrder[] }
  | { type: 'comparison'; comparison: ComparisonInfo };

export interface ProductSearchParams {
  keyword?: string;
  category?: ProductCategory | 'all';
  brand?: string;
  min_price?: number;
  max_price?: number;
  sort?: 'recommended' | 'price_asc' | 'price_desc' | 'newest';
  page?: number;
  page_size?: number;
}

export interface ProductSearchResult {
  items: Product[];
  total: number;
  page: number;
  page_size: number;
}

export interface AfterSalesProgress {
  node: string;
  status: string;
  remark: string | null;
  created_at: string;
}

export interface AfterSalesTicket {
  id: string;
  ticket_number: string;
  order_id: string;
  order_number: string | null;
  product_id: number;
  product_name: string | null;
  product_category?: string | null;
  issue_type: string;
  issue_description: string;
  desired_resolution: string | null;
  status: string;
  created_at: string;
  progress: AfterSalesProgress[];
}

export interface ShoppingPlanItem {
  id: string;
  product_id: number;
  product_name: string;
  category: string;
  brand: string | null;
  image_url: string | null;
  unit_price: number | string | null;
  priority: number;
  recommendation_reason: string | null;
  status: string;
}

export interface ShoppingPlan {
  id: string;
  plan_name: string;
  summary: string | null;
  customer_profile: Record<string, unknown>;
  total_budget: number | string | null;
  status: string;
  items: ShoppingPlanItem[];
}

export type OrderStatus =
  | 'pending_payment'
  | 'paid'
  | 'shipped'
  | 'completed'
  | 'cancelled';

export interface Order {
  id: string;
  order_number: string;
  status: OrderStatus;
  product_id: number;
  product_name: string | null;
  product_category: string | null;
  product_brand: string | null;
  quantity: number;
  unit_price: number | string;
  total_amount: number | string;
  shipping_info: Record<string, unknown>;
  payment_method: string;
  delivery_method: string;
  invoice_type: string;
  created_at: string;
  paid_at: string | null;
}
