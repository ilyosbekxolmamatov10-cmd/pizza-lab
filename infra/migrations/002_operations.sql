-- Ishlaydigan tizim uchun zarur qo'shimchalar: cheklovlar, retseptlar, to'lov, xabarnoma navbati

ALTER TABLE users ADD CONSTRAINT users_role_chk
  CHECK (role IN ('customer','operator','kitchen','courier','admin'));

ALTER TABLE catalog_items
  ADD COLUMN description_uz TEXT NOT NULL DEFAULT '',
  ADD COLUMN pieces_per_serving SMALLINT NOT NULL DEFAULT 6 CHECK (pieces_per_serving BETWEEN 1 AND 12),
  ADD COLUMN recipe_json JSONB, -- faqat base_pizza: {dough, sauce, toppings:[{slug,count}]}
  ADD COLUMN sort_order SMALLINT NOT NULL DEFAULT 100,
  ADD CONSTRAINT catalog_kind_chk CHECK (kind IN ('base_pizza','topping','dough','sauce','drink','extra_sauce')),
  ADD CONSTRAINT catalog_max_chk CHECK (max_count BETWEEN 1 AND 20);

CREATE TABLE pizza_sizes (
  size_cm SMALLINT PRIMARY KEY,
  visual_scale REAL NOT NULL,
  price_factor_pct INTEGER NOT NULL CHECK (price_factor_pct BETWEEN 10 AND 500)
);

ALTER TABLE promo_codes
  ADD CONSTRAINT promo_type_chk CHECK (discount_type IN ('percent','fixed')),
  ADD CONSTRAINT promo_value_chk CHECK (discount_value > 0 AND (discount_type <> 'percent' OR discount_value <= 100));

ALTER TABLE orders
  ADD COLUMN contact_phone TEXT NOT NULL DEFAULT '',
  ADD COLUMN idempotency_key TEXT,
  ADD COLUMN cancel_reason TEXT,
  ADD CONSTRAINT orders_status_chk CHECK (status IN ('received','preparing','baking','delivering','delivered','cancelled')),
  ADD CONSTRAINT orders_fulfillment_chk CHECK (fulfillment IN ('delivery','pickup')),
  ADD CONSTRAINT orders_pay_method_chk CHECK (payment_method IN ('cash','card','click','payme')),
  ADD CONSTRAINT orders_pay_status_chk CHECK (payment_status IN ('pending','paid','failed','refunded')),
  ADD CONSTRAINT orders_total_chk CHECK (total_uzs >= 0 AND total_uzs = subtotal_uzs + delivery_fee_uzs - discount_uzs);
CREATE UNIQUE INDEX orders_idempotency_uq ON orders(user_id, idempotency_key);
CREATE INDEX orders_user_idx ON orders(user_id, id DESC);
CREATE INDEX orders_status_idx ON orders(status, id DESC);
CREATE INDEX orders_created_idx ON orders(created_at);

ALTER TABLE order_items
  ADD COLUMN catalog_slug TEXT, -- base_pizza yoki mahsulot slug'i
  ADD CONSTRAINT order_items_qty_chk CHECK (qty > 0);
CREATE INDEX order_items_order_idx ON order_items(order_id);
CREATE INDEX order_logs_order_idx ON order_status_logs(order_id, id);

-- Provayder tranzaksiyalari. Karta ma'lumotlari hech qachon saqlanmaydi.
CREATE TABLE payment_transactions (
  id BIGSERIAL PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES orders(id),
  provider TEXT NOT NULL CHECK (provider IN ('click','payme')),
  provider_tx_id TEXT NOT NULL,
  amount_uzs INTEGER NOT NULL,
  state SMALLINT NOT NULL, -- 1 yaratildi | 2 to'landi | -1 bekor | -2 to'lovdan keyin bekor
  reason SMALLINT,
  provider_time BIGINT NOT NULL DEFAULT 0, -- ms
  create_time BIGINT NOT NULL,
  perform_time BIGINT NOT NULL DEFAULT 0,
  cancel_time BIGINT NOT NULL DEFAULT 0,
  UNIQUE (provider, provider_tx_id)
);
CREATE INDEX payment_tx_order_idx ON payment_transactions(order_id);

-- Holat o'zgarishi bilan bitta tranzaksiyada yoziladi, bot yetkazadi
CREATE TABLE notifications (
  id BIGSERIAL PRIMARY KEY,
  chat_id BIGINT NOT NULL,
  text TEXT NOT NULL,
  button_json JSONB,
  status_log_id BIGINT REFERENCES order_status_logs(id) ON DELETE CASCADE,
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ,
  failed_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX notifications_due_idx ON notifications(next_attempt_at) WHERE sent_at IS NULL AND failed_at IS NULL;

CREATE TABLE news_posts (
  id SERIAL PRIMARY KEY,
  title_uz TEXT NOT NULL,
  body_uz TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  is_banner BOOLEAN NOT NULL DEFAULT FALSE,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE store_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  brand_name TEXT NOT NULL DEFAULT 'PIZZA LAB',
  phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  working_hours TEXT NOT NULL DEFAULT '',
  accepting_orders BOOLEAN NOT NULL DEFAULT TRUE
);
INSERT INTO store_settings DEFAULT VALUES;
