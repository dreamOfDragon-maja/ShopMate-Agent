import {
  ArrowLeftOutlined,
  CustomerServiceOutlined,
  SafetyCertificateOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Alert, Button, Empty, Popconfirm, Spin } from 'antd';
import { useEffect, useState } from 'react';

import { ApiError, cancelOrder, listOrders, payOrder } from './api';
import { ProductVisual } from './ProductVisual';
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
    <div className="subpage orders-page">
      <header className="subpage-header">
        <button className="brand" type="button" onClick={onBack}>
          <span className="brand__mark"><SafetyCertificateOutlined /></span>
          <span className="brand__text">
            <strong>优选智购</strong>
            <small>MY ORDERS</small>
          </span>
        </button>
        <span className="subpage-header__label eyebrow">ORDER ARCHIVE</span>
        <div className="subpage-header__actions">
          <span className="user-chip"><UserOutlined />{session.user.display_name || session.user.username}</span>
          <Button type="text" icon={<CustomerServiceOutlined />} onClick={onAdvisor}>联系导购</Button>
          <Button type="text" icon={<ArrowLeftOutlined />} onClick={onBack}>返回商城</Button>
        </div>
      </header>

      <main className="subpage-main">
        <div className="page-intro">
          <span className="eyebrow">MY ORDERS</span>
          <h1>我的订单</h1>
          <p>查看订单状态、完成支付、取消待支付订单，或联系导购处理售后。</p>
          <span className="page-intro__count">{loading ? '载入中' : `${orders.length} 笔订单`}</span>
        </div>

        {error ? <Alert showIcon type="error" message={error} /> : null}
        {notice ? <Alert showIcon type="success" message={notice} /> : null}

        {loading ? (
          <div className="page-loading"><Spin /></div>
        ) : orders.length === 0 ? (
          <div className="empty-state">
            <span className="eyebrow">NOTHING HERE YET</span>
            <h2>还没有订单</h2>
            <p>去导购那里挑一件适合你的商品吧。</p>
            <Button type="primary" onClick={onAdvisor}>去选购</Button>
          </div>
        ) : (
          <div className="orders-list">
            {orders.map((order) => (
              <article className="order-row" key={order.id}>
                <div className="order-row__visual">
                  <ProductVisual
                    name={order.product_name || `商品 ${order.product_id}`}
                    brand={order.product_brand}
                    category={order.product_category}
                    size="md"
                  />
                </div>
                <div className="order-row__main">
                  <div className="order-row__meta">
                    <span>订单 {order.order_number}</span>
                    <em className={`order-status order-status--${order.status}`}>
                      {formatOrderStatus(order.status)}
                    </em>
                  </div>
                  <h3>{order.product_name || `商品 ${order.product_id}`}</h3>
                  <p>
                    {order.product_brand || '优选商品'} · {formatDate(order.created_at)} · {order.delivery_method === 'express' ? '加急配送' : '标准配送'}
                  </p>
                  <div className="order-row__facts">
                    <div><span>数量</span><strong>{order.quantity}</strong></div>
                    <div><span>收货人</span><strong>{String(order.shipping_info?.recipient_name ?? '—')}</strong></div>
                    <div><span>发票</span><strong>{order.invoice_type === 'none' ? '暂不开票' : order.invoice_type === 'personal' ? '个人发票' : '企业发票'}</strong></div>
                  </div>
                </div>
                <div className="order-row__aside">
                  <span>实付金额</span>
                  <strong>¥{formatMoney(order.total_amount)}</strong>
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
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
