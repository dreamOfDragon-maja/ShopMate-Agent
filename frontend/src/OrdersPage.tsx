import {
  ArrowLeftOutlined,
  CustomerServiceOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons';
import { Alert, Button, Empty, Popconfirm, Spin } from 'antd';
import { useEffect, useState } from 'react';

import { ApiError, cancelOrder, listOrders, payOrder } from './api';
import type { AuthSession, Order } from './types';

interface OrdersPageProps {
  session: AuthSession;
  onBack: () => void;
  onAdvisor: () => void;
  onSessionExpired: () => void;
}

function formatMoney(value: unknown): string {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount.toLocaleString('zh-CN') : String(value ?? '');
}

function formatDate(value: unknown): string {
  const text = String(value ?? '');
  return text ? text.slice(0, 10) : '';
}

function formatOrderStatus(value: unknown): string {
  switch (String(value ?? '')) {
    case 'pending_payment':
      return '待支付';
    case 'paid':
      return '已支付';
    case 'shipped':
      return '已发货';
    case 'completed':
      return '已完成';
    case 'cancelled':
      return '已取消';
    default:
      return String(value || '未知');
  }
}

export function OrdersPage({ session, onBack, onAdvisor, onSessionExpired }: OrdersPageProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    listOrders()
      .then((loaded) => {
        if (!ignore) setOrders(loaded);
      })
      .catch((reason) => {
        if (ignore) return;
        if (reason instanceof ApiError && reason.status === 401) {
          onSessionExpired();
          return;
        }
        setError(reason instanceof Error ? reason.message : '订单加载失败');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [onSessionExpired]);

  async function handlePay(order: Order) {
    setActingId(order.id);
    setError(null);
    setNotice(null);
    try {
      const updated = await payOrder(order.id);
      setOrders((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setNotice(`订单 ${updated.order_number} 支付成功`);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        onSessionExpired();
        return;
      }
      setError(reason instanceof Error ? reason.message : '支付失败，请稍后重试');
    } finally {
      setActingId(null);
    }
  }

  async function handleCancel(order: Order) {
    setActingId(order.id);
    setError(null);
    setNotice(null);
    try {
      const updated = await cancelOrder(order.id);
      setOrders((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setNotice(`订单 ${updated.order_number} 已取消`);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        onSessionExpired();
        return;
      }
      setError(reason instanceof Error ? reason.message : '取消订单失败');
    } finally {
      setActingId(null);
    }
  }

  return (
    <div className="application-page">
      <header className="advisor-header">
        <div className="brand">
          <span className="brand__mark"><SafetyCertificateOutlined /></span>
          <span><strong>优选智购</strong><small>我的订单</small></span>
        </div>
        <div>
          <span>{session.user.display_name || session.user.username}</span>
          <Button icon={<CustomerServiceOutlined />} onClick={onAdvisor}>联系导购</Button>
          <Button icon={<ArrowLeftOutlined />} onClick={onBack}>返回商城</Button>
        </div>
      </header>

      <main className="application-shell">
        <section className="application-header">
          <div>
            <span>订单中心</span>
            <h1>我的订单</h1>
            <p>查看订单状态、完成支付、取消待支付订单，或联系导购处理售后。</p>
          </div>
        </section>

        <section className="application-flow">
          {error ? <Alert showIcon type="error" message={error} /> : null}
          {notice ? <Alert showIcon type="success" message={notice} /> : null}
          {loading ? (
            <div className="chat-loading"><Spin /></div>
          ) : orders.length === 0 ? (
            <Empty description="还没有订单，去导购那里挑一件吧">
              <Button type="primary" onClick={onAdvisor}>去选购</Button>
            </Empty>
          ) : (
            <div className="orders-list">
              {orders.map((order) => (
                <article className="order-card" key={order.id}>
                  <div className="order-card__top">
                    <div>
                      <strong>{order.product_name || `商品 ${order.product_id}`}</strong>
                      <span>{order.order_number}</span>
                    </div>
                    <em className={`order-status order-status--${order.status}`}>
                      {formatOrderStatus(order.status)}
                    </em>
                  </div>
                  <dl>
                    {order.product_brand ? <div><dt>品牌</dt><dd>{order.product_brand}</dd></div> : null}
                    <div><dt>数量</dt><dd>{order.quantity}</dd></div>
                    <div><dt>实付金额</dt><dd>¥{formatMoney(order.total_amount)}</dd></div>
                    <div><dt>下单时间</dt><dd>{formatDate(order.created_at)}</dd></div>
                    <div><dt>配送方式</dt><dd>{order.delivery_method === 'express' ? '加急配送' : '标准配送'}</dd></div>
                    <div><dt>收货人</dt><dd>{String(order.shipping_info?.recipient_name ?? '—')}</dd></div>
                  </dl>
                  <div className="order-actions">
                    {order.status === 'pending_payment' ? (
                      <>
                        <Button
                          type="primary"
                          loading={actingId === order.id}
                          onClick={() => void handlePay(order)}
                        >
                          去支付
                        </Button>
                        <Popconfirm
                          title="取消订单"
                          description="取消后该方案项可以重新下单。"
                          okText="取消订单"
                          cancelText="返回"
                          onConfirm={() => void handleCancel(order)}
                        >
                          <Button danger loading={actingId === order.id}>取消订单</Button>
                        </Popconfirm>
                      </>
                    ) : null}
                    {['paid', 'shipped', 'completed'].includes(order.status) ? (
                      <Button icon={<CustomerServiceOutlined />} onClick={onAdvisor}>
                        联系售后
                      </Button>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
