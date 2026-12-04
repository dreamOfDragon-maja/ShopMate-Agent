import { LockOutlined, UserOutlined } from '@ant-design/icons';
import { Alert, Form, Input, Modal } from 'antd';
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
      width={420}
      onCancel={onCancel}
      destroyOnHidden
      centered
    >
      <div className="auth-modal__header">
        <h2>欢迎来到优选智购</h2>
        <p>登录后可使用智能导购、订单与售后服务</p>
      </div>
      {error ? <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} /> : null}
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
          <Input prefix={<UserOutlined />} size="large" autoComplete="username" />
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
          />
        </Form.Item>
        <button className="auth-submit" type="submit" disabled={loading}>
          {loading ? '登录中...' : '登录'}
        </button>
        <p className="auth-hint">演示环境账号：demo（密码见 README）</p>
      </Form>
    </Modal>
  );
}
