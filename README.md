# 优选智购 / ShopMate AI

面向品牌商城与垂类电商的 **AI 导购 + 售后顾问** 示例项目：商品目录、智能选购、购物方案、订单结算、售后工单与商品知识库问答。

## 功能

- 商品首页：关键词搜索、品牌/价格/分类筛选、排序、分页、商品详情
- 智能导购：SSE 流式对话、工具执行进度、停止生成、重试、点赞点踩
- 商品推荐：候选商品卡、购物方案确认卡
- 商品对比：结构化对比表（价格/人群/亮点/保修/退换货）
- 商品知识库：说明书/保修/退换货政策 RAG，回答带 `[ref-001]` 引用与原文抽屉
- 购物方案：推荐组合保存、方案详情、方案项状态
- 订单：从方案项创建订单、支付、取消待支付订单、订单中心
- 售后：订单查询、售后政策判断、售后工单提交、售后中心与进度查询
- 登录：JWT + Argon2 密码哈希
- 反馈：回答点赞/点踩，落 `chat_feedback` 表

## 架构

```text
React + Ant Design + Vite
        │  /api/v1  (JWT Bearer)
        ▼
FastAPI + LangGraph
  ├─ auth / products / shopping-plans / orders
  ├─ chat / chat-threads (SSE + checkpoint)
  └─ agents: route → shopping_advisor / after_sales / chitchat
        │
        ├─ PostgreSQL：业务表 + LangGraph checkpoint + RAG 父块
        ├─ Milvus：商品知识子块（Dense + BM25 + rerank）
        ├─ Ollama：qwen3-embedding:0.6b
        ├─ DeepSeek：对话与意图识别
        └─ MinerU：可选，仅导入 PDF 资料时使用
```

## 目录

```text
agent-service/     FastAPI + LangGraph 后端
frontend/          React + Ant Design 前端
deploy/            PostgreSQL / Milvus / MinIO / etcd 基础设施
```

## 前置依赖

- Docker（PostgreSQL / Milvus / MinIO / etcd）
- Python 3.14 + uv
- Node.js 20+
- Ollama，并已拉取 `qwen3-embedding:0.6b`
- DeepSeek API Key
- 可选：MinerU Token（仅导入 PDF 知识文档时需要）
- 可选：DashScope API Key（Milvus `gte-rerank-v2` 重排）。填入 `deploy/milvus/user.yaml`；如无凭据，可设置 `RAG_RERANK_ENABLED=false` 跳过重排（检索质量会下降）。

> `deploy/milvus/user.yaml` 当前使用占位符，请勿把真实密钥提交到仓库。

## 快速启动

### 1. 基础设施

```bash
cd deploy
docker compose up -d
```

默认创建 `shopmate` 数据库。若本机已有旧的 `postgres_data` 卷，需要重建卷或手动创建新库：

```bash
docker compose down -v
docker compose up -d
```

### 2. 后端

```bash
cd agent-service
cp .env.example .env
# 编辑 .env：填入 DEEPSEEK_API_KEY，并设置一个随机的 JWT_SECRET
uv sync
uv run python scripts/init_db.py       # 已有 SQL 初始化时可跳过
uv run python scripts/ingest_rag.py    # 构建商品知识库（需要 Milvus + Ollama）
uv run python app/main.py
```

后端默认 `http://127.0.0.1:8001`，OpenAPI 文档在 `/docs`。

> 商品知识文档是 Markdown，默认不依赖 MinerU；只有导入 PDF 时才需要 `MINERU_TOKEN`。

### 3. 前端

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
| POST | `/api/v1/orders/{order_id}/pay` | 支付（支付网关接入点） |
| POST | `/api/v1/orders/{order_id}/cancel` | 取消待支付订单 |
| GET | `/api/v1/after-sales` | 我的售后工单 |
| GET | `/api/v1/after-sales/{ticket_id}` | 售后工单详情 |
| POST | `/api/v1/chat` | 对话 SSE |
| POST | `/api/v1/chat/feedback` | 回答点赞/点踩 |
| GET/POST | `/api/v1/chat-threads` | 会话列表/创建 |
| GET | `/api/v1/chat-threads/{thread_id}/messages` | 历史消息 + 待确认操作 |
| PATCH/DELETE | `/api/v1/chat-threads/{thread_id}` | 重命名/删除 |
| GET | `/healthy` | 健康检查 |

除登录、商品列表和健康检查外，其余接口均需要 `Authorization: Bearer <token>`。

## 关键数据表

- `users`：用户与密码哈希
- `products`：商品（`brand`、`document_name`、`min_price`、`max_price`）
- `shopping_plans` / `shopping_plan_items`：购物方案与方案项
- `shop_orders`：订单
- `after_sales_tickets` / `after_sales_progress`：售后工单与进度
- `chat_threads`：会话元数据
- `chat_feedback`：回答点赞/点踩
- `parent_chunks`：RAG 父块
- LangGraph checkpoint 表：由启动时自动创建

## 自测与回归

```bash
# 后端
cd agent-service
.venv/Scripts/python.exe -m compileall -q app scripts
.venv/Scripts/python.exe scripts/smoke_checks.py

# 前端
cd ../frontend
npm run build
```

手工回归主流程：

1. 登录 `demo / ShopMate@2026`
2. 首页分类筛选，打开商品详情
3. 进入智能导购，询问预算/场景，获得候选商品
4. 让导购生成购物方案，确认保存
5. 在方案商品卡点击“去下单”，填写收货信息，确认支付
6. 返回导购，询问“查一下我的订单”或“耳机断连想换货”
7. 售后 Agent 查询订单 → 引用保修/退换货政策 → 提交售后申请
8. 询问“我的售后进度”，确认工单进度

## 可上线前检查清单

- [ ] 接入真实支付网关，用支付回调替代 `POST /orders/{id}/pay` 的直接置为已支付
- [ ] 接入短信/物流/发票服务商
- [ ] 替换演示商品、价格、图片与知识文档为真实数据
- [ ] 配置 HTTPS、CORS 白名单、反向代理与限流
- [ ] 将 JWT 从 localStorage 迁移到 HttpOnly Cookie，并为登录接口增加限流/验证码
- [ ] 将 `JWT_SECRET`、数据库密码、模型密钥放入密钥管理服务
- [ ] 增加订单/售后操作审计、监控与告警
- [ ] 增加数据库备份与恢复演练
- [ ] 按业务要求补充隐私政策、用户协议与售后免责声明
- [ ] 对上传/导入的商品资料做内容审核与版本管理

## 已知边界

- 支付为演示通道：`/orders/{id}/pay` 直接把订单置为已支付；生产环境应由支付网关回调驱动。
- 订单按“单个方案项”下单；多商品合并结算、库存、优惠券、物流轨迹、发票开具、退款原路退回未实现。
- 售后工单的人工审核/处理后台未实现；当前工单状态与进度为演示流转。
- 商品图片当前留空，前端使用分类占位；上线前替换为真实图片/CDN。
- 演示商品与知识文档为虚构数据，仅用于功能展示。
- 未包含自动化集成测试；当前提供编译、构建与冒烟脚本。
