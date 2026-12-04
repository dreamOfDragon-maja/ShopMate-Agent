import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  FileTextOutlined,
  IdcardOutlined,
  PayCircleOutlined,
  SafetyCertificateOutlined,
  ShoppingOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Descriptions,
  Form,
  Input,
  Radio,
  Spin,
  Steps,
  Tag,
} from 'antd';
import { useEffect, useRef, useState } from 'react';

import { ApiError, createOrder, getShoppingPlan, payOrder } from './api';
import { formatCategoryLabel } from './categoryLabels';
import type { AuthSession, Order, ShoppingPlan, ShoppingPlanItem } from './types';

interface CheckoutPageProps {
  session: AuthSession;
  onBack: () => void;
  onSessionExpired: () => void;
}

interface ShippingFormValues {
  recipient_name: string;
  phone: string;
  address: string;
  note?: string;
}

const CHECKOUT_STEPS = [
  { title: '价格确认', icon: <ShoppingOutlined /> },
  { title: '收货信息', icon: <IdcardOutlined /> },
  { title: '配送方式', icon: <FileTextOutlined /> },
  { title: '发票信息', icon: <FileTextOutlined /> },
  { title: '确认支付', icon: <CheckCircleOutlined /> },
];

function formatMoney(value: unknown): string {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount.toLocaleString('zh-CN') : String(value ?? '');
}

export function CheckoutPage({ session, onBack, onSessionExpired }: CheckoutPageProps) {
  const params = new URLSearchParams(window.location.search);
  const productId = params.get('product_id');
  const planId = params.get('plan_id');
  const itemId = params.get('item_id');

  const [form] = Form.useForm<ShippingFormValues>();
  const idempotencyKey = useRef(crypto.randomUUID());
  const [plan, setPlan] = useState<ShoppingPlan | null>(null);
  const [loadingPlan, setLoadingPlan] = useState(true);
  const [currentStep, setCurrentStep] = useState(0);
  const [deliveryMethod, setDeliveryMethod] = useState<'standard' | 'express'>('standard');
  const [invoiceType, setInvoiceType] = useState<'none' | 'personal' | 'company'>('none');
  const [submitting, setSubmitting] = useState(false);
  const [order, setOrder] = useState<Order | null>(null);
  const [paid, setPaid] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!planId) {
      setLoadingPlan(false);
      return;
    }
    let ignore = false;
    getShoppingPlan(planId)
      .then((loaded) => {
        if (!ignore) setPlan(loaded);
      })
      .catch((reason) => {
        if (ignore) return;
        if (reason instanceof ApiError && reason.status === 401) {
          onSessionExpired();
          return;
        }
        setError(reason instanceof Error ? reason.message : '购物方案加载失败');
      })
      .finally(() => {
        if (!ignore) setLoadingPlan(false);
      });
    return () => {
      ignore = true;
    };
  }, [onSessionExpired, planId]);

  const item: ShoppingPlanItem | undefined = plan?.items.find((entry) => entry.id === itemId);
  const itemPrice = Number(item?.unit_price ?? 0);
  const totalAmount = itemPrice;
  const canCheckout = Boolean(
    planId &&
    itemId &&
    item &&
    item.status === 'pending' &&
    plan?.status === 'active' &&
    itemPrice > 0,
  );

  async function nextStep() {
    setError(null);
    if (currentStep === 1) {
      try {
        await form.validateFields();
      } catch {
        return;
      }
    }
    setCurrentStep((step) => Math.min(step + 1, CHECKOUT_STEPS.length - 1));
  }

  async function submitPayment() {
    if (!planId || !itemId || submitting || paid) return;
    let shipping: ShippingFormValues;
    try {
      shipping = await form.validateFields();
    } catch {
      setCurrentStep(1);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      let currentOrder = order;
      if (!currentOrder) {
        currentOrder = await createOrder({
          plan_id: planId,
          plan_item_id: itemId,
          quantity: 1,
          shipping_info: {
            recipient_name: shipping.recipient_name,
            phone: shipping.phone,
            address: shipping.address,
            note: shipping.note,
          },
          payment_method: 'online',
          delivery_method: deliveryMethod,
          invoice_type: invoiceType,
          idempotency_key: idempotencyKey.current,
        });
        setOrder(currentOrder);
      }
      const paidOrder = await payOrder(currentOrder.id);
      setOrder(paidOrder);
      setPaid(true);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        onSessionExpired();
        return;
      }
      setError(reason instanceof Error ? reason.message : '支付失败，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="application-page">
      <header className="advisor-header">
        <div className="brand">
          <span className="brand__mark"><SafetyCertificateOutlined /></span>
          <span><strong>优选智购</strong><small>订单结算</small></span>
        </div>
        <div>
          <span>{session.user.display_name || session.user.username}</span>
          <Button icon={<ArrowLeftOutlined />} onClick={onBack}>返回顾问</Button>
        </div>
      </header>

      <main className="application-shell">
        <section className="application-header">
          <div>
            <span>当前商品</span>
            <h1>{item?.product_name ?? (productId ? `商品 ID：${productId}` : '未选择商品')}</h1>
            <p>请确认商品、收货信息和发票信息后提交订单。支付能力为演示通道，接入支付网关后可替换。</p>
          </div>
        </section>

        <section className="application-flow">
          {loadingPlan ? <div className="chat-loading"><Spin /></div> : null}
          <Steps current={paid ? CHECKOUT_STEPS.length : currentStep} items={CHECKOUT_STEPS} />

          {error ? <Alert showIcon type="error" message={error} /> : null}
          {!loadingPlan && (!planId || !itemId) ? (
            <Alert
              showIcon
              type="warning"
              message="缺少购物方案信息"
              description="当前入口没有携带 plan_id 或 item_id，请从智能导购的购物方案卡片进入结算。"
            />
          ) : null}
          {!loadingPlan && plan && !canCheckout && !paid ? (
            <Alert
              showIcon
              type="warning"
              message="当前方案项不可下单"
              description={`方案状态：${plan.status}，商品项状态：${item?.status ?? '不存在'}。请返回顾问刷新方案后重试。`}
            />
          ) : null}

          {paid && order ? (
            <Alert
              showIcon
              type="success"
              message="订单支付成功"
              description={`订单号：${order.order_number}，实付 ¥${formatMoney(order.total_amount)}。可在智能导购中咨询发货、退换货或维修。`}
            />
          ) : loadingPlan ? null : (
            <div className="application-step-body">
              {currentStep === 0 ? (
                <CheckoutSummary item={item} plan={plan} totalAmount={totalAmount} />
              ) : null}

              {currentStep === 1 ? (
                <Form
                  form={form}
                  layout="vertical"
                  initialValues={{
                    recipient_name: session.user.display_name || session.user.username,
                    phone: '',
                    address: '',
                    note: '',
                  }}
                >
                  <h2>收货信息</h2>
                  <Form.Item
                    label="收货人"
                    name="recipient_name"
                    rules={[{ required: true, message: '请输入收货人姓名' }]}
                  >
                    <Input maxLength={40} placeholder="请输入收货人姓名" />
                  </Form.Item>
                  <Form.Item
                    label="手机号"
                    name="phone"
                    rules={[
                      { required: true, message: '请输入手机号' },
                      { pattern: /^1[3-9]\d{9}$/, message: '请输入有效的 11 位手机号' },
                    ]}
                  >
                    <Input maxLength={11} placeholder="用于接收配送通知" />
                  </Form.Item>
                  <Form.Item
                    label="收货地址"
                    name="address"
                    rules={[
                      { required: true, message: '请输入收货地址' },
                      { min: 5, message: '地址至少需要 5 个字符' },
                    ]}
                  >
                    <Input.TextArea
                      autoSize={{ minRows: 2, maxRows: 4 }}
                      maxLength={300}
                      showCount
                      placeholder="省/市/区/街道/门牌号"
                    />
                  </Form.Item>
                  <Form.Item label="备注" name="note">
                    <Input.TextArea
                      autoSize={{ minRows: 2, maxRows: 3 }}
                      maxLength={200}
                      showCount
                      placeholder="选填，例如：工作日送达"
                    />
                  </Form.Item>
                </Form>
              ) : null}

              {currentStep === 2 ? (
                <div>
                  <h2>配送方式</h2>
                  <Radio.Group
                    value={deliveryMethod}
                    onChange={(event) => setDeliveryMethod(event.target.value)}
                  >
                    <Radio value="standard">标准配送（包邮，预计 3-5 天送达）</Radio>
                    <Radio value="express">加急配送（包邮，优先发货）</Radio>
                  </Radio.Group>
                </div>
              ) : null}

              {currentStep === 3 ? (
                <div>
                  <h2>发票信息</h2>
                  <Radio.Group
                    value={invoiceType}
                    onChange={(event) => setInvoiceType(event.target.value)}
                  >
                    <Radio value="none">暂不开票</Radio>
                    <Radio value="personal">个人电子普通发票</Radio>
                    <Radio value="company">企业电子普通发票</Radio>
                  </Radio.Group>
                  <p className="checkout-note">发票将在订单完成后按实际支付金额开具。</p>
                </div>
              ) : null}

              {currentStep === 4 ? (
                <div>
                  <h2>确认支付</h2>
                  <Descriptions column={1} bordered size="small">
                    <Descriptions.Item label="商品">
                      {item?.product_name ?? '未选择商品'}
                    </Descriptions.Item>
                    <Descriptions.Item label="商品单价">
                      ¥{formatMoney(itemPrice)}
                    </Descriptions.Item>
                    <Descriptions.Item label="收货人">
                      {form.getFieldValue('recipient_name')}
                    </Descriptions.Item>
                    <Descriptions.Item label="联系电话">
                      {form.getFieldValue('phone')}
                    </Descriptions.Item>
                    <Descriptions.Item label="收货地址">
                      {form.getFieldValue('address')}
                    </Descriptions.Item>
                    <Descriptions.Item label="配送方式">
                      {deliveryMethod === 'express' ? '加急配送（包邮）' : '标准配送（包邮）'}
                    </Descriptions.Item>
                    <Descriptions.Item label="发票">
                      {invoiceType === 'none'
                        ? '暂不开票'
                        : invoiceType === 'personal'
                          ? '个人电子普通发票'
                          : '企业电子普通发票'}
                    </Descriptions.Item>
                    <Descriptions.Item label="应付金额">
                      <strong>¥{formatMoney(totalAmount)}</strong>
                    </Descriptions.Item>
                  </Descriptions>
                  <p className="checkout-note">当前为演示支付通道，点击后将直接创建并支付订单。</p>
                </div>
              ) : null}

              <div className="application-actions">
                {currentStep > 0 && !paid ? (
                  <Button onClick={() => setCurrentStep((step) => step - 1)}>上一步</Button>
                ) : null}
                {currentStep < CHECKOUT_STEPS.length - 1 ? (
                  <Button type="primary" onClick={() => void nextStep()} disabled={!canCheckout}>
                    下一步
                  </Button>
                ) : (
                  <Button
                    type="primary"
                    icon={<PayCircleOutlined />}
                    loading={submitting}
                    disabled={!canCheckout || paid}
                    onClick={() => void submitPayment()}
                  >
                    确认支付
                  </Button>
                )}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function CheckoutSummary({
  item,
  plan,
  totalAmount,
}: {
  item: ShoppingPlanItem | undefined;
  plan: ShoppingPlan | null;
  totalAmount: number;
}) {
  if (!item) {
    return <Alert showIcon type="warning" message="未找到商品项，请返回顾问重新选择" />;
  }
  return (
    <div>
      <h2>价格确认</h2>
      <Descriptions column={1} bordered size="small">
        <Descriptions.Item label="商品">{item.product_name}</Descriptions.Item>
        <Descriptions.Item label="品牌">{item.brand ?? '—'}</Descriptions.Item>
        <Descriptions.Item label="分类">
          <Tag>{formatCategoryLabel(item.category)}</Tag>
        </Descriptions.Item>
        <Descriptions.Item label="单价">¥{formatMoney(item.unit_price)}</Descriptions.Item>
        <Descriptions.Item label="数量">1</Descriptions.Item>
        <Descriptions.Item label="方案">{plan?.plan_name ?? '—'}</Descriptions.Item>
        <Descriptions.Item label="合计">
          <strong>¥{formatMoney(totalAmount)}</strong>
        </Descriptions.Item>
      </Descriptions>
      {item.recommendation_reason ? (
        <p className="checkout-note">推荐理由：{item.recommendation_reason}</p>
      ) : null}
    </div>
  );
}
