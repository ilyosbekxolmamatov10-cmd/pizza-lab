-- Namuna mazmun: bannerlar, promo-kod, manzil. Bir marta yoziladi, keyin admin panelda o'zgartiriladi.
INSERT INTO promo_codes (code,discount_type,discount_value,min_subtotal_uzs,usage_limit) VALUES
('LAB10','percent',10,60000,100) ON CONFLICT DO NOTHING;
UPDATE store_settings SET address='Namuna manzil, 1-uy', working_hours='10:00 – 23:00' WHERE address='';

UPDATE news_posts SET image_url='/media/banner-pull.webp', body_uz='LAB10 kodi, 60 000 so‘mdan boshlab.' WHERE title_uz='Birinchi buyurtmaga 10%' AND image_url IS NULL;
INSERT INTO news_posts (title_uz,body_uz,image_url,is_banner)
SELECT v.title, v.body, v.img, TRUE FROM (VALUES
 ('O‘z pizzangizni yig‘ing','Sakkiz xil masalliq, har biridan uch porsiyagacha.','/media/banner-build.webp'),
 ('Uyingizgacha issiq holda','Shahar markaziga yetkazish 12 000 so‘m.','/media/banner-box.webp'),
 ('Birinchi buyurtmaga 10%','LAB10 kodi, 60 000 so‘mdan boshlab.','/media/banner-pull.webp')) AS v(title,body,img)
WHERE NOT EXISTS (SELECT 1 FROM news_posts n WHERE n.title_uz=v.title);
