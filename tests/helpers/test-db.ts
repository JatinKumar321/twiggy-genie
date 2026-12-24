import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "@/db/schema";
import { seedCatalogue } from "@/db/seed-core";
import type { AppDb } from "@/db";

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  is_eval boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'Twiggy User',
  address_text text NOT NULL,
  city text NOT NULL,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  diet text NOT NULL DEFAULT 'nonveg',
  allergens text[] NOT NULL DEFAULT '{}'::text[],
  default_budget integer,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  label text NOT NULL DEFAULT 'Default MCP token',
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS restaurants (
  id text PRIMARY KEY,
  name text NOT NULL,
  city text NOT NULL,
  cuisine text NOT NULL,
  description text NOT NULL,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  rating double precision NOT NULL,
  open_hours text NOT NULL,
  is_open boolean NOT NULL,
  price_band integer NOT NULL
);

CREATE TABLE IF NOT EXISTS dishes (
  id text PRIMARY KEY,
  restaurant_id text NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  name text NOT NULL,
  veg_type text NOT NULL,
  jain_friendly boolean NOT NULL,
  spice_level integer NOT NULL,
  allergens text[] NOT NULL DEFAULT '{}'::text[],
  price integer NOT NULL,
  prep_minutes integer NOT NULL,
  rating double precision NOT NULL
);

CREATE TABLE IF NOT EXISTS carts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  restaurant_id text REFERENCES restaurants(id),
  constraints jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cart_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id uuid NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  dish_id text NOT NULL REFERENCES dishes(id),
  quantity integer NOT NULL CHECK (quantity >= 1 AND quantity <= 50),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cart_id, dish_id)
);

CREATE TABLE IF NOT EXISTS confirmations (
  id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cart_id uuid NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  address_snapshot text NOT NULL,
  total integer NOT NULL,
  cart_hash text NOT NULL,
  requires_extra_confirmation boolean NOT NULL DEFAULT false,
  awaiting_high_value_confirm boolean NOT NULL DEFAULT false,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  invalidated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  restaurant_id text NOT NULL REFERENCES restaurants(id),
  confirmation_id text NOT NULL UNIQUE REFERENCES confirmations(id),
  total integer NOT NULL,
  eta_minutes integer NOT NULL,
  address_snapshot text NOT NULL,
  warnings text[] NOT NULL DEFAULT '{}'::text[],
  placed_at timestamptz NOT NULL DEFAULT now(),
  cancelled_at timestamptz
);

CREATE TABLE IF NOT EXISTS order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  dish_id text NOT NULL REFERENCES dishes(id),
  dish_name_snapshot text NOT NULL,
  unit_price integer NOT NULL,
  quantity integer NOT NULL,
  line_total integer NOT NULL
);

CREATE TABLE IF NOT EXISTS group_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  host_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  restaurant_id text NOT NULL REFERENCES restaurants(id),
  title text NOT NULL DEFAULT 'Group Order',
  status text NOT NULL DEFAULT 'OPEN',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS group_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_order_id uuid NOT NULL REFERENCES group_orders(id) ON DELETE CASCADE,
  participant_name text NOT NULL,
  dish_id text NOT NULL REFERENCES dishes(id),
  quantity integer NOT NULL CHECK (quantity >= 1 AND quantity <= 50),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (group_order_id, participant_name, dish_id)
);
`;

export interface TestDbContext {
  client: PGlite;
  db: AppDb;
  cleanup: () => Promise<void>;
}

export async function createSeededTestDb(): Promise<TestDbContext> {
  const client = new PGlite();
  await client.exec(SCHEMA_SQL);
  const db = drizzle({ client, schema }) as unknown as AppDb;
  await seedCatalogue(db);
  return {
    client,
    db,
    cleanup: async () => {
      await client.close();
    },
  };
}
