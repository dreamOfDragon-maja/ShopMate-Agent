import { useEffect, useState } from 'react';

import { AdvisorPage } from './AdvisorPage';
import { AfterSalesPage } from './AfterSalesPage';
import { CheckoutPage } from './CheckoutPage';
import { OrdersPage } from './OrdersPage';
import { setAuthToken } from './api';
import { clearSession, readSession, saveSession } from './auth';
import { HomePage } from './HomePage';
import { navigate } from './navigation';
import type { AuthSession } from './types';

function checkoutPath(target: { productId: string; planId: string; itemId: string }) {
  const params = new URLSearchParams({
    product_id: target.productId,
    plan_id: target.planId,
    item_id: target.itemId,
  });
  return `/checkout?${params.toString()}`;
}

export default function App() {
  const [path, setPath] = useState(window.location.pathname);
  const [session, setSession] = useState<AuthSession | null>(() => {
    const stored = readSession();
    // 在首次渲染前同步设置令牌，避免子组件 effect 先发请求导致 401
    setAuthToken(stored?.token ?? null);
    return stored;
  });

  useEffect(() => {
    const updatePath = () => setPath(window.location.pathname);
    window.addEventListener('popstate', updatePath);
    return () => window.removeEventListener('popstate', updatePath);
  }, []);

  function authenticated(nextSession: AuthSession) {
    saveSession(nextSession);
    setAuthToken(nextSession.token);
    setSession(nextSession);
  }

  function logout() {
    clearSession();
    setAuthToken(null);
    setSession(null);
    if (['/advisor', '/checkout', '/orders', '/after-sales'].includes(path)) navigate('/');
  }

  function sessionExpired() {
    clearSession();
    setAuthToken(null);
    setSession(null);
    navigate('/');
  }

  if (path === '/advisor' && session) {
    return (
      <AdvisorPage
        session={session}
        onBack={() => navigate('/')}
        onSessionExpired={sessionExpired}
        onCheckout={(target) => navigate(checkoutPath(target))}
      />
    );
  }

  if (path === '/checkout' && session) {
    return (
      <CheckoutPage
        session={session}
        onBack={() => navigate('/advisor')}
        onSessionExpired={sessionExpired}
      />
    );
  }

  if (path === '/orders' && session) {
    return (
      <OrdersPage
        session={session}
        onBack={() => navigate('/')}
        onAdvisor={() => navigate('/advisor')}
        onSessionExpired={sessionExpired}
      />
    );
  }

  if (path === '/after-sales' && session) {
    return (
      <AfterSalesPage
        session={session}
        onBack={() => navigate('/')}
        onAdvisor={() => navigate('/advisor')}
        onSessionExpired={sessionExpired}
      />
    );
  }

  return (
    <HomePage
      session={session}
      initialAuthOpen={
        path === '/advisor' ||
        path === '/checkout' ||
        path === '/orders' ||
        path === '/after-sales'
      }
      onAuthenticated={authenticated}
      onLogout={logout}
      onConsult={() => navigate('/advisor')}
    />
  );
}
