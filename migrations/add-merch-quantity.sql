-- For legacy databases only. Skip if quantity already exists.
ALTER TABLE merchandise ADD COLUMN quantity INTEGER NOT NULL DEFAULT 1;
