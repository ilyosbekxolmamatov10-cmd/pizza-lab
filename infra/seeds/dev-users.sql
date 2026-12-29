-- FAQAT lokal ishlab chiqish uchun (NODE_ENV=development). Ochiq serverda hech qachon ishlatilmaydi.
INSERT INTO users (tg_id, full_name, role) VALUES
(1001,'Test Mijoz','customer'),(9001,'Test Admin','admin'),(9002,'Test Operator','operator'),
(9003,'Test Oshpaz','kitchen'),(9004,'Test Kuryer','courier') ON CONFLICT DO NOTHING;
