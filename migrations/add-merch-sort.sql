ALTER TABLE merchandise ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;
UPDATE merchandise
SET sort_order = (
  SELECT COUNT(*)
  FROM merchandise AS m2
  WHERE m2.id >= merchandise.id
);
CREATE INDEX IF NOT EXISTS idx_merchandise_sort_order ON merchandise(sort_order);
