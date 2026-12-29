create table if not exists analytics_secrets (
  name text primary key,
  value text not null,
  created_at timestamptz not null default now()
);

create table if not exists analytics_events (
  id uuid primary key,
  occurred_at timestamptz not null default now(),
  day date not null,
  kind text not null,
  path text not null,
  referrer_host text not null default 'direct',
  visitor_hash text not null
);

create index if not exists analytics_events_day_idx on analytics_events (day);
create index if not exists analytics_events_kind_day_idx on analytics_events (kind, day);
create index if not exists analytics_events_path_idx on analytics_events (path);
create index if not exists analytics_events_referrer_idx on analytics_events (referrer_host);
create index if not exists analytics_events_visitor_idx on analytics_events (visitor_hash);
