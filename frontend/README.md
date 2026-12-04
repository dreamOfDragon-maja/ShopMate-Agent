# 优选智购前端

React 18 + TypeScript + Vite 6 + Ant Design 5 的商城与智能导购前端。

界面采用编辑式精品商城设计：暖白纸感、深墨绿强调色、衬线标题、分类专属商品视觉与克制的动效，支持桌面、平板和移动端。

## 页面

| 页面 | 路由 | 说明 |
|---|---|---|
| 商城首页 | `/` | Hero、今日精选、搜索与筛选、商品网格 |
| 智能导购 | `/advisor` | 会话列表、流式对话、工具进度、商品/对比/订单/售后卡片 |
| 订单结算 | `/checkout` | 方案商品确认、收货/配送/发票、订单摘要 |
| 我的订单 | `/orders` | 订单状态、支付、取消、联系售后 |
| 售后服务 | `/after-sales` | 售后工单、处理进度 |
| 登录 | 弹窗 | 品牌视觉 + 账号密码登录 |

## 目录

```text
src/
├── HomePage.tsx         商城首页
├── AdvisorPage.tsx      智能导购
├── CheckoutPage.tsx     订单结算
├── OrdersPage.tsx       订单中心
├── AfterSalesPage.tsx   售后中心
├── ProductVisual.tsx    商品视觉占位组件
├── api.ts               接口封装与 SSE 解析
├── types.ts             领域类型
├── styles.css           设计系统与页面样式
└── main.tsx             Ant Design 主题与入口
```

## 本地运行

```bash
npm install
npm run dev
```

默认访问 `http://localhost:5173`，`/api` 代理到 `http://127.0.0.1:8001`。

如需修改后端地址，复制 `.env.example` 为 `.env.local`，调整 `VITE_BACKEND_HOST` 和 `VITE_BACKEND_PORT`。

## 构建

```bash
npm run build
```

构建产物在 `dist/`，由 Nginx 托管并反向代理 `/api/` 到后端。

## 演示账号

```text
demo / ShopMate@2026
```
