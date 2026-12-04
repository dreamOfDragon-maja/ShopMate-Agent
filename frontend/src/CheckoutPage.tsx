import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  FileTextOutlined,
  IdcardOutlined,
  PayCircleOutlined,
  SafetyCertificateOutlined,
  ShoppingOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Alert, Button, Form, Input, Radio, Spin, Steps } from 'antd';
import { useEffect, useRef, useState } from 'react';

import { ApiError, createOrder, getShoppingPlan, payOrder } from './api';
import { formatCategoryLabel } from './categoryLabels';
import { navigate } from './navigation';
import { ProductVisual } from './ProductVisual';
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
    <div className="subpage checkout-page">
      <header className="subpage-header">
        <button className="brand" type="button" onClick={onBack}>
          <span className="brand__mark"><SafetyCertificateOutlined /></span>
          <span className="brand__text">
            <strong>优选智购</strong>
            <small>SECURE CHECKOUT</small>
          </span>
        </button>
        <span className="subpage-header__label eyebrow">CHECKOUT</span>
        <div className="subpage-header__actions">
          <span className="user-chip"><UserOutlined />{session.user.display_name || session.user.username}</span>
          <Button type="text" icon={<ArrowLeftOutlined />} onClick={onBack}>返回顾问</Button>
        </div>
      </header>

      <main className="checkout-layout">
        <section className="checkout-main">
          <div className="page-intro">
            <span className="eyebrow">FINAL STEPS</span>
            <h1>确认订单</h1>
            <p>确认商品、收货与开票信息后提交订单。当前支付为演示通道，接入支付网关后可替换。</p>
          </div>

          <Steps
            className="checkout-steps"
            current={paid ? CHECKOUT_STEPS.length : currentStep}
            items={CHECKOUT_STEPS}
          />

          {loadingPlan ? <div className="page-loading"><Spin /></div> : null}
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
            <div className="checkout-success">
              <CheckCircleOutlined />
              <span className="eyebrow">ORDER CONFIRMED</span>
              <h2>支付成功</h2>
              <p>订单号 <strong>{order.order_number}</strong>，实付 ¥{formatMoney(order.total_amount)}。</p>
              <p>可在订单中心查看状态，或在导购中咨询发货、退换货和维修。</p>
              <div>
                <Button type="primary" onClick={() => navigate('/orders')}>查看订单</Button>
                <Button onClick={onBack}>返回顾问</Button>
              </div>
            </div>
          ) : loadingPlan ? null : (
            <div className="checkout-panel">
              {currentStep === 0 ? (
                <CheckoutProduct item={item} plan={plan} totalAmount={totalAmount} />
              ) : null}

              {currentStep === 1 ? (
                <Form
                  form={form}
                  layout="vertical"
                  className="checkout-form"
                  initialValues={{
                    recipient_name: session.user.display_name || session.user.username,
                    phone: '',
                    address: '',
                    note: '',
                  }}
                >
                  <div className="panel-heading">
                    <span className="eyebrow">DELIVERY DETAILS</span>
                    <h2>收货信息</h2>
                  </div>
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
                  <div className="panel-heading">
                    <span className="eyebrow">SHIPPING</span>
                    <h2>配送方式</h2>
                  </div>
                  <Radio.Group
                    className="choice-group"
                    value={deliveryMethod}
                    onChange={(event) => setDeliveryMethod(event.target.value)}
                  >
                    <Radio value="standard" className="choice-card">
                      <strong>标准配送</strong>
                      <span>包邮，预计 3-5 天送达</span>
                    </Radio>
                    <Radio value="express" className="choice-card">
                      <strong>加急配送</strong>
                      <span>包邮，优先发货</span>
                    </Radio>
                  </Radio.Group>
                </div>
              ) : null}

              {currentStep === 3 ? (
                <div>
                  <div className="panel-heading">
                    <span className="eyebrow">INVOICE</span>
                    <h2>发票信息</h2>
                  </div>
                  <Radio.Group
                    className="choice-group"
                    value={invoiceType}
                    onChange={(event) => setInvoiceType(event.target.value)}
                  >
                    <Radio value="none" className="choice-card">
                      <strong>暂不开票</strong>
                      <span>无需发票</span>
                    </Radio>
                    <Radio value="personal" className="choice-card">
                      <strong>个人电子普通发票</strong>
                      <span>订单完成后开具</span>
                    </Radio>
                    <Radio value="company" className="choice-card">
                      <strong>企业电子普通发票</strong>
                      <span>订单完成后开具</span>
                    </Radio>
                  </Radio.Group>
                  <p className="panel-note">发票将在订单完成后按实际支付金额开具。</p>
                </div>
              ) : null}

              {currentStep === 4 ? (
                <div>
                  <div className="panel-heading">
                    <span className="eyebrow">REVIEW</span>
                    <h2>确认支付</h2>
                  </div>
                  <div className="confirm-list">
                    <div><span>商品</span><strong>{item?.product_name ?? '未选择商品'}</strong></div>
                    <div><span>单价</span><strong>¥{formatMoney(itemPrice)}</strong></div>
                    <div><span>收货人</span><strong>{form.getFieldValue('recipient_name')}</strong></div>
                    <div><span>联系电话</span><strong>{form.getFieldValue('phone')}</strong></div>
                    <div><span>收货地址</span><strong>{form.getFieldValue('address')}</strong></div>
                    <div><span>配送方式</span><strong>{deliveryMethod === 'express' ? '加急配送（包邮）' : '标准配送（包邮）'}</strong></div>
                    <div><span>发票</span><strong>{
                      invoiceType === 'none'
                        ? '暂不开票'
                        : invoiceType === 'personal'
                          ? '个人电子普通发票'
                          : '企业电子普通发票'
                    }</strong></div>
                  </div>
                  <p className="panel-note">当前为演示支付通道，点击后将直接创建并支付订单。</p>
                </div>
              ) : null}

              <div className="checkout-actions">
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

        <aside className="checkout-aside">
          <div className="summary-card">
            <span className="eyebrow">ORDER SUMMARY</span>
            <div className="summary-product">
              <ProductVisual
                name={item?.product_name ?? '待选商品'}
                brand={item?.brand}
                category={item?.category}
                imageUrl={item?.image_url}
                size="md"
              />
              <div>
                <strong>{item?.product_name ?? (productId ? `商品 ID：${productId}` : '未选择商品')}</strong>
                <span>{item?.brand ?? '—'} · {item?.category ? formatCategoryLabel(item.category) : '—'}</span>
                <small>{plan?.plan_name ?? '购物方案'}</small>
              </div>
            </div>
            <div className="summary-rows">
              <div><span>商品单价</span><strong>¥{formatMoney(itemPrice)}</strong></div>
              <div><span>数量</span><strong>1</strong></div>
              <div><span>配送</span><strong>包邮</strong></div>
              <div><span>发票</span><strong>{
                invoiceType === 'none' ? '暂不开票' : invoiceType === 'personal' ? '个人发票' : '企业发票'
              }</strong></div>
            </div>
            <div className="summary-total">
              <span>应付金额</span>
              <strong>¥{formatMoney(totalAmount)}</strong>
            </div>
            <p className="summary-note">价格与库存以提交订单时的实际结果为准。</p>
          </div>
        </aside>
      </main>
    </div>
  );
}

function CheckoutProduct({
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
      <div className="panel-heading">
        <span className="eyebrow">SELECTED ITEM</span>
        <h2>价格确认</h2>
      </div>
      <div className="checkout-product">
        <ProductVisual
          name={item.product_name}
          brand={item.brand}
          category={item.category}
          imageUrl={item.image_url}
          size="lg"
        />
        <div className="checkout-product__info">
          <span className="eyebrow">{item.brand ?? '优选商品'} · {formatCategoryLabel(item.category)}</span>
          <h2>{item.product_name}</h2>
          <p>{item.recommendation_reason ?? '来自智能导购的推荐方案。'}</p>
          <div className="checkout-product__facts">
            <div><span>方案</span><strong>{plan?.plan_name ?? '—'}</strong></div>
            <div><span>单价</span><strong>¥{formatMoney(item.unit_price)}</strong></div>
            <div><span>数量</span><strong>1</strong></div>
            <div><span>合计</span><strong>¥{formatMoney(totalAmount)}</strong></div>
          </div>
        </div>
      </div>
    </div>
  );
}
