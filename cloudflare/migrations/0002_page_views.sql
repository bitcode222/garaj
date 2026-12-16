-- How many times the storefront was opened, per shop day (Europe/Bucharest). A count only: no IP, no cookie, no
-- visitor, so nothing personal is kept. Read by the shop's Azi (/api/shop/stats).

CREATE TABLE page_views (
	day TEXT PRIMARY KEY,
	views INTEGER NOT NULL DEFAULT 0
);
