CREATE INDEX idx_product_sku ON product (sku);

-- Warm the catalog cache: the 500 most requested SKUs of the last 7 days.
SELECT p.sku FROM product p JOIN order_line l ON l.sku = p.sku WHERE l.created_at > now() - interval '7 days' GROUP BY p.sku ORDER BY count(*) DESC LIMIT 500;
