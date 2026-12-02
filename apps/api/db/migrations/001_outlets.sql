-- +goose Up
CREATE TABLE outlets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  is_hq BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO outlets (name, is_hq) VALUES
  ('HQ', true),
  ('Branch B', false);

-- +goose Down
DROP TABLE outlets;
