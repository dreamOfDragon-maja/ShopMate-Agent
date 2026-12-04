import {
  ArrowLeftOutlined,
  CustomerServiceOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons';
import { Alert, Button, Empty, Spin, Timeline } from 'antd';
import { useEffect, useState } from 'react';

import { ApiError, listAfterSales } from './api';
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
    <div className="application-page">
      <header className="advisor-header">
        <div className="brand">
          <span className="brand__mark"><SafetyCertificateOutlined /></span>
          <span><strong>优选智购</strong><small>售后服务</small></span>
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
            <span>售后中心</span>
            <h1>我的售后工单</h1>
            <p>查看退换货、维修、退款申请的处理进度，或在导购中发起新的售后申请。</p>
          </div>
        </section>

        <section className="application-flow">
          {error ? <Alert showIcon type="error" message={error} /> : null}
          {loading ? (
            <div className="chat-loading"><Spin /></div>
          ) : tickets.length === 0 ? (
            <Empty description="还没有售后工单">
              <Button type="primary" onClick={onAdvisor}>联系导购申请售后</Button>
            </Empty>
          ) : (
            <div className="after-sales-list">
              {tickets.map((ticket) => (
                <article className="after-sales-card" key={ticket.id}>
                  <div className="after-sales-card__top">
                    <div>
                      <strong>{ticket.product_name || `商品 ${ticket.product_id}`}</strong>
                      <span>{ticket.ticket_number}</span>
                    </div>
                    <span className={`order-status order-status--${ticket.status}`}>
                      {TICKET_STATUS_LABELS[ticket.status] ?? ticket.status}
                    </span>
                  </div>
                  <dl>
                    <div><dt>问题类型</dt><dd>{ISSUE_TYPE_LABELS[ticket.issue_type] ?? ticket.issue_type}</dd></div>
                    <div><dt>关联订单</dt><dd>{ticket.order_number || ticket.order_id}</dd></div>
                    <div><dt>申请时间</dt><dd>{formatDate(ticket.created_at)}</dd></div>
                    {ticket.desired_resolution ? <div><dt>期望处理</dt><dd>{ticket.desired_resolution}</dd></div> : null}
                  </dl>
                  <p className="after-sales-card__description">{ticket.issue_description}</p>
                  {ticket.progress.length ? (
                    <Timeline
                      className="after-sales-progress"
                      items={ticket.progress.map((item) => ({
                        color:
                          item.status === 'done'
                            ? 'green'
                            : item.status === 'processing'
                              ? 'blue'
                              : 'gray',
                        children: (
                          <span>
                            <strong>{item.node}</strong>
                            {item.remark ? `：${item.remark}` : ''}
                            <small>{formatDate(item.created_at)}</small>
                          </span>
                        ),
                      }))}
                    />
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
