# 优选智购前端

React 18 + Ant Design 5 + Vite 6 的商城与智能导购前端，包含：

- 商品首页：搜索、品牌/价格/分类筛选、排序、分页
- 智能导购对话、商品卡、对比表、订单卡、售后确认卡
- 商品说明书/保修条款引用抽屉
- 购物方案结算与订单支付
- 订单中心、售后中心
- 工具执行进度、停止生成、重试、点赞点踩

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

`demo / ShopMate@2026`（由后端数据库初始化脚本创建）。
