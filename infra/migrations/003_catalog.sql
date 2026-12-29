-- Boshlang'ich menyu. Narxlar namuna: admin panelda o'zgartiriladi.
INSERT INTO pizza_sizes (size_cm, visual_scale, price_factor_pct) VALUES (25,0.86,80),(30,0.96,100),(35,1.06,130);

INSERT INTO catalog_items (slug,name_uz,kind,price_uzs,max_count,layer_order,asset_key,pieces_per_serving,sort_order,description_uz) VALUES
('classic','Klassik','dough',0,1,0,NULL,1,1,'Yumshoq, bo‘rtgan chetli'),
('thin','Yupqa','dough',0,1,0,NULL,1,2,'Qarsildoq va yengil'),
('cheese_crust','Pishloqli chet','dough',12000,1,0,NULL,1,3,'Chetiga pishloq solingan'),
('tomato','Tomat','sauce',0,1,1,NULL,1,1,'Pomidor va rayhon'),
('creamy','Qaymoqli','sauce',3000,1,1,NULL,1,2,'Qaymoq va sarimsoq'),
('bbq','BBQ','sauce',3000,1,1,NULL,1,3,'Dudlangan, shirinroq'),
('mozzarella','Mozzarella','topping',8000,3,10,'mozzarella',7,1,''),
('pepperoni','Pepperoni','topping',11000,3,20,'pepperoni',7,2,''),
('chicken','Tovuq go‘shti','topping',10000,3,30,'chicken',6,3,''),
('mushroom','Qo‘ziqorin','topping',7000,3,40,'mushroom',6,4,''),
('tomato_slice','Pomidor','topping',6000,3,25,'tomato_slice',5,6,''),
('bell_pepper','Bulg‘or qalampiri','topping',6000,3,50,'bell_pepper',6,7,''),
('onion','Piyoz','topping',4000,3,45,'onion',6,8,''),
('olive','Zaytun','topping',7000,3,60,'olive',8,5,'');

INSERT INTO catalog_items (slug,name_uz,kind,price_uzs,max_count,sort_order,description_uz,recipe_json) VALUES
('margarita','Margarita','base_pizza',35000,20,1,'Tomat sousi, mozzarella, pomidor','{"dough":"classic","sauce":"tomato","toppings":[{"slug":"mozzarella","count":2},{"slug":"tomato_slice","count":1}]}'),
('pepperoni_pizza','Pepperoni','base_pizza',35000,20,2,'Pepperoni ikki hissa, mozzarella','{"dough":"classic","sauce":"tomato","toppings":[{"slug":"mozzarella","count":1},{"slug":"pepperoni","count":2}]}'),
('bbq_chicken','BBQ Chicken','base_pizza',35000,20,3,'BBQ sousi, tovuq, piyoz','{"dough":"classic","sauce":"bbq","toppings":[{"slug":"mozzarella","count":1},{"slug":"chicken","count":2},{"slug":"onion","count":1}]}'),
('four_cheese','4 pishloq','base_pizza',48000,20,4,'Qaymoqli sous, to‘rt xil pishloq asosi','{"dough":"classic","sauce":"creamy","toppings":[{"slug":"mozzarella","count":3}]}'),
('vegetarian','Vegetarian','base_pizza',35000,20,5,'Qo‘ziqorin, zaytun, qalampir, pomidor','{"dough":"thin","sauce":"tomato","toppings":[{"slug":"mozzarella","count":1},{"slug":"tomato_slice","count":1},{"slug":"mushroom","count":1},{"slug":"bell_pepper","count":1},{"slug":"olive","count":1}]}'),
('custom','O‘z pizzangiz','base_pizza',35000,20,6,'Noldan o‘zingiz yig‘ing','{"dough":"classic","sauce":"tomato","toppings":[]}');

INSERT INTO catalog_items (slug,name_uz,kind,price_uzs,max_count,sort_order,description_uz) VALUES
('cola_05','Kola 0.5 l','drink',9000,20,1,''),
('water_05','Suv 0.5 l','drink',4000,20,2,''),
('lemonade','Uy limonadi 0.4 l','drink',15000,20,3,''),
('garlic_dip','Sarimsoqli sous','extra_sauce',5000,20,1,''),
('cheese_dip','Pishloqli sous','extra_sauce',6000,20,2,''),
('bbq_dip','BBQ sous','extra_sauce',5000,20,3,'');

INSERT INTO delivery_zones (name_uz,fee_uzs,min_order_uzs) VALUES ('Shahar markazi',12000,50000),('Shahar chekkasi',22000,80000);
