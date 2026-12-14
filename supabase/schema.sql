-- Pakket Sorteer: database-schema voor Supabase
-- Plak dit in Supabase > SQL Editor en klik op Run.

create table if not exists settings (
  id          int primary key default 1 check (id = 1),
  routes      jsonb not null default '[]'::jsonb,
  rules       text  not null default '',
  current_day uuid  not null default gen_random_uuid(),
  version     bigint not null default 1,
  updated_at  timestamptz not null default now()
);

insert into settings (id, routes, rules) values (
  1,
  '[{"id":"1","name":"Route 1","color":"#d6127e"},{"id":"2","name":"Route 2","color":"#1f6fd1"},{"id":"3","name":"Route 3","color":"#e07b00"},{"id":"4","name":"Route 4","color":"#7a3fc4"},{"id":"5","name":"Route 5","color":"#0b8a8a"}]',
  E'# voorbeeld: postcode(bereik)  route  vak\n3511-3512  1  A\n3513-3515  1  B\n3521-3523  2  A\n3524-3526  2  B\n3531-3533  3  A\n3534-3536  3  B\n3541-3543  4  A\n3544-3546  4  B\n3551-3553  5  A\n3554-3556  5  B'
) on conflict (id) do nothing;

-- Zendingslijst per dag
create table if not exists manifest (
  day_id   uuid not null,
  code     text not null,
  postcode text not null default '',
  address  text not null default '',
  city     text not null default '',
  stop     text not null default '',
  primary key (day_id, code)
);

-- Scans
create table if not exists scans (
  id         bigint generated always as identity primary key,
  day_id     uuid not null,
  code       text not null,
  postcode   text not null default '',
  route      text,
  vak        text not null default '',
  status     text not null,            -- ok | unknown | noroute
  manual     boolean not null default false,
  scanned_by text not null,
  device     text not null,
  created_at timestamptz not null default now()
);

-- Eén scan per pakket per dag (handmatige postcodes uitgezonderd)
create unique index if not exists scans_unique_code on scans (day_id, code) where not manual;
create index if not exists scans_day_id on scans (day_id, id);

-- Alleen de server (service role) mag bij de data. Geen publieke toegang.
alter table settings enable row level security;
alter table manifest enable row level security;
alter table scans    enable row level security;
