-- Yarim-yarim pizza, kutish vaqti, baho, sevimlilar, ulashish va fon musiqasi

-- Yarim-yarim: o'ng yarmining retsepti va sousi. toppings_json endi {slug, name_uz, left, right, price_uzs}
ALTER TABLE order_items ADD COLUMN half_slug TEXT, ADD COLUMN half_sauce_key TEXT;

-- Daqiqalar namuna: admin paneldagi "Sozlamalar" va "Hududlar"da o'zgartiriladi
ALTER TABLE store_settings
  ADD COLUMN prep_minutes SMALLINT NOT NULL DEFAULT 25 CHECK (prep_minutes BETWEEN 5 AND 240),
  ADD COLUMN music_on BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN bot_username TEXT NOT NULL DEFAULT ''; -- bot ishga tushganda o'zi yozadi
ALTER TABLE delivery_zones ADD COLUMN travel_minutes SMALLINT NOT NULL DEFAULT 20 CHECK (travel_minutes BETWEEN 0 AND 240);
ALTER TABLE orders ADD COLUMN eta_at TIMESTAMPTZ;

CREATE TABLE order_reviews (
  order_id BIGINT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES users(id),
  stars SMALLINT NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX order_reviews_created_idx ON order_reviews(created_at DESC);

CREATE TABLE favorites (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  line_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX favorites_user_idx ON favorites(user_id, id DESC);

CREATE TABLE shared_pizzas (
  code TEXT PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  line_json JSONB NOT NULL,
  opens INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX shared_pizzas_user_idx ON shared_pizzas(user_id);

-- Xabarnomaga shu buyurtmadagi pizza surati qo'shiladi
ALTER TABLE notifications ADD COLUMN photo_order_id BIGINT REFERENCES orders(id) ON DELETE CASCADE;
