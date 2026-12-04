import type {
  ActionInterrupt,
  AfterSalesTicket,
  AuthSession,
  ChatHistory,
  ChatThread,
  Order,
  Product,
  ProductCategory,
  ProductSearchParams,
  ProductSearchResult,
  ShoppingPlan,
} from './types';

export const API_BASE = '/api/v1';

let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function authHeaders(): Record<string, string> {
  return authToken ? { Authorization: `Bearer ${authToken}` } : {};
}

async function parseError(response: Response): Promise<string> {
  const payload = await response.json().catch(() => null);
  const detail = payload?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail[0]?.msg) return String(detail[0].msg);
  return payload?.message ?? '请求失败，请稍后重试';
}

async function request<T>(
  path: string,
  init?: RequestInit,
  options: { authenticated?: boolean } = {},
): Promise<T> {
  const authenticated = options.authenticated ?? true;
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(authenticated ? authHeaders() : {}),
      ...init?.headers,
    },
  });
  if (!response.ok) {
    throw new ApiError(await parseError(response), response.status);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return response.json() as Promise<T>;
}

export async function login(username: string, password: string): Promise<AuthSession> {
  const payload = await request<{
    access_token: string;
    user: AuthSession['user'];
  }>(
    '/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    },
    { authenticated: false },
  );
  return { token: payload.access_token, user: payload.user };
}

export function getMe(): Promise<AuthSession['user']> {
  return request<AuthSession['user']>('/auth/me');
}

export function listProducts(
  category: ProductCategory | 'all',
  signal?: AbortSignal,
): Promise<Product[]> {
  const params = new URLSearchParams();
  if (category !== 'all') {
    params.set('category', category);
  }
  const query = params.toString();
  return request<Product[]>(`/products${query ? `?${query}` : ''}`, { signal }, {
    authenticated: false,
  });
}

export function searchProducts(
  params: ProductSearchParams,
  signal?: AbortSignal,
): Promise<ProductSearchResult> {
  const query = new URLSearchParams();
  if (params.keyword) query.set('keyword', params.keyword);
  if (params.category && params.category !== 'all') query.set('category', params.category);
  if (params.brand) query.set('brand', params.brand);
  if (params.min_price !== undefined) query.set('min_price', String(params.min_price));
  if (params.max_price !== undefined) query.set('max_price', String(params.max_price));
  if (params.sort) query.set('sort', params.sort);
  if (params.page) query.set('page', String(params.page));
  if (params.page_size) query.set('page_size', String(params.page_size));
  return request<ProductSearchResult>(
    `/products/search${query.toString() ? `?${query.toString()}` : ''}`,
    { signal },
    { authenticated: false },
  );
}

export function listBrands(signal?: AbortSignal): Promise<string[]> {
  return request<string[]>('/products/brands', { signal }, { authenticated: false });
}

export function getShoppingPlan(planId: string): Promise<ShoppingPlan> {
  return request<ShoppingPlan>(`/shopping-plans/${encodeURIComponent(planId)}`);
}

export interface CreateOrderInput {
  plan_id: string;
  plan_item_id: string;
  quantity?: number;
  shipping_info: {
    recipient_name: string;
    phone: string;
    address: string;
    note?: string;
  };
  payment_method?: 'online' | 'cod';
  delivery_method?: 'standard' | 'express';
  invoice_type?: 'none' | 'personal' | 'company';
  idempotency_key?: string;
}

export function createOrder(input: CreateOrderInput): Promise<Order> {
  return request<Order>('/orders', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function payOrder(orderId: string): Promise<Order> {
  return request<Order>(`/orders/${encodeURIComponent(orderId)}/pay`, {
    method: 'POST',
  });
}

export function cancelOrder(orderId: string): Promise<Order> {
  return request<Order>(`/orders/${encodeURIComponent(orderId)}/cancel`, {
    method: 'POST',
  });
}

export function listOrders(): Promise<Order[]> {
  return request<Order[]>('/orders');
}

export function listAfterSales(): Promise<AfterSalesTicket[]> {
  return request<AfterSalesTicket[]>('/after-sales');
}

export function getAfterSales(ticketId: string): Promise<AfterSalesTicket> {
  return request<AfterSalesTicket>(`/after-sales/${encodeURIComponent(ticketId)}`);
}

export interface ChatFeedbackInput {
  thread_id: string;
  message_id?: string;
  rating: 'up' | 'down';
  reason?: string;
}

export function submitFeedback(input: ChatFeedbackInput): Promise<unknown> {
  return request<unknown>('/chat/feedback', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function listChatThreads(): Promise<ChatThread[]> {
  return request<ChatThread[]>('/chat-threads');
}

export function createChatThread(title = '商品咨询'): Promise<ChatThread> {
  return request<ChatThread>('/chat-threads', {
    method: 'POST',
    body: JSON.stringify({ title }),
  });
}

export function getChatHistory(threadId: string): Promise<ChatHistory> {
  return request<ChatHistory>(`/chat-threads/${encodeURIComponent(threadId)}/messages`);
}

export function renameChatThread(
  threadId: string,
  title: string,
): Promise<ChatThread> {
  return request<ChatThread>(`/chat-threads/${encodeURIComponent(threadId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ title }),
  });
}

export async function deleteChatThread(threadId: string): Promise<void> {
  await request<void>(`/chat-threads/${encodeURIComponent(threadId)}`, {
    method: 'DELETE',
  });
}

export interface ToolStatus {
  tool: string;
  status: 'started' | 'completed';
}

export interface ChatStreamHandlers {
  onMessage: (chunk: string) => void;
  onAdditionalInfo?: (info: unknown) => void;
  onInterrupt?: (interrupt: ActionInterrupt) => void;
  onError?: (message: string) => void;
  onMessageMeta?: (messageId: string) => void;
  onToolStatus?: (status: ToolStatus) => void;
}

export async function streamChat(
  threadId: string,
  input: { message?: string; decision?: Record<string, unknown> },
  handlers: ChatStreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch(`${API_BASE}/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify({ thread_id: threadId, ...input }),
    signal,
  });
  if (!response.ok || !response.body) {
    throw new ApiError(await parseError(response), response.status);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split(/\r?\n\r?\n/);
    buffer = parts.pop() ?? '';
    parts.forEach((eventText) => handleSseEvent(eventText, handlers));
  }
  if (buffer.trim()) {
    handleSseEvent(buffer, handlers);
  }
}

function handleSseEvent(
  eventText: string,
  handlers: ChatStreamHandlers,
) {
  const lines = eventText.split(/\r?\n/);
  const event = lines.find((line) => line.startsWith('event:'))?.slice(6).trim();
  const data = lines
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trimStart())
    .join('\n');
  if (!data) return;
  if (event === 'message') {
    handlers.onMessage(parseSseMessage(data));
    return;
  }
  if (event === 'message_meta') {
    const meta = parseJsonLike(data) as { message_id?: string } | null;
    if (meta?.message_id) handlers.onMessageMeta?.(meta.message_id);
    return;
  }
  if (event === 'tool_status') {
    const status = parseJsonLike(data) as ToolStatus | null;
    if (status?.tool && status.status) handlers.onToolStatus?.(status);
    return;
  }
  if (event === 'interrupt') {
    const interrupt = parseInterrupt(data);
    if (interrupt) handlers.onInterrupt?.(interrupt);
    return;
  }
  if (event === 'additional_info') {
    handlers.onAdditionalInfo?.(parseJsonLike(data) ?? data);
  }
  if (event === 'error') {
    handlers.onError?.(parseSseMessage(data));
  }
}

function parseSseMessage(data: string): string {
  try {
    const value = JSON.parse(data) as unknown;
    return typeof value === 'string' ? value : JSON.stringify(value);
  } catch {
    return data;
  }
}

function parseInterrupt(data: string): ActionInterrupt | null {
  const parsed = parseJsonLike(data);
  const value = Array.isArray(parsed) ? parsed[0] : parsed;
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Partial<ActionInterrupt>;
  if ((!('plan' in candidate) && !('ticket' in candidate)) || typeof candidate.confirm_info !== 'string') {
    return null;
  }
  return {
    plan: candidate.plan,
    ticket: candidate.ticket,
    confirm_info: candidate.confirm_info,
    action: Array.isArray(candidate.action)
      ? candidate.action.filter((item): item is 'approve' | 'reject' =>
          item === 'approve' || item === 'reject',
        )
      : ['approve', 'reject'],
  };
}

function parseJsonLike(data: string): unknown {
  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
}
