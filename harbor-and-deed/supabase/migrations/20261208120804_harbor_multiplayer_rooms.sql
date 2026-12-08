create schema harbor_deed;
revoke all on schema harbor_deed from public, anon, authenticated;

create table harbor_deed.rooms (
  code text primary key,
  creator text not null unique,
  source text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  state jsonb not null,
  presence jsonb not null default '{}'::jsonb
);
alter table harbor_deed.rooms enable row level security;
revoke all on table harbor_deed.rooms from public, anon, authenticated;
create index harbor_rooms_expiry on harbor_deed.rooms (expires_at);
