CREATE TABLE workspaces (
 id uuid PRIMARY KEY,
 company_name varchar(120) NOT NULL,
 registration_code varchar(64) NOT NULL DEFAULT '', address varchar(300) NOT NULL DEFAULT '',
 phone varchar(64) NOT NULL DEFAULT '', email varchar(254) NOT NULL DEFAULT '',
 logo text NOT NULL DEFAULT '', next_order_number integer NOT NULL DEFAULT 1 CHECK(next_order_number>0),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE users (
 id uuid PRIMARY KEY, workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
 email varchar(254) NOT NULL UNIQUE, password_hash text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(id,workspace_id)
);
CREATE TABLE sessions (
 token_hash char(64) PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_idx ON sessions(user_id);
CREATE INDEX sessions_expiry_idx ON sessions(expires_at);
CREATE TABLE orders (
 id uuid PRIMARY KEY, workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
 number integer NOT NULL CHECK(number>0), customer varchar(120) NOT NULL CHECK(length(trim(customer))>0),
 phone varchar(64) NOT NULL DEFAULT '', device varchar(160) NOT NULL CHECK(length(trim(device))>0),
 problem varchar(2000) NOT NULL DEFAULT '', price_cents integer NOT NULL CHECK(price_cents BETWEEN 0 AND 100000000),
 paid_cents integer NOT NULL DEFAULT 0 CHECK(paid_cents BETWEEN 0 AND price_cents),
 status varchar(20) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','in_progress','completed')),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0), created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(workspace_id,number)
);
CREATE INDEX orders_workspace_idx ON orders(workspace_id,number DESC);
CREATE TABLE audit_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
 actor_id uuid NOT NULL, action varchar(48) NOT NULL, target_id uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(actor_id,workspace_id) REFERENCES users(id,workspace_id) ON DELETE CASCADE
);
CREATE INDEX audit_workspace_idx ON audit_events(workspace_id,created_at DESC);
-- Prevent direct deletion of paid orders in ordinary application operations.
CREATE FUNCTION guard_paid_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN IF OLD.paid_cents>0 THEN RAISE EXCEPTION 'Paid order cannot be deleted' USING ERRCODE='23514'; END IF; RETURN OLD; END; $$;
CREATE TRIGGER orders_paid_delete BEFORE DELETE ON orders FOR EACH ROW EXECUTE FUNCTION guard_paid_delete();
