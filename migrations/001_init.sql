create table if not exists ledgers (
  id uuid primary key,
  token_hash text not null unique,
  parent_name text not null default '',
  coparent_name text not null default '',
  case_number text not null default '',
  children text not null default '[]',
  default_coparent_share integer not null default 50,
  is_pro boolean not null default false,
  settings_from_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists expenses (
  id uuid primary key,
  ledger_id uuid not null references ledgers(id) on delete cascade,
  expense_date date not null,
  child_name text not null,
  category text not null,
  description text not null,
  amount_cents integer not null,
  paid_by text not null,
  coparent_share_percent integer not null,
  status text not null,
  notes text not null default '',
  receipt_ref text,
  receipt_jpeg bytea,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists expenses_ledger_id_idx on expenses (ledger_id);
create index if not exists expenses_ledger_date_idx on expenses (ledger_id, expense_date);

create table if not exists waitlist (
  id uuid primary key,
  email text not null,
  ledger_id uuid references ledgers(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists waitlist_email_idx on waitlist (lower(email));
