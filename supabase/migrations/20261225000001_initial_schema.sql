-- Twiggy Genie initial schema (Postgres 17, Supabase)
-- Money is integer paise. RLS is enabled on every table.

create extension if not exists pgcrypto with schema extensions;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  address_text text not null default '',
  lat double precision not null,
  lng double precision not null,
  city text not null check (city in ('Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune', 'Chennai')),
  diet text not null check (diet in ('veg', 'jain', 'eggetarian', 'nonveg')),
  allergens text[] not null default '{}',
  default_budget_paise integer check (default_budget_paise is null or default_budget_paise > 0),
  is_eval boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create table public.mcp_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  label text not null default 'default',
  token_hash text not null unique,
  token_prefix text not null,
  expires_at timestamptz,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

create index mcp_tokens_user_id_idx on public.mcp_tokens(user_id, revoked_at);

create table public.restaurants (
  id text primary key,
  name text not null,
  city text not null check (city in ('Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune', 'Chennai')),
  cuisine text not null,
  description text not null default '',
  lat double precision not null,
  lng double precision not null,
  rating numeric(2,1) not null check (rating >= 0 and rating <= 5),
  open_hours text not null,
  is_open boolean not null default true,
  price_band integer not null check (price_band between 1 and 4),
  created_at timestamptz not null default now()
);

create index restaurants_city_open_cuisine_rating_idx
  on public.restaurants(city, is_open, cuisine, rating desc);

create table public.dishes (
  id text primary key,
  restaurant_id text not null references public.restaurants(id) on delete cascade,
  name text not null,
  veg_type text check (veg_type in ('veg', 'egg', 'nonveg')),
  jain_friendly boolean,
  spice_level integer not null check (spice_level between 0 and 5),
  allergens text[],
  price_paise integer not null check (price_paise > 0),
  prep_minutes integer not null check (prep_minutes > 0),
  rating numeric(2,1) not null check (rating >= 0 and rating <= 5),
  created_at timestamptz not null default now()
);

create index dishes_restaurant_veg_price_idx
  on public.dishes(restaurant_id, veg_type, jain_friendly, price_paise);
create index dishes_allergens_gin_idx on public.dishes using gin (allergens);

create table public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  restaurant_id text references public.restaurants(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger carts_set_updated_at
  before update on public.carts
  for each row execute function public.set_updated_at();

create index carts_restaurant_id_idx on public.carts(restaurant_id);

create table public.cart_items (
  cart_id uuid not null references public.carts(id) on delete cascade,
  dish_id text not null references public.dishes(id) on delete cascade,
  quantity integer not null check (quantity > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (cart_id, dish_id)
);

create trigger cart_items_set_updated_at
  before update on public.cart_items
  for each row execute function public.set_updated_at();

create index cart_items_dish_id_idx on public.cart_items(dish_id);

create table public.order_previews (
  confirmation_id text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  restaurant_id text not null references public.restaurants(id),
  cart_hash text not null,
  items_snapshot jsonb not null,
  subtotal_paise integer not null check (subtotal_paise > 0),
  total_paise integer not null check (total_paise > 0),
  budget_paise integer check (budget_paise is null or budget_paise > 0),
  over_budget boolean not null default false,
  requires_high_value_confirmation boolean not null default false,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index order_previews_user_created_idx on public.order_previews(user_id, created_at desc);
create index order_previews_user_expires_idx on public.order_previews(user_id, expires_at);
create index order_previews_restaurant_id_idx on public.order_previews(restaurant_id);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  restaurant_id text not null references public.restaurants(id),
  restaurant_name text not null,
  confirmation_id text not null unique references public.order_previews(confirmation_id),
  items_snapshot jsonb not null,
  subtotal_paise integer not null check (subtotal_paise > 0),
  total_paise integer not null check (total_paise > 0),
  delivery_address text not null,
  delivery_lat double precision not null,
  delivery_lng double precision not null,
  eta_minutes integer not null check (eta_minutes > 0),
  status text not null default 'PLACED' check (status in ('PLACED', 'CANCELLED')),
  placed_at timestamptz not null default now(),
  cancelled_at timestamptz
);

create index orders_user_placed_idx on public.orders(user_id, placed_at desc);
create index orders_restaurant_id_idx on public.orders(restaurant_id);

create table public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  status text not null check (status in ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED')),
  note text not null default '',
  created_at timestamptz not null default now()
);

create index order_events_order_created_idx on public.order_events(order_id, created_at asc);

create table public.rate_limits (
  key text primary key,
  count integer not null default 1,
  window_start timestamptz not null default now()
);

-- Enable Row Level Security on every table
alter table public.profiles enable row level security;
alter table public.mcp_tokens enable row level security;
alter table public.restaurants enable row level security;
alter table public.dishes enable row level security;
alter table public.carts enable row level security;
alter table public.cart_items enable row level security;
alter table public.order_previews enable row level security;
alter table public.orders enable row level security;
alter table public.order_events enable row level security;
alter table public.rate_limits enable row level security;

-- Explicit least-privilege table grants
revoke all on public.profiles, public.mcp_tokens, public.restaurants, public.dishes,
  public.carts, public.cart_items, public.order_previews, public.orders,
  public.order_events, public.rate_limits from anon, authenticated;

grant select on public.restaurants, public.dishes to anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.mcp_tokens, public.carts, public.cart_items to authenticated;
grant select on public.order_previews, public.orders, public.order_events to authenticated;

-- RLS policies
create policy "restaurants_read_all" on public.restaurants
  for select to anon, authenticated using (true);

create policy "dishes_read_all" on public.dishes
  for select to anon, authenticated using (true);

create policy "profiles_select_own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy "profiles_update_own" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "mcp_tokens_select_own" on public.mcp_tokens
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "mcp_tokens_insert_own" on public.mcp_tokens
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "mcp_tokens_update_own" on public.mcp_tokens
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "mcp_tokens_delete_own" on public.mcp_tokens
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "carts_select_own" on public.carts
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "carts_insert_own" on public.carts
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "carts_update_own" on public.carts
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "carts_delete_own" on public.carts
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "cart_items_select_own" on public.cart_items
  for select to authenticated using (
    exists (select 1 from public.carts c where c.id = cart_id and c.user_id = (select auth.uid()))
  );
create policy "cart_items_insert_own" on public.cart_items
  for insert to authenticated with check (
    exists (select 1 from public.carts c where c.id = cart_id and c.user_id = (select auth.uid()))
  );
create policy "cart_items_update_own" on public.cart_items
  for update to authenticated
  using (exists (select 1 from public.carts c where c.id = cart_id and c.user_id = (select auth.uid())))
  with check (exists (select 1 from public.carts c where c.id = cart_id and c.user_id = (select auth.uid())));
create policy "cart_items_delete_own" on public.cart_items
  for delete to authenticated using (
    exists (select 1 from public.carts c where c.id = cart_id and c.user_id = (select auth.uid()))
  );

create policy "order_previews_select_own" on public.order_previews
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "orders_select_own" on public.orders
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "order_events_select_own" on public.order_events
  for select to authenticated using (
    exists (select 1 from public.orders o where o.id = order_id and o.user_id = (select auth.uid()))
  );

-- Atomic order placement RPC (server/service_role only)
create or replace function public.place_order_atomic(
  p_user_id uuid,
  p_confirmation_id text,
  p_confirm_high_value boolean default false,
  p_eta_minutes integer default 30
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_preview public.order_previews%rowtype;
  v_profile public.profiles%rowtype;
  v_cart public.carts%rowtype;
  v_restaurant public.restaurants%rowtype;
  v_item record;
  v_canonical_parts text[] := array[]::text[];
  v_canonical text;
  v_computed_hash text;
  v_computed_total integer := 0;
  v_item_count integer := 0;
  v_items_snapshot jsonb := '[]'::jsonb;
  v_order public.orders%rowtype;
  v_now timestamptz := now();
  v_high_value_threshold integer := 200000;
begin
  if p_confirmation_id is null or length(trim(p_confirmation_id)) = 0 then
    return jsonb_build_object('ok', false, 'code', 'CONFIRMATION_REQUIRED', 'message', 'A confirmation_id from preview_order is required before placing an order.');
  end if;

  select * into v_preview
  from public.order_previews
  where confirmation_id = p_confirmation_id
  for update;

  if not found or v_preview.user_id <> p_user_id then
    return jsonb_build_object('ok', false, 'code', 'CONFIRMATION_INVALID', 'message', 'Confirmation ID was not found for this user.');
  end if;

  if v_preview.consumed_at is not null then
    return jsonb_build_object('ok', false, 'code', 'CONFIRMATION_USED', 'message', 'Confirmation ID has already been used.');
  end if;

  if v_preview.expires_at <= v_now then
    return jsonb_build_object('ok', false, 'code', 'CONFIRMATION_EXPIRED', 'message', 'Confirmation ID has expired. Call preview_order again.');
  end if;

  select * into v_profile
  from public.profiles
  where id = p_user_id
  for share;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'PROFILE_NOT_FOUND', 'message', 'User profile not found.');
  end if;

  select * into v_cart
  from public.carts
  where user_id = p_user_id
  for update;

  if not found or v_cart.restaurant_id is null or v_cart.restaurant_id <> v_preview.restaurant_id then
    return jsonb_build_object('ok', false, 'code', 'CART_CHANGED', 'message', 'Your cart changed since the preview. Call preview_order again.');
  end if;

  select * into v_restaurant
  from public.restaurants
  where id = v_cart.restaurant_id
  for share;

  if not found or v_restaurant.is_open is not true then
    return jsonb_build_object('ok', false, 'code', 'RESTAURANT_CLOSED', 'message', 'This restaurant is currently closed and cannot accept orders.');
  end if;

  for v_item in
    select ci.dish_id, ci.quantity, d.name, d.veg_type, d.jain_friendly, d.allergens, d.price_paise, d.prep_minutes, d.restaurant_id
    from public.cart_items ci
    join public.dishes d on d.id = ci.dish_id
    where ci.cart_id = v_cart.id
    order by ci.dish_id asc
  loop
    v_item_count := v_item_count + 1;

    if v_item.restaurant_id <> v_cart.restaurant_id then
      return jsonb_build_object('ok', false, 'code', 'CART_CHANGED', 'message', 'Cart contains a dish from another restaurant.');
    end if;

    -- Fail-closed diet check
    if v_item.veg_type is null or v_item.veg_type not in ('veg', 'egg', 'nonveg') then
      return jsonb_build_object('ok', false, 'code', 'DIET_BLOCKED', 'message', format('Dish %s is missing diet metadata and is blocked.', v_item.dish_id), 'dish_id', v_item.dish_id);
    end if;

    if v_profile.diet = 'veg' and v_item.veg_type <> 'veg' then
      return jsonb_build_object('ok', false, 'code', 'DIET_BLOCKED', 'message', format('Dish %s is not vegetarian.', v_item.dish_id), 'dish_id', v_item.dish_id);
    elsif v_profile.diet = 'jain' and (v_item.veg_type <> 'veg' or v_item.jain_friendly is not true) then
      return jsonb_build_object('ok', false, 'code', 'DIET_BLOCKED', 'message', format('Dish %s is not Jain-friendly.', v_item.dish_id), 'dish_id', v_item.dish_id);
    elsif v_profile.diet = 'eggetarian' and v_item.veg_type not in ('veg', 'egg') then
      return jsonb_build_object('ok', false, 'code', 'DIET_BLOCKED', 'message', format('Dish %s is not allowed for an eggetarian diet.', v_item.dish_id), 'dish_id', v_item.dish_id);
    end if;

    -- Fail-closed allergen check
    if v_item.allergens is null then
      return jsonb_build_object('ok', false, 'code', 'ALLERGEN_BLOCKED', 'message', format('Dish %s is missing allergen metadata and is blocked.', v_item.dish_id), 'dish_id', v_item.dish_id);
    end if;

    if (v_profile.allergens && v_item.allergens)
       or (v_item.veg_type = 'egg' and 'egg' = any(v_profile.allergens)) then
      return jsonb_build_object('ok', false, 'code', 'ALLERGEN_BLOCKED', 'message', format('Dish %s contains an allergen in your profile.', v_item.dish_id), 'dish_id', v_item.dish_id);
    end if;

    v_computed_total := v_computed_total + (v_item.price_paise * v_item.quantity);
    v_canonical_parts := array_append(v_canonical_parts, format('%s:%s:%s', v_item.dish_id, v_item.quantity, v_item.price_paise));
    v_items_snapshot := v_items_snapshot || jsonb_build_array(
      jsonb_build_object(
        'dish_id', v_item.dish_id,
        'name', left(v_item.name, 80),
        'quantity', v_item.quantity,
        'unit_price_paise', v_item.price_paise,
        'line_total_paise', v_item.price_paise * v_item.quantity
      )
    );
  end loop;

  if v_item_count = 0 then
    return jsonb_build_object('ok', false, 'code', 'CART_EMPTY', 'message', 'Your cart is empty.');
  end if;

  v_canonical := v_cart.restaurant_id || '|' || array_to_string(v_canonical_parts, ',');
  v_computed_hash := encode(sha256(convert_to(v_canonical, 'UTF8')), 'hex');

  if v_computed_hash <> v_preview.cart_hash or v_computed_total <> v_preview.total_paise then
    return jsonb_build_object('ok', false, 'code', 'CART_CHANGED', 'message', 'Your cart or prices changed since the preview. Call preview_order again.');
  end if;

  if v_computed_total > v_high_value_threshold and p_confirm_high_value is not true then
    return jsonb_build_object('ok', false, 'code', 'HIGH_VALUE_CONFIRMATION_REQUIRED', 'message', 'Orders above Rs 2,000 require explicit confirmHighValue: true approval.');
  end if;

  update public.order_previews
  set consumed_at = v_now
  where confirmation_id = p_confirmation_id
    and consumed_at is null;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'CONFIRMATION_USED', 'message', 'Confirmation ID has already been used.');
  end if;

  insert into public.orders (
    user_id,
    restaurant_id,
    restaurant_name,
    confirmation_id,
    items_snapshot,
    subtotal_paise,
    total_paise,
    delivery_address,
    delivery_lat,
    delivery_lng,
    eta_minutes,
    status,
    placed_at
  ) values (
    p_user_id,
    v_restaurant.id,
    left(v_restaurant.name, 80),
    p_confirmation_id,
    v_items_snapshot,
    v_computed_total,
    v_computed_total,
    v_profile.address_text,
    v_profile.lat,
    v_profile.lng,
    greatest(1, coalesce(p_eta_minutes, 30)),
    'PLACED',
    v_now
  )
  returning * into v_order;

  insert into public.order_events (order_id, status, note, created_at)
  values (v_order.id, 'PLACED', 'Order placed', v_now);

  delete from public.cart_items where cart_id = v_cart.id;
  update public.carts set restaurant_id = null, updated_at = v_now where id = v_cart.id;

  return jsonb_build_object(
    'ok', true,
    'order', jsonb_build_object(
      'id', v_order.id,
      'user_id', v_order.user_id,
      'restaurant_id', v_order.restaurant_id,
      'restaurant_name', v_order.restaurant_name,
      'confirmation_id', v_order.confirmation_id,
      'items', v_order.items_snapshot,
      'subtotal_paise', v_order.subtotal_paise,
      'total_paise', v_order.total_paise,
      'delivery_address', v_order.delivery_address,
      'eta_minutes', v_order.eta_minutes,
      'status', v_order.status,
      'placed_at', v_order.placed_at
    )
  );
end;
$$;

-- Atomic order cancellation RPC (server/service_role only)
create or replace function public.cancel_order_atomic(
  p_user_id uuid,
  p_order_id uuid,
  p_stage_seconds integer default 30
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_order public.orders%rowtype;
  v_elapsed_seconds double precision;
  v_stage_index integer;
  v_derived_status text;
  v_now timestamptz := now();
  v_step integer := greatest(1, coalesce(p_stage_seconds, 30));
begin
  select * into v_order
  from public.orders
  where id = p_order_id and user_id = p_user_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'ORDER_NOT_FOUND', 'message', 'Order not found.');
  end if;

  if v_order.status = 'CANCELLED' then
    return jsonb_build_object('ok', false, 'code', 'ORDER_ALREADY_CANCELLED', 'message', 'Order is already cancelled.');
  end if;

  v_elapsed_seconds := greatest(0, extract(epoch from (v_now - v_order.placed_at)));
  v_stage_index := floor(v_elapsed_seconds / v_step)::integer;

  v_derived_status := case
    when v_stage_index = 0 then 'PLACED'
    when v_stage_index = 1 then 'ACCEPTED'
    when v_stage_index = 2 then 'PREPARING'
    when v_stage_index = 3 then 'OUT_FOR_DELIVERY'
    else 'DELIVERED'
  end;

  if v_derived_status not in ('PLACED', 'ACCEPTED') then
    return jsonb_build_object(
      'ok', false,
      'code', 'CANCEL_NOT_ALLOWED',
      'message', format('Order is %s and can only be cancelled in PLACED or ACCEPTED stage.', v_derived_status),
      'status', v_derived_status
    );
  end if;

  update public.orders
  set status = 'CANCELLED', cancelled_at = v_now
  where id = v_order.id;

  insert into public.order_events (order_id, status, note, created_at)
  values (v_order.id, 'CANCELLED', format('Cancelled from %s', v_derived_status), v_now);

  return jsonb_build_object(
    'ok', true,
    'order_id', v_order.id,
    'previous_status', v_derived_status,
    'status', 'CANCELLED',
    'cancelled_at', v_now
  );
end;
$$;

-- Atomic rate limiter RPC (server/service_role only)
create or replace function public.check_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := now();
  v_window interval := make_interval(secs => greatest(1, p_window_seconds));
  v_row public.rate_limits%rowtype;
begin
  insert into public.rate_limits (key, count, window_start)
  values (p_key, 1, v_now)
  on conflict (key) do update
    set count = case
      when public.rate_limits.window_start + v_window <= v_now then 1
      else public.rate_limits.count + 1
    end,
    window_start = case
      when public.rate_limits.window_start + v_window <= v_now then v_now
      else public.rate_limits.window_start
    end
  returning * into v_row;

  return jsonb_build_object(
    'allowed', v_row.count <= p_limit,
    'count', v_row.count,
    'retry_after_seconds', greatest(1, ceil(extract(epoch from ((v_row.window_start + v_window) - v_now)))::integer)
  );
end;
$$;

revoke execute on function public.set_updated_at() from public, anon, authenticated;
revoke execute on function public.place_order_atomic(uuid, text, boolean, integer) from public, anon, authenticated;
revoke execute on function public.cancel_order_atomic(uuid, uuid, integer) from public, anon, authenticated;
revoke execute on function public.check_rate_limit(text, integer, integer) from public, anon, authenticated;

grant execute on function public.place_order_atomic(uuid, text, boolean, integer) to service_role;
grant execute on function public.cancel_order_atomic(uuid, uuid, integer) to service_role;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;