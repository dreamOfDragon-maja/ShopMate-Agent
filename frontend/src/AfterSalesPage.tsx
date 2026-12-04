import {
  ArrowLeftOutlined,
  CustomerServiceOutlined,
  SafetyCertificateOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Alert, Button, Spin } from 'antd';
import { useEffect, useState } from 'react';

import { ApiError, listAfterSales } from './api';
import { ProductVisual } from './ProductVisual';
import type { AfterSalesTicket, AuthSession } from './types';

interface AfterSalesPageProps {
  session: AuthSession;
  onBack: () => void;
  onAdvisor: () => void;
  onSessionExpired: () => void;
}

const ISSUE_TYPE_LABELS: Record<string, string> = {
  return: '退货',
  exchange: '换货',
  repair: '维修',
  refund: '退款',
  other: '其他',
};

const TICKET_STATUS_LABELS: Record<string, string> = {
  submitted: '已提交',
  reviewing: '审核中',
  approved: '已通过',
  rejected: '已驳回',
  completed: '已完成',
};

function formatDate(value: unknown): string {
  const text = String(value ?? '');
  return text ? text.slice(0, 10) : '';
}

export function AfterSalesPage({ session, onBack, onAdvisor, onSessionExpired }: AfterSalesPageProps) {
  const [tickets, setTickets] = useState<AfterSalesTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    listAfterSales()
      .then((loaded) => {
        if (!ignore) setTickets(loaded);
      })
      .catch((reason) => {
        if (ignore) return;
        if (reason instanceof ApiError && reason.status === 401) {
          onSessionExpired();
          return;
        }
        setError(reason instanceof Error ? reason.message : '售后工单加载失败');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [onSessionExpired]);

  return (
    <div className="subpage after-sales-page">
      <header className="subpage-header">
        <button className="brand" type="button" onClick={onBack}>
          <span className="brand__mark"><SafetyCertificateOutlined /></span>
          <span className="brand__text">
            <strong>优选智购</strong>
            <small>AFTER SALES</small>
          </span>
        </button>
        <span className="subpage-header__label eyebrow">SERVICE DESK</span>
        <div className="subpage-header__actions">
          <span className="user-chip"><UserOutlined />{session.user.display_name || session.user.username}</span>
          <Button type="text" icon={<CustomerServiceOutlined />} onClick={onAdvisor}>联系导购</Button>
          <Button type="text" icon={<ArrowLeftOutlined />} onClick={onBack}>返回商城</Button>
        </div>
      </header>

      <main className="subpage-main">
        <div className="page-intro">
          <span className="eyebrow">AFTER SALES</span>
          <h1>我的售后工单</h1>
          <p>查看退换货、维修、退款申请的处理进度，或在导购中发起新的售后申请。</p>
          <span className="page-intro__count">{loading ? '载入中' : `${tickets.length} 个工单`}</span>
        </div>

        {error ? <Alert showIcon type="error" message={error} /> : null}

        {loading ? (
          <div className="page-loading"><Spin /></div>
        ) : tickets.length === 0 ? (
          <div className="empty-state">
            <span className="eyebrow">NO SERVICE TICKETS</span>
            <h2>还没有售后工单</h2>
            <p>如果在使用中遇到问题，可以让导购协助你发起售后。</p>
            <Button type="primary" onClick={onAdvisor}>联系导购申请售后</Button>
          </div>
        ) : (
          <div className="ticket-list">
            {tickets.map((ticket) => (
              <article className="ticket-card" key={ticket.id}>
                <div className="ticket-card__top">
                  <div className="ticket-card__product">
                    <ProductVisual
                      name={ticket.product_name || `商品 ${ticket.product_id}`}
                      brand={null}
                      category={ticket.product_category ?? null}
                      size="sm"
                    />
                    <div>
                      <span className="eyebrow">{ticket.ticket_number}</span>
                      <h3>{ticket.product_name || `商品 ${ticket.product_id}`}</h3>
                      <p>{ISSUE_TYPE_LABELS[ticket.issue_type] ?? ticket.issue_type} · {formatDate(ticket.created_at)}</p>
                    </div>
                  </div>
                  <span className={`order-status order-status--${ticket.status}`}>
                    {TICKET_STATUS_LABELS[ticket.status] ?? ticket.status}
                  </span>
                </div>

                <p className="ticket-card__desc">{ticket.issue_description}</p>

                <div className="ticket-card__meta">
                  <div><span>关联订单</span><strong>{ticket.order_number || ticket.order_id}</strong></div>
                  {ticket.desired_resolution ? <div><span>期望处理</span><strong>{ticket.desired_resolution}</strong></div> : null}
                </div>

                {ticket.progress.length ? (
                  <div className="ticket-progress">
                    {ticket.progress.map((item, index) => (
                      <div
                        className={`progress-step progress-step--${item.status}`}
                        key={`${item.node}-${index}`}
                      >
                        <span className="progress-dot" />
                        <div>
                          <strong>{item.node}</strong>
                          <small>
                            {item.remark ? `${item.remark} · ` : ''}
                            {formatDate(item.created_at)}
                          </small>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
