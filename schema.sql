CREATE TABLE IF NOT EXISTS merchandise (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '其他',
  price INTEGER NOT NULL DEFAULT 0,
  quantity INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  image_key TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS cards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  pulls INTEGER NOT NULL DEFAULT 0,
  image_key TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS packages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  price INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  package_id INTEGER,
  package_name TEXT NOT NULL DEFAULT '其他',
  amount INTEGER NOT NULL DEFAULT 0,
  note TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_merchandise_sort_order ON merchandise(sort_order);
CREATE INDEX IF NOT EXISTS idx_payments_date ON payments(date);

-- Seed defaults only when the package table is empty.
INSERT INTO packages (name, price, sort_order)
SELECT name, price, sort_order
FROM (
  SELECT '小月卡' AS name, 170 AS price, 1 AS sort_order
  UNION ALL
  SELECT '大月卡', 340, 2
  UNION ALL
  SELECT '特惠禮包', 10, 3
  UNION ALL
  SELECT '1000%特惠禮包', 15, 4
  UNION ALL
  SELECT '特惠禮1', 60, 5
  UNION ALL
  SELECT '特惠禮2', 90, 6
  UNION ALL
  SELECT '十連禮1', 340, 7
  UNION ALL
  SELECT '十連禮2', 640, 8
  UNION ALL
  SELECT '十連禮3', 1690, 9
  UNION ALL
  SELECT '登入背景', 190, 10
  UNION ALL
  SELECT '神樹禮包', 140, 11
  UNION ALL
  SELECT '今日體力養成禮包', 45, 12
  UNION ALL
  SELECT '月度體力養成禮包', 140, 13
)
WHERE NOT EXISTS (SELECT 1 FROM packages);
