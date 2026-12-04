# 优选智购 / ShopMate AI

面向品牌商城与垂类电商的 **AI 导购 + 售后顾问**。项目将商品浏览、智能选品、商品对比、商品知识库问答、购物方案、订单结算与售后工单整合为一条完整的购物旅程。

前端采用编辑式精品商城视觉，后端基于 FastAPI + LangGraph，支持多轮对话、工具调用、人工确认与可追溯的商品知识引用。

## 项目特性

- **商品发现**：关键词搜索、品牌/价格/分类筛选、排序、分页与商品详情
- **智能导购**：SSE 流式对话、工具执行进度、停止生成、重试、回答反馈
- **商品推荐**：候选商品卡、购物方案组合、方案确认与保存
- **商品对比**：结构化对比价格、适用人群、亮点、保修与退换货政策
- **知识问答**：商品说明书/保修/售后政策 RAG，回答带 `[ref-001]` 引用与原文抽屉
- **订单中心**：从购物方案创建订单、支付、取消待支付订单、订单查询
- **售后中心**：订单查询、售后政策判断、工单提交、处理进度
- **账号体系**：JWT 登录、Argon2 密码哈希

## 页面

| 页面 | 路由 | 说明 |
|---|---|---|
| 商城首页 | `/` | Hero、精选商品、搜索与筛选、商品网格 |
| 智能导购 | `/advisor` | 会话列表、多轮对话、商品/对比/订单/方案卡片、售后确认 |
| 订单结算 | `/checkout` | 方案商品确认、收货/配送/发票信息、订单摘要 |
| 我的订单 | `/orders` | 订单状态、支付、取消、联系售后 |
| 售后服务 | `/after-sales` | 售后工单、处理进度、服务入口 |
| 登录 | 弹窗 | 品牌视觉 + 账号密码登录 |

## 技术栈

| 层 | 技术 |
|---|---|
| 前端 | React 18、TypeScript、Vite 6、Ant Design 5、自定义 CSS 设计系统 |
| 后端 | FastAPI、LangGraph、LangChain、SQLAlchemy Async、Pydantic |
| 数据库 | PostgreSQL、LangGraph Postgres Checkpoint、pgvector/Milvus |
| RAG | Milvus 混合检索（Dense + BM25）、DashScope Rerank、Ollama Embedding |
| 模型 | DeepSeek（对话与意图识别） |
| 文档解析 | MinerU（可选，仅导入 PDF 时使用） |
| 部署 | Docker Compose（PostgreSQL / Milvus / MinIO / etcd / Attu） |

## 架构

```text
React + Ant Design + Vite
        │  /api/v1  (JWT Bearer)
        ▼
FastAPI + LangGraph
  ├─ auth / products / shopping-plans / orders / after-sales
  ├─ chat / chat-threads (SSE + checkpoint)
  └─ agents: route → shopping_advisor / after_sales / chitchat
        │
        ├─ PostgreSQL：业务表 + LangGraph checkpoint + RAG 父块
        ├─ Milvus：商品知识子块（Dense + BM25 + rerank）
        ├─ Ollama：qwen3-embedding:0.6b
        ├─ DeepSeek：对话与意图识别
        └─ MinerU：可选，仅导入 PDF 资料时使用
```

## 项目结构

```text
.
├── agent-service/              FastAPI + LangGraph 后端
│   ├── app/
│   │   ├── agents/             意图路由、购物顾问、售后顾问与工具
│   │   ├── modules/            商品、购物方案、订单、售后、会话、鉴权
│   │   ├── rag/                RAG 解析、切分、检索
│   │   └── main.py             应用入口
│   ├── data/raw/kb/            商品说明书知识库
│   └── scripts/                初始化、知识库入库、工具脚本
├── frontend/                   React + Ant Design 前端
│   └── src/
│       ├── HomePage.tsx        商城首页
│       ├── AdvisorPage.tsx     智能导购
│       ├── CheckoutPage.tsx    订单结算
│       ├── OrdersPage.tsx      订单中心
│       ├── AfterSalesPage.tsx  售后中心
│       ├── ProductVisual.tsx   商品视觉占位组件
│       └── styles.css          设计系统与页面样式
└── deploy/                     Docker Compose 与数据库初始化
```

## 快速开始

### 前置依赖

- Docker（PostgreSQL / Milvus / MinIO / etcd）
- Python 3.14 + uv
- Node.js 20+
- Ollama，并已拉取 `qwen3-embedding:0.6b`
- DeepSeek API Key
- 可选：MinerU Token（仅导入 PDF 知识文档时需要）
- 可选：DashScope API Key（Milvus `gte-rerank-v2` 重排）。填入 `deploy/milvus/user.yaml`；如无凭据，可在 `.env` 设置 `RAG_RERANK_ENABLED=false` 跳过重排。

> `deploy/milvus/user.yaml` 使用占位符，请勿提交真实密钥。

### 1. 启动基础设施

```bash
cd deploy
docker compose up -d
```

默认创建 `shopmate` 数据库。若本机已有旧的 `postgres_data` 卷，需要重建卷或手动创建新库。

### 2. 启动后端

```bash
cd agent-service
cp .env.example .env
# 编辑 .env：填入 DEEPSEEK_API_KEY，并设置随机 JWT_SECRET
uv sync
uv run python scripts/init_db.py
uv run python scripts/ingest_rag.py
uv run python app/main.py
```

后端默认 `http://127.0.0.1:8001`，OpenAPI 文档在 `/docs`。

### 3. 启动前端

```bash
cd frontend
npm install
npm run dev
```

访问 `http://localhost:5173`。

### 演示账号

```text
用户名：demo
密码：ShopMate@2026
```

## API 摘要

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/v1/auth/login` | 登录，返回 JWT |
| GET | `/api/v1/auth/me` | 当前用户 |
| GET | `/api/v1/products` | 商品列表/分类筛选 |
| GET | `/api/v1/products/search` | 关键词/品牌/价格/排序/分页搜索 |
| GET | `/api/v1/products/brands` | 品牌列表 |
| GET | `/api/v1/products/candidates` | 候选商品 |
| GET | `/api/v1/shopping-plans/{plan_id}` | 购物方案详情 |
| POST | `/api/v1/orders` | 从方案项创建订单（支持幂等键） |
| GET | `/api/v1/orders` | 我的订单 |
| GET | `/api/v1/orders/{order_id}` | 订单详情 |
| POST | `/api/v1/orders/{order_id}/pay` | 支付 |
| POST | `/api/v1/orders/{order_id}/cancel` | 取消待支付订单 |
| GET | `/api/v1/after-sales` | 我的售后工单 |
| GET | `/api/v1/after-sales/{ticket_id}` | 售后工单详情 |
| POST | `/api/v1/chat` | 对话 SSE |
| POST | `/api/v1/chat/feedback` | 回答点赞/点踩 |
| GET/POST | `/api/v1/chat-threads` | 会话列表/创建 |
| GET | `/api/v1/chat-threads/{thread_id}/messages` | 历史消息与待确认操作 |
| PATCH/DELETE | `/api/v1/chat-threads/{thread_id}` | 重命名/删除 |
| GET | `/healthy` | 健康检查 |

除登录、商品列表和健康检查外，其余接口均需要 `Authorization: Bearer <token>`。

## 数据表

- `users`：用户与密码哈希
- `products`：商品（品牌、说明书、价格区间）
- `shopping_plans` / `shopping_plan_items`：购物方案与方案项
- `shop_orders`：订单
- `after_sales_tickets` / `after_sales_progress`：售后工单与进度
- `chat_threads`：会话元数据
- `chat_feedback`：回答反馈
- `parent_chunks`：RAG 父块

## 界面设计

- 暖白纸感背景、深墨绿强调色、衬线标题与克制留白
- 无商品图时使用品类专属渐变、图标与编号，保证视觉完整性
- 商品卡、对比表、订单卡、售后进度均采用统一的信息层级
- 桌面/平板/移动端响应式布局，支持减少动效偏好
- 对话页包含工具进度、推荐问题、引用抽屉、方案/售后确认与反馈操作

## 文档

- [后端服务说明](agent-service/README.md)
- [前端应用说明](frontend/README.md)
