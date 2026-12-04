import {
  ArrowRightOutlined,
  LockOutlined,
  SafetyCertificateOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Alert, Button, Form, Input, Modal } from 'antd';
import { useState } from 'react';

import { ApiError, login } from './api';
import type { AuthSession } from './types';

interface AuthModalProps {
  open: boolean;
  onCancel: () => void;
  onSuccess: (session: AuthSession) => void;
}

interface AuthFormValues {
  username: string;
  password: string;
}

export function AuthModal({
  open,
  onCancel,
  onSuccess,
}: AuthModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(values: AuthFormValues) {
    setLoading(true);
    setError(null);
    try {
      onSuccess(await login(values.username, values.password));
    } catch (reason) {
      setError(
        reason instanceof ApiError
          ? reason.message
          : '登录失败，请检查网络后重试',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal
      open={open}
      title={null}
      footer={null}
      width={920}
      onCancel={onCancel}
      destroyOnHidden
      centered
      className="auth-modal"
    >
      <div className="auth-layout">
        <aside className="auth-brand-panel">
          <div className="auth-brand">
            <span className="brand__mark"><SafetyCertificateOutlined /></span>
            <span>
              <strong>优选智购</strong>
              <small>CURATED GOODS</small>
            </span>
          </div>
          <div className="auth-quote">
            <span className="eyebrow">A BETTER WAY TO CHOOSE</span>
            <h2>把选择，<br />交给更懂的人。</h2>
            <p>登录后即可获得 1:1 导购建议、商品对比、订单与售后服务。</p>
          </div>
          <span className="auth-panel-note">EST. 2026 · SHOPMATE</span>
        </aside>

        <section className="auth-form-panel">
          <span className="eyebrow">WELCOME BACK</span>
          <h3>登录优选智购</h3>
          <p className="auth-subtitle">继续你的选购与售后旅程。</p>
          {error ? <Alert className="auth-error" type="error" showIcon message={error} /> : null}
          <Form<AuthFormValues>
            layout="vertical"
            initialValues={{ username: 'demo' }}
            onFinish={(values) => void submit(values)}
            requiredMark={false}
          >
            <Form.Item
              label="用户名"
              name="username"
              rules={[{ required: true, message: '请输入用户名' }]}
            >
              <Input prefix={<UserOutlined />} size="large" autoComplete="username" placeholder="请输入用户名" />
            </Form.Item>
            <Form.Item
              label="密码"
              name="password"
              rules={[{ required: true, min: 6, message: '密码至少需要 6 位' }]}
            >
              <Input.Password
                prefix={<LockOutlined />}
                size="large"
                autoComplete="current-password"
                placeholder="请输入密码"
              />
            </Form.Item>
            <Button
              className="auth-submit"
              type="primary"
              htmlType="submit"
              size="large"
              block
              loading={loading}
            >
              登录 <ArrowRightOutlined />
            </Button>
            <p className="auth-hint">演示环境账号：demo（密码见 README）</p>
          </Form>
        </section>
      </div>
    </Modal>
  );
}
