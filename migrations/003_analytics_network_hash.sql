alter table analytics_events add column if not exists network_hash text not null default '';

create index if not exists analytics_events_network_time_idx
  on analytics_events (network_hash, occurred_at);

create index if not exists analytics_events_occurred_idx
  on analytics_events (occurred_at);
