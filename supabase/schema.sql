-- ============================================================================
-- Resto — Full Stack Restaurant Management System
-- Complete Runnable PostgreSQL Schema, Open RLS Policies, Storage & Realtime
-- Currency: Omani Rial (OMR) stored to 3 decimal places — numeric(10, 3)
-- Authentication: Not required (public/anon access enabled cleanly via RLS)
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Restaurant Settings (Singleton configuration for receipts & QR URLs)
-- ----------------------------------------------------------------------------
create table if not exists public.settings (
  id integer primary key default 1 check (id = 1),
  restaurant_name text not null default 'Resto',
  address text not null default '',
  phone text not null default '',
  qr_base_url text not null default 'http://localhost:5173',
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. Foods (Menu Items)
-- ----------------------------------------------------------------------------
create table if not exists public.foods (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0),
  description text not null default '',
  price_omr numeric(10, 3) not null check (price_omr >= 0),
  category text not null default 'Mains',
  image_url text,
  thumbnail_url text,
  is_available boolean not null default true,
  is_trending boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_foods_category on public.foods (category);
create index if not exists idx_foods_available on public.foods (is_available);
create index if not exists idx_foods_trending on public.foods (is_trending);

-- ----------------------------------------------------------------------------
-- 3. Tables (Restaurant Dining Tables & QR Base Configuration)
-- ----------------------------------------------------------------------------
create table if not exists public.tables (
  id uuid primary key default gen_random_uuid(),
  table_number text not null unique check (char_length(trim(table_number)) > 0),
  qr_base_url text not null default 'http://localhost:5173',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_tables_table_number on public.tables (table_number);

-- ----------------------------------------------------------------------------
-- 4. Sessions (Single-Use Ephemeral QR Dining Sessions)
-- ----------------------------------------------------------------------------
create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.tables(id) on delete cascade,
  token text not null unique check (char_length(trim(token)) >= 12),
  status text not null default 'active' check (status in ('active', 'completed', 'expired')),
  created_at timestamptz not null default now(),
  terminated_at timestamptz
);

create index if not exists idx_sessions_token on public.sessions (token);
create index if not exists idx_sessions_table_id on public.sessions (table_id);
create index if not exists idx_sessions_status on public.sessions (status);

-- ----------------------------------------------------------------------------
-- 5. Orders (Live Customer Orders)
-- ----------------------------------------------------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique,
  table_id uuid references public.tables(id) on delete set null,
  table_number text,
  session_id uuid references public.sessions(id) on delete set null,
  customer_name text not null check (char_length(trim(customer_name)) > 0),
  customer_phone text not null check (char_length(trim(customer_phone)) > 0),
  total_omr numeric(10, 3) not null default 0.000 check (total_omr >= 0),
  status text not null default 'new' check (status in ('new', 'preparing', 'completed', 'cancelled')),
  is_acknowledged boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_orders_created_at on public.orders (created_at desc);
create index if not exists idx_orders_status on public.orders (status);
create index if not exists idx_orders_acknowledged on public.orders (is_acknowledged);
create index if not exists idx_orders_table_id on public.orders (table_id);

-- ----------------------------------------------------------------------------
-- 6. Order Items (Itemized Line Items per Order)
-- ----------------------------------------------------------------------------
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  food_id uuid references public.foods(id) on delete set null,
  food_name text not null,
  quantity integer not null check (quantity > 0),
  unit_price_omr numeric(10, 3) not null check (unit_price_omr >= 0),
  subtotal_omr numeric(10, 3) not null check (subtotal_omr >= 0)
);

create index if not exists idx_order_items_order_id on public.order_items (order_id);
create index if not exists idx_order_items_food_id on public.order_items (food_id);

-- ----------------------------------------------------------------------------
-- 7. Complaints (Customer Issues & Realtime Alerts)
-- ----------------------------------------------------------------------------
create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  table_number text not null check (char_length(trim(table_number)) > 0),
  customer_name text not null check (char_length(trim(customer_name)) > 0),
  message text not null check (char_length(trim(message)) > 0),
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now()
);

create index if not exists idx_complaints_status on public.complaints (status);
create index if not exists idx_complaints_created_at on public.complaints (created_at desc);

-- ----------------------------------------------------------------------------
-- 8. Privileges & Open Row Level Security (Auth Not Required)
-- ----------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant all privileges on all tables in schema public to anon, authenticated;
grant all privileges on all sequences in schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;

alter table public.settings enable row level security;
alter table public.foods enable row level security;
alter table public.tables enable row level security;
alter table public.sessions enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.complaints enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'settings' and policyname = 'public_full_access_settings') then
    create policy "public_full_access_settings" on public.settings for all to public using (true) with check (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'foods' and policyname = 'public_full_access_foods') then
    create policy "public_full_access_foods" on public.foods for all to public using (true) with check (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'tables' and policyname = 'public_full_access_tables') then
    create policy "public_full_access_tables" on public.tables for all to public using (true) with check (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'sessions' and policyname = 'public_full_access_sessions') then
    create policy "public_full_access_sessions" on public.sessions for all to public using (true) with check (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'orders' and policyname = 'public_full_access_orders') then
    create policy "public_full_access_orders" on public.orders for all to public using (true) with check (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'order_items' and policyname = 'public_full_access_order_items') then
    create policy "public_full_access_order_items" on public.order_items for all to public using (true) with check (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'complaints' and policyname = 'public_full_access_complaints') then
    create policy "public_full_access_complaints" on public.complaints for all to public using (true) with check (true);
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 9. Storage Bucket & Public Upload/Read Policies (food-images)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'food-images',
  'food-images',
  true,
  10485760,
  array['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif', 'image/avif']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'buckets' and policyname = 'public_select_food_images_bucket') then
    create policy "public_select_food_images_bucket" on storage.buckets for select to public using (id = 'food-images');
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'public_read_food_images') then
    create policy "public_read_food_images" on storage.objects for select to public using (bucket_id = 'food-images');
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'public_insert_food_images') then
    create policy "public_insert_food_images" on storage.objects for insert to public with check (bucket_id = 'food-images');
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'public_update_food_images') then
    create policy "public_update_food_images" on storage.objects for update to public using (bucket_id = 'food-images') with check (bucket_id = 'food-images');
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'public_delete_food_images') then
    create policy "public_delete_food_images" on storage.objects for delete to public using (bucket_id = 'food-images');
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 10. Realtime Publications & Replica Identity Full
-- ----------------------------------------------------------------------------
alter table public.settings replica identity full;
alter table public.foods replica identity full;
alter table public.tables replica identity full;
alter table public.sessions replica identity full;
alter table public.orders replica identity full;
alter table public.order_items replica identity full;
alter table public.complaints replica identity full;

do $$
declare
  tbl text;
begin
  foreach tbl in array array['settings', 'foods', 'tables', 'sessions', 'orders', 'order_items', 'complaints']
  loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;

-- ----------------------------------------------------------------------------
-- 11. Auto-Rotating 4-Digit Table PIN & Tab-Bound Session Guard (Anti-Remote-QR)
-- ----------------------------------------------------------------------------
alter table public.tables
  add column if not exists current_pin text not null
  default lpad((floor(random() * 9000) + 1000)::int::text, 4, '0')
  check (current_pin ~ '^[0-9]{4}$');

alter table public.sessions
  add column if not exists device_key text;

create or replace function public.generate_4digit_pin(p_exclude text default null)
returns text
language plpgsql
security invoker
set search_path = public, extensions
as $$
declare
  v_pin text;
  v_attempts int := 0;
begin
  loop
    v_pin := lpad((floor(random() * 9000) + 1000)::int::text, 4, '0');
    v_attempts := v_attempts + 1;
    exit when v_pin is distinct from p_exclude or v_attempts >= 20;
  end loop;
  return v_pin;
end;
$$;

create or replace function public.get_table_checkin_info(p_table_identifier text)
returns jsonb
language plpgsql
security invoker
set search_path = public, extensions
as $$
declare
  v_ident text := trim(coalesce(p_table_identifier, ''));
  v_table public.tables%rowtype;
  v_restaurant_name text := 'Resto';
  v_has_active boolean := false;
begin
  if v_ident = '' then
    return jsonb_build_object('found', false);
  end if;

  select *
  into v_table
  from public.tables
  where table_number = v_ident
     or (
       v_ident ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       and id = v_ident::uuid
     )
  limit 1;

  if not found then
    return jsonb_build_object('found', false);
  end if;

  update public.sessions
  set status = 'expired',
      terminated_at = coalesce(terminated_at, now())
  where table_id = v_table.id
    and status = 'active'
    and created_at < now() - interval '45 minutes';

  select coalesce(nullif(trim(s.restaurant_name), ''), 'Resto')
  into v_restaurant_name
  from public.settings s
  where s.id = 1;

  if v_restaurant_name is null then
    v_restaurant_name := 'Resto';
  end if;

  select exists (
    select 1
    from public.sessions
    where table_id = v_table.id
      and status = 'active'
  ) into v_has_active;

  return jsonb_build_object(
    'found', true,
    'is_active', v_table.is_active,
    'table_number', v_table.table_number,
    'has_active_session', v_has_active,
    'restaurant_name', v_restaurant_name
  );
end;
$$;

create or replace function public.unlock_table_with_pin(p_table_identifier text, p_pin text)
returns jsonb
language plpgsql
security invoker
set search_path = public, extensions
as $$
declare
  v_ident text := trim(coalesce(p_table_identifier, ''));
  v_clean_pin text := regexp_replace(coalesce(p_pin, ''), '\s+', '', 'g');
  v_table public.tables%rowtype;
  v_new_pin text;
  v_token text;
  v_device_key text;
  v_session_id uuid;
begin
  if v_ident = '' then
    return jsonb_build_object(
      'ok', false,
      'code', 'TABLE_UNAVAILABLE',
      'message', 'This table QR code is not recognized.'
    );
  end if;

  select *
  into v_table
  from public.tables
  where table_number = v_ident
     or (
       v_ident ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       and id = v_ident::uuid
     )
  for update;

  if not found or v_table.is_active is false then
    return jsonb_build_object(
      'ok', false,
      'code', 'TABLE_UNAVAILABLE',
      'message', 'This table is not currently active for ordering.'
    );
  end if;

  update public.sessions
  set status = 'expired',
      terminated_at = coalesce(terminated_at, now())
  where table_id = v_table.id
    and status = 'active'
    and created_at < now() - interval '45 minutes';

  if exists (
    select 1
    from public.sessions
    where table_id = v_table.id
      and status = 'active'
  ) then
    return jsonb_build_object(
      'ok', false,
      'code', 'TABLE_OCCUPIED',
      'message', 'This table already has an active ordering session. Ask your server if you need the table reset.'
    );
  end if;

  if v_clean_pin !~ '^[0-9]{4}$' or v_clean_pin <> v_table.current_pin then
    return jsonb_build_object(
      'ok', false,
      'code', 'INVALID_PIN',
      'message', 'Incorrect 4-digit table code. Ask your server for the current code.'
    );
  end if;

  v_new_pin := public.generate_4digit_pin(v_table.current_pin);
  update public.tables
  set current_pin = v_new_pin
  where id = v_table.id;

  v_token := encode(extensions.gen_random_bytes(20), 'hex');
  v_device_key := encode(extensions.gen_random_bytes(20), 'hex');

  insert into public.sessions (table_id, token, device_key, status)
  values (v_table.id, v_token, v_device_key, 'active')
  returning id into v_session_id;

  return jsonb_build_object(
    'ok', true,
    'session_id', v_session_id,
    'token', v_token,
    'device_key', v_device_key,
    'table_number', v_table.table_number
  );
end;
$$;

create or replace function public.rotate_table_pin(p_table_id uuid, p_end_active_sessions boolean default false)
returns jsonb
language plpgsql
security invoker
set search_path = public, extensions
as $$
declare
  v_table public.tables%rowtype;
  v_new_pin text;
begin
  select *
  into v_table
  from public.tables
  where id = p_table_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'message', 'Table not found.');
  end if;

  if p_end_active_sessions then
    update public.sessions
    set status = 'completed',
        terminated_at = now()
    where table_id = v_table.id
      and status = 'active';
  end if;

  v_new_pin := public.generate_4digit_pin(v_table.current_pin);

  update public.tables
  set current_pin = v_new_pin
  where id = v_table.id
  returning * into v_table;

  return jsonb_build_object(
    'ok', true,
    'current_pin', v_table.current_pin,
    'table', to_jsonb(v_table)
  );
end;
$$;

create or replace function public.complete_dining_session(p_session_id uuid, p_device_key text default null)
returns jsonb
language plpgsql
security invoker
set search_path = public, extensions
as $$
declare
  v_session public.sessions%rowtype;
  v_table public.tables%rowtype;
begin
  select *
  into v_session
  from public.sessions
  where id = p_session_id
  for update;

  if not found then
    return jsonb_build_object('ok', false);
  end if;

  if v_session.device_key is not null and p_device_key is not null and v_session.device_key <> p_device_key then
    return jsonb_build_object('ok', false);
  end if;

  update public.sessions
  set status = 'completed',
      terminated_at = coalesce(terminated_at, now())
  where id = v_session.id;

  select *
  into v_table
  from public.tables
  where id = v_session.table_id
  for update;

  if found then
    update public.tables
    set current_pin = public.generate_4digit_pin(v_table.current_pin)
    where id = v_table.id;
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.generate_4digit_pin(text) to anon, authenticated;
grant execute on function public.get_table_checkin_info(text) to anon, authenticated;
grant execute on function public.unlock_table_with_pin(text, text) to anon, authenticated;
grant execute on function public.rotate_table_pin(uuid, boolean) to anon, authenticated;
grant execute on function public.complete_dining_session(uuid, text) to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 12. Customers CRM & Phone-Identified Order Aggregation
-- ----------------------------------------------------------------------------
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  phone_key text not null unique check (char_length(trim(phone_key)) > 0),
  phone text not null check (char_length(trim(phone)) > 0),
  name text not null check (char_length(trim(name)) > 0),
  total_orders integer not null default 0 check (total_orders >= 0),
  cancelled_orders integer not null default 0 check (cancelled_orders >= 0),
  total_payment_omr numeric(10, 3) not null default 0.000 check (total_payment_omr >= 0),
  average_order_omr numeric(10, 3) not null default 0.000 check (average_order_omr >= 0),
  last_table_number text,
  notes text not null default '',
  first_order_at timestamptz not null default now(),
  last_order_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_customers_last_order_at on public.customers (last_order_at desc);
create index if not exists idx_customers_total_payment on public.customers (total_payment_omr desc);
create index if not exists idx_customers_total_orders on public.customers (total_orders desc);

grant all privileges on table public.customers to anon, authenticated;
alter table public.customers enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'customers' and policyname = 'public_full_access_customers'
  ) then
    create policy "public_full_access_customers"
      on public.customers for all to public using (true) with check (true);
  end if;
end $$;

alter table public.customers replica identity full;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'customers'
  ) then
    alter publication supabase_realtime add table public.customers;
  end if;
end $$;

create or replace function public.normalize_customer_phone(p_raw text)
returns text
language plpgsql
immutable
security invoker
set search_path = public
as $$
declare
  v_clean text;
begin
  v_clean := regexp_replace(trim(coalesce(p_raw, '')), '[\s\-\(\)\.]', '', 'g');
  if v_clean = '' then
    return '';
  end if;

  if v_clean like '00%' then
    v_clean := '+' || substring(v_clean from 3);
  end if;

  if v_clean ~ '^[0-9]{8}$' then
    return '+968' || v_clean;
  end if;

  if v_clean ~ '^968[0-9]{8}$' then
    return '+' || v_clean;
  end if;

  return v_clean;
end;
$$;

create or replace function public.format_customer_phone(p_phone_key text)
returns text
language plpgsql
immutable
security invoker
set search_path = public
as $$
begin
  if p_phone_key ~ '^\+968[0-9]{8}$' then
    return '+968 ' || substring(p_phone_key from 5 for 4) || ' ' || substring(p_phone_key from 9 for 4);
  end if;
  return p_phone_key;
end;
$$;

create or replace function public.recalculate_customer_by_phone(p_phone_key text)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_key text := trim(coalesce(p_phone_key, ''));
  v_all_count integer := 0;
  v_valid_orders integer := 0;
  v_cancelled_orders integer := 0;
  v_total_payment numeric(10, 3) := 0.000;
  v_avg_order numeric(10, 3) := 0.000;
  v_latest_name text;
  v_last_table text;
  v_first_at timestamptz;
  v_last_at timestamptz;
begin
  if v_key = '' then
    return;
  end if;

  select
    count(*),
    count(*) filter (where status <> 'cancelled'),
    count(*) filter (where status = 'cancelled'),
    coalesce(sum(total_omr) filter (where status <> 'cancelled'), 0.000)::numeric(10, 3),
    min(created_at),
    max(created_at)
  into
    v_all_count,
    v_valid_orders,
    v_cancelled_orders,
    v_total_payment,
    v_first_at,
    v_last_at
  from public.orders
  where public.normalize_customer_phone(customer_phone) = v_key;

  if v_all_count = 0 then
    delete from public.customers where phone_key = v_key;
    return;
  end if;

  if v_valid_orders > 0 then
    v_avg_order := round((v_total_payment / v_valid_orders)::numeric, 3);
  else
    v_avg_order := 0.000;
  end if;

  select customer_name, table_number
  into v_latest_name, v_last_table
  from public.orders
  where public.normalize_customer_phone(customer_phone) = v_key
  order by created_at desc
  limit 1;

  insert into public.customers (
    phone_key,
    phone,
    name,
    total_orders,
    cancelled_orders,
    total_payment_omr,
    average_order_omr,
    last_table_number,
    first_order_at,
    last_order_at,
    updated_at
  )
  values (
    v_key,
    public.format_customer_phone(v_key),
    coalesce(nullif(trim(v_latest_name), ''), 'Guest'),
    v_valid_orders,
    v_cancelled_orders,
    v_total_payment,
    v_avg_order,
    v_last_table,
    coalesce(v_first_at, now()),
    coalesce(v_last_at, now()),
    now()
  )
  on conflict (phone_key) do update
  set
    phone = excluded.phone,
    name = coalesce(nullif(trim(excluded.name), ''), public.customers.name),
    total_orders = excluded.total_orders,
    cancelled_orders = excluded.cancelled_orders,
    total_payment_omr = excluded.total_payment_omr,
    average_order_omr = excluded.average_order_omr,
    last_table_number = coalesce(excluded.last_table_number, public.customers.last_table_number),
    first_order_at = excluded.first_order_at,
    last_order_at = excluded.last_order_at,
    updated_at = now();
end;
$$;

create or replace function public.trg_sync_customer_from_orders()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_old_key text := '';
  v_new_key text := '';
begin
  if tg_op in ('DELETE', 'UPDATE') then
    v_old_key := public.normalize_customer_phone(old.customer_phone);
  end if;

  if tg_op in ('INSERT', 'UPDATE') then
    v_new_key := public.normalize_customer_phone(new.customer_phone);
  end if;

  if v_old_key <> '' and v_old_key is distinct from v_new_key then
    perform public.recalculate_customer_by_phone(v_old_key);
  end if;

  if v_new_key <> '' then
    perform public.recalculate_customer_by_phone(v_new_key);
  elsif v_old_key <> '' then
    perform public.recalculate_customer_by_phone(v_old_key);
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'orders_sync_customer_trigger'
  ) then
    create trigger orders_sync_customer_trigger
      after insert or update or delete on public.orders
      for each row
      execute function public.trg_sync_customer_from_orders();
  end if;
end $$;

grant execute on function public.normalize_customer_phone(text) to anon, authenticated;
grant execute on function public.format_customer_phone(text) to anon, authenticated;
grant execute on function public.recalculate_customer_by_phone(text) to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 13. Dish Modifiers, Paid Add-Ons, Cart Upsells & Food-Cost Profit Tracking
-- ----------------------------------------------------------------------------
alter table public.foods
  add column if not exists cost_omr numeric(10, 3) not null default 0.000 check (cost_omr >= 0),
  add column if not exists customization_options jsonb not null default '[]'::jsonb,
  add column if not exists is_upsell boolean not null default false;

alter table public.order_items
  add column if not exists selected_options jsonb not null default '[]'::jsonb,
  add column if not exists customer_note text not null default '',
  add column if not exists unit_cost_omr numeric(10, 3) not null default 0.000 check (unit_cost_omr >= 0),
  add column if not exists subtotal_cost_omr numeric(10, 3) not null default 0.000 check (subtotal_cost_omr >= 0);

create or replace function public.trg_stamp_order_item_cost()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_base_cost numeric(10, 3) := 0.000;
  v_addons_cost numeric(10, 3) := 0.000;
  v_opt jsonb;
begin
  if new.food_id is not null and coalesce(new.unit_cost_omr, 0) = 0 then
    select coalesce(f.cost_omr, 0.000)
    into v_base_cost
    from public.foods f
    where f.id = new.food_id;

    if jsonb_typeof(new.selected_options) = 'array' then
      for v_opt in select * from jsonb_array_elements(new.selected_options)
      loop
        if (v_opt ? 'cost_omr') and jsonb_typeof(v_opt->'cost_omr') = 'number' then
          v_addons_cost := v_addons_cost + coalesce((v_opt->>'cost_omr')::numeric, 0.000);
        end if;
      end loop;
    end if;

    new.unit_cost_omr := round((coalesce(v_base_cost, 0.000) + coalesce(v_addons_cost, 0.000))::numeric, 3);
  end if;

  new.subtotal_cost_omr := round((coalesce(new.unit_cost_omr, 0.000) * coalesce(new.quantity, 1))::numeric, 3);
  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'order_items_stamp_cost_trigger'
  ) then
    create trigger order_items_stamp_cost_trigger
      before insert or update on public.order_items
      for each row
      execute function public.trg_stamp_order_item_cost();
  end if;
end $$;
