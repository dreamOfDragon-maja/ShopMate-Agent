import React from 'react';
import ReactDOM from 'react-dom/client';
import { ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import 'antd/dist/reset.css';
import App from './App';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ConfigProvider
      locale={zhCN}
      theme={{
        token: {
          colorPrimary: '#1f4d3a',
          colorInfo: '#1f4d3a',
          colorSuccess: '#2f6b52',
          colorWarning: '#a8844b',
          colorError: '#9b3d36',
          colorText: '#161a17',
          colorTextSecondary: '#717a73',
          colorBorder: '#ded8cc',
          colorBgBase: '#f4f1ea',
          colorBgContainer: '#fffdf9',
          borderRadius: 4,
          borderRadiusLG: 8,
          controlHeight: 42,
          fontFamily: '"Inter", "PingFang SC", "Microsoft YaHei", sans-serif',
        },
        components: {
          Button: { borderRadius: 999, fontWeight: 600 },
          Input: { borderRadius: 6 },
          Select: { borderRadius: 6 },
          Modal: { borderRadiusLG: 10 },
          Drawer: { borderRadiusLG: 0 },
          Steps: { colorPrimary: '#1f4d3a' },
          Pagination: { itemActiveBg: '#1f4d3a' },
        },
      }}
    >
      <App />
    </ConfigProvider>
  </React.StrictMode>,
);
