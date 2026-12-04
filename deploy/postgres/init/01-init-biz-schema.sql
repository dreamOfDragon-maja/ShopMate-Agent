-- ShopMate AI（优选智购）业务库初始化：表结构 + 演示数据。
-- 适用于全新数据库；旧业务库不做破坏性迁移。

CREATE TABLE IF NOT EXISTS app_metadata (
    key VARCHAR(100) PRIMARY KEY,
    value TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO app_metadata(key, value)
VALUES ('schema', 'shopmate-baseline-v1')
ON CONFLICT (key) DO NOTHING;

-- ==== 用户 ====
CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,
    username VARCHAR(80) NOT NULL UNIQUE,
    email VARCHAR(160) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    display_name VARCHAR(100),
    status VARCHAR(30) NOT NULL DEFAULT 'active',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ==== 商品 ====
CREATE TABLE IF NOT EXISTS products (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    document_name VARCHAR(300) NOT NULL,
    category VARCHAR(50) NOT NULL,
    brand VARCHAR(120) NOT NULL,
    image_url TEXT,
    description TEXT,
    min_price DECIMAL(14,2),
    max_price DECIMAL(14,2),
    target_group VARCHAR(300),
    highlights TEXT[],
    status VARCHAR(30) NOT NULL DEFAULT 'active',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_products_category CHECK (category IN ('digital', 'appliance', 'beauty', 'maternal'))
);

-- ==== 购物方案 ====
CREATE TABLE IF NOT EXISTS shopping_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id BIGINT NOT NULL REFERENCES users(id),
    plan_name VARCHAR(120) NOT NULL,
    summary TEXT,
    customer_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
    total_budget DECIMAL(14,2),
    status VARCHAR(30) NOT NULL DEFAULT 'active',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_shopping_plans_budget
        CHECK (total_budget IS NULL OR total_budget >= 0),
    CONSTRAINT chk_shopping_plans_status
        CHECK (status IN ('active', 'ordered', 'completed'))
);

CREATE TABLE IF NOT EXISTS shopping_plan_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id UUID NOT NULL REFERENCES shopping_plans(id) ON DELETE CASCADE,
    product_id BIGINT NOT NULL REFERENCES products(id),
    priority INT NOT NULL DEFAULT 1 CHECK (priority >= 1),
    recommendation_reason TEXT,
    unit_price DECIMAL(14,2),
    status VARCHAR(30) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_shopping_plan_items_price
        CHECK (unit_price IS NULL OR unit_price >= 0),
    CONSTRAINT chk_shopping_plan_items_status
        CHECK (status IN ('pending', 'ordered', 'fulfilled')),
    CONSTRAINT uk_shopping_plan_items_plan_product
        UNIQUE (plan_id, product_id)
);

-- ==== 订单 ====
CREATE TABLE IF NOT EXISTS shop_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id BIGINT NOT NULL REFERENCES users(id),
    order_number VARCHAR(40) NOT NULL UNIQUE,
    plan_id UUID REFERENCES shopping_plans(id) ON DELETE SET NULL,
    plan_item_id UUID REFERENCES shopping_plan_items(id) ON DELETE SET NULL,
    product_id BIGINT NOT NULL REFERENCES products(id),
    quantity INT NOT NULL DEFAULT 1 CHECK (quantity > 0),
    unit_price DECIMAL(14,2) NOT NULL CHECK (unit_price >= 0),
    total_amount DECIMAL(14,2) NOT NULL CHECK (total_amount >= 0),
    status VARCHAR(30) NOT NULL DEFAULT 'pending_payment',
    shipping_info JSONB NOT NULL DEFAULT '{}'::jsonb,
    payment_method VARCHAR(30) NOT NULL DEFAULT 'online',
    delivery_method VARCHAR(30) NOT NULL DEFAULT 'standard',
    invoice_type VARCHAR(30) NOT NULL DEFAULT 'none',
    idempotency_key VARCHAR(80) UNIQUE,
    paid_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_shop_orders_status
        CHECK (status IN ('pending_payment', 'paid', 'shipped', 'completed', 'cancelled')),
    CONSTRAINT chk_shop_orders_delivery
        CHECK (delivery_method IN ('standard', 'express')),
    CONSTRAINT chk_shop_orders_invoice
        CHECK (invoice_type IN ('none', 'personal', 'company'))
);

-- ==== 售后 ====
CREATE TABLE IF NOT EXISTS after_sales_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id BIGINT NOT NULL REFERENCES users(id),
    order_id UUID NOT NULL REFERENCES shop_orders(id),
    product_id BIGINT NOT NULL REFERENCES products(id),
    ticket_number VARCHAR(40) NOT NULL UNIQUE,
    issue_type VARCHAR(30) NOT NULL,
    issue_description TEXT NOT NULL,
    desired_resolution TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'submitted',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_after_sales_issue_type
        CHECK (issue_type IN ('return', 'exchange', 'repair', 'refund', 'other')),
    CONSTRAINT chk_after_sales_status
        CHECK (status IN ('submitted', 'reviewing', 'approved', 'rejected', 'completed'))
);

CREATE TABLE IF NOT EXISTS after_sales_progress (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES after_sales_tickets(id) ON DELETE CASCADE,
    node VARCHAR(50) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'processing',
    remark TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_products_status ON products(status);
CREATE INDEX IF NOT EXISTS idx_shopping_plans_user ON shopping_plans(user_id, status);
CREATE INDEX IF NOT EXISTS idx_shopping_plan_items_plan ON shopping_plan_items(plan_id, status);
CREATE INDEX IF NOT EXISTS idx_shop_orders_user ON shop_orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shop_orders_idempotency ON shop_orders(idempotency_key);
-- 同一方案项只允许存在一笔未取消订单，防止并发重复下单
CREATE UNIQUE INDEX IF NOT EXISTS uk_shop_orders_active_plan_item
    ON shop_orders(plan_item_id)
    WHERE plan_item_id IS NOT NULL AND status <> 'cancelled';
CREATE INDEX IF NOT EXISTS idx_after_sales_user ON after_sales_tickets(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_after_sales_order ON after_sales_tickets(order_id);

-- ==== 演示账号：demo / ShopMate@2026 ====
INSERT INTO users (id, username, email, password_hash, display_name, status)
VALUES (
    1,
    'demo',
    'demo@shopmate.example',
    '$argon2id$v=19$m=65536,t=3,p=4$m+El37kDwbt9PPb5kiMr7g$v33ErFPCccmZqFesNi+CpJlWvbs4E/VZFEDygt/sVbQ',
    '演示用户',
    'active'
)
ON CONFLICT (id) DO UPDATE SET
    username = EXCLUDED.username,
    email = EXCLUDED.email,
    password_hash = EXCLUDED.password_hash,
    display_name = EXCLUDED.display_name,
    status = EXCLUDED.status;

SELECT setval(pg_get_serial_sequence('users', 'id'), 1, true);

-- ==== 演示商品 ====
INSERT INTO products (
    id, name, document_name, category, brand, image_url, description,
    min_price, max_price, target_group, highlights
)
VALUES
(1, '星驰 X1 无线降噪耳机', '星驰X1无线降噪耳机使用说明书.md', 'digital', '星驰', NULL,
 '40mm 动圈单元与自适应降噪，适合通勤、办公和长时间佩戴。', 699.00, 899.00,
 '通勤/办公/学生', ARRAY['主动降噪', '40小时续航', '双设备连接']),
(2, '锐影 4K 运动相机', '锐影4K运动相机使用说明书.md', 'digital', '锐影', NULL,
 '轻量机身与电子防抖，记录旅行、运动和日常 Vlog。', 1299.00, 1599.00,
 '旅行/运动/Vlog', ARRAY['4K/60fps', '六轴防抖', '30米防水']),
(3, '声阔 Mini 蓝牙音箱', '声阔Mini蓝牙音箱使用说明书.md', 'digital', '声阔', NULL,
 '小巧便携的户外音箱，支持双机串联和防水。', 249.00, 299.00,
 '居家/露营/学生', ARRAY['IPX7防水', '12小时续航', '双机互联']),
(4, '净界 A3 空气净化器', '净界A3空气净化器使用说明书.md', 'appliance', '净界', NULL,
 '高效过滤颗粒物与甲醛，适合新居和母婴家庭。', 1299.00, 1699.00,
 '新居/母婴/过敏人群', ARRAY['除甲醛', '静音睡眠模式', '滤芯提醒']),
(5, '悦光 S2 智能护眼台灯', '悦光S2智能护眼台灯使用说明书.md', 'appliance', '悦光', NULL,
 '全光谱灯珠与自动调光，减少长时间阅读的视觉疲劳。', 299.00, 399.00,
 '学生/办公/阅读', ARRAY['无频闪', '自动调光', '定时休息']),
(6, '静风 变频落地扇', '静风变频落地扇使用说明书.md', 'appliance', '静风', NULL,
 '直流变频电机，风感柔和，夜间运行更安静。', 399.00, 499.00,
 '卧室/客厅/办公', ARRAY['直流变频', '12档风速', '遥控定时']),
(7, '沁润 玻尿酸保湿精华', '沁润玻尿酸保湿精华使用说明书.md', 'beauty', '沁润', NULL,
 '多重保湿成分，改善干燥紧绷，敏感肌可用。', 199.00, 259.00,
 '干性/敏感肌', ARRAY['5重玻尿酸', '敏感肌适用', '清爽不黏腻']),
(8, '轻岚 氨基酸洁面乳', '轻岚氨基酸洁面乳使用说明书.md', 'beauty', '轻岚', NULL,
 '氨基酸表活温和清洁，洗后不紧绷。', 89.00, 119.00,
 '所有肤质/学生', ARRAY['温和清洁', '不紧绷', '泡沫细腻']),
(9, '净享 便携冲牙器', '净享便携冲牙器使用说明书.md', 'beauty', '净享', NULL,
 '高频脉冲水流清洁牙缝，适合正畸和日常口腔护理。', 199.00, 249.00,
 '正畸/口腔护理', ARRAY['3档模式', 'IPX7防水', '长续航']),
(10, '柔护 婴儿纸尿裤 L码', '柔护婴儿纸尿裤使用说明书.md', 'maternal', '柔护', NULL,
 '轻薄透气芯体，弱酸性表层，适合宝宝日常使用。', 129.00, 159.00,
 '6-11kg 宝宝', ARRAY['轻薄透气', '弱酸性', '尿显设计']),
(11, '童趣 儿童安全座椅', '童趣儿童安全座椅使用说明书.md', 'maternal', '童趣', NULL,
 'ISOFIX 硬接口与侧面防护，覆盖 0-7 岁。', 1599.00, 1999.00,
 '0-7岁儿童', ARRAY['ISOFIX', '侧面防护', '可调节头枕']),
(12, '暖绒 婴儿连体衣', '暖绒婴儿连体衣使用说明书.md', 'maternal', '暖绒', NULL,
 'A 类纯棉面料，无骨缝制，贴身穿着更舒适。', 99.00, 129.00,
 '0-2岁宝宝', ARRAY['A类纯棉', '无骨缝制', '四季款'])
ON CONFLICT (id) DO NOTHING;

SELECT setval(pg_get_serial_sequence('products', 'id'), 12, true);

-- ==== 演示订单：让售后流程可以直接体验 ====
INSERT INTO shop_orders (
    id, user_id, order_number, plan_id, plan_item_id, product_id,
    quantity, unit_price, total_amount, status, shipping_info,
    payment_method, paid_at, created_at, updated_at
)
VALUES
(
    '30000000-0000-0000-0000-000000000001',
    1,
    'SM-DEMO-2026-0001',
    NULL,
    NULL,
    1,
    1,
    699.00,
    699.00,
    'paid',
    '{"recipient_name": "演示用户", "phone": "13800000000", "address": "上海市浦东新区示例路 88 号", "note": "工作日送达"}',
    'online',
    CURRENT_TIMESTAMP - INTERVAL '5 days',
    CURRENT_TIMESTAMP - INTERVAL '5 days',
    CURRENT_TIMESTAMP - INTERVAL '5 days'
),
(
    '30000000-0000-0000-0000-000000000002',
    1,
    'SM-DEMO-2026-0002',
    NULL,
    NULL,
    10,
    1,
    129.00,
    129.00,
    'completed',
    '{"recipient_name": "演示用户", "phone": "13800000000", "address": "上海市浦东新区示例路 88 号", "note": null}',
    'online',
    CURRENT_TIMESTAMP - INTERVAL '60 days',
    CURRENT_TIMESTAMP - INTERVAL '60 days',
    CURRENT_TIMESTAMP - INTERVAL '60 days'
)
ON CONFLICT (id) DO NOTHING;

-- ==== 演示售后工单 ====
INSERT INTO after_sales_tickets (
    id, user_id, order_id, product_id, ticket_number, issue_type,
    issue_description, desired_resolution, status, created_at, updated_at
)
VALUES (
    '40000000-0000-0000-0000-000000000001',
    1,
    '30000000-0000-0000-0000-000000000001',
    1,
    'AS-DEMO-2026-0001',
    'exchange',
    '耳机右耳在连接后偶发断连，已尝试重置仍无法解决。',
    '希望更换同型号新品',
    'reviewing',
    CURRENT_TIMESTAMP - INTERVAL '2 days',
    CURRENT_TIMESTAMP - INTERVAL '1 day'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO after_sales_progress (id, ticket_id, node, status, remark, created_at)
VALUES
(
    '50000000-0000-0000-0000-000000000001',
    '40000000-0000-0000-0000-000000000001',
    '提交申请',
    'done',
    '售后申请提交成功',
    CURRENT_TIMESTAMP - INTERVAL '2 days'
),
(
    '50000000-0000-0000-0000-000000000002',
    '40000000-0000-0000-0000-000000000001',
    '审核处理',
    'processing',
    NULL,
    CURRENT_TIMESTAMP - INTERVAL '1 day'
)
ON CONFLICT (id) DO NOTHING;

COMMENT ON TABLE users IS '商城用户账户';
COMMENT ON TABLE products IS '商城在售商品';
COMMENT ON COLUMN products.brand IS '商品品牌';
COMMENT ON COLUMN products.document_name IS '商品说明书/保修资料文件名';
COMMENT ON TABLE shopping_plans IS '用户保存的商品搭配方案';
COMMENT ON TABLE shopping_plan_items IS '购物方案中的商品项';
COMMENT ON TABLE shop_orders IS '商城订单';
COMMENT ON TABLE after_sales_tickets IS '售后工单';
COMMENT ON TABLE after_sales_progress IS '售后工单处理进度';
