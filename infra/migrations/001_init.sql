-- Asosiy sxema (texnik topshiriqdagi ko'rinishda)
CREATE TABLE users (
  id BIGSERIAL PRIMARY KEY,
  tg_id BIGINT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'customer',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE catalog_items (
  id SERIAL PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name_uz TEXT NOT NULL,
  kind TEXT NOT NULL, -- base_pizza | topping | dough | sauce | drink | extra_sauce
  price_uzs INTEGER NOT NULL CHECK (price_uzs >= 0),
  max_count INTEGER NOT NULL DEFAULT 3,
  layer_order SMALLINT NOT NULL DEFAULT 10,
  asset_key TEXT,
  is_available BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE delivery_zones (
  id SERIAL PRIMARY KEY,
  name_uz TEXT NOT NULL,
  fee_uzs INTEGER NOT NULL CHECK (fee_uzs >= 0),
  min_order_uzs INTEGER NOT NULL DEFAULT 0,
  polygon_geojson JSONB,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE promo_codes (
  id SERIAL PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  discount_type TEXT NOT NULL, -- percent | fixed
  discount_value INTEGER NOT NULL,
  min_subtotal_uzs INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ,
  usage_limit INTEGER,
  used_count INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE orders (
  id BIGSERIAL PRIMARY KEY,
  order_number TEXT UNIQUE NOT NULL,
  user_id BIGINT NOT NULL REFERENCES users(id),
  fulfillment TEXT NOT NULL, -- delivery | pickup
  zone_id INTEGER REFERENCES delivery_zones(id),
  address_text TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  comment TEXT,
  subtotal_uzs INTEGER NOT NULL,
  delivery_fee_uzs INTEGER NOT NULL DEFAULT 0,
  discount_uzs INTEGER NOT NULL DEFAULT 0,
  total_uzs INTEGER NOT NULL,
  payment_method TEXT NOT NULL, -- cash | card | click | payme
  payment_status TEXT NOT NULL DEFAULT 'pending', -- pending | paid | failed | refunded
  status TEXT NOT NULL DEFAULT 'received', -- received | preparing | baking | delivering | delivered | cancelled
  promo_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE order_items (
  id BIGSERIAL PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL, -- custom_pizza | catalog_item
  title_uz TEXT NOT NULL,
  size_cm SMALLINT,
  dough_key TEXT,
  sauce_key TEXT,
  toppings_json JSONB NOT NULL DEFAULT '[]',
  qty INTEGER NOT NULL DEFAULT 1,
  unit_price_uzs INTEGER NOT NULL
);

CREATE TABLE order_status_logs (
  id BIGSERIAL PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  changed_by BIGINT REFERENCES users(id),
  notified_tg BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
