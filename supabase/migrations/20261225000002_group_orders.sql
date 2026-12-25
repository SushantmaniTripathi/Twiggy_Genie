-- Group orders with per-member diet/allergen guardrails and split totals.
-- Matches migration applied on Supabase project szxomesaeogyzwktqirb.
create table public.group_orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  host_user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default 'Group Order',
  restaurant_id text references public.restaurants(id) on delete set null,
  status text not null default 'OPEN' check (status in ('OPEN', 'ORDERED', 'CANCELLED')),
  confirmation_id text references public.order_previews(confirmation_id),
  order_id uuid references public.orders(id),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger group_orders_set_updated_at
  before update on public.group_orders
  for each row execute function public.set_updated_at();

create index group_orders_host_user_id_idx on public.group_orders(host_user_id, created_at desc);
create index group_orders_restaurant_id_idx on public.group_orders(restaurant_id);
create index group_orders_confirmation_id_idx on public.group_orders(confirmation_id);
create index group_orders_order_id_idx on public.group_orders(order_id);

create table public.group_order_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.group_orders(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  member_token_hash text not null unique,
  display_name text not null,
  diet text not null check (diet in ('veg', 'jain', 'eggetarian', 'nonveg')),
  allergens text[] not null default '{}',
  is_host boolean not null default false,
  created_at timestamptz not null default now()
);

create index group_order_members_group_id_idx on public.group_order_members(group_id);
create index group_order_members_user_id_idx on public.group_order_members(user_id);

create table public.group_order_items (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.group_orders(id) on delete cascade,
  member_id uuid not null references public.group_order_members(id) on delete cascade,
  dish_id text not null references public.dishes(id) on delete cascade,
  quantity integer not null check (quantity > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (group_id, member_id, dish_id)
);

create trigger group_order_items_set_updated_at
  before update on public.group_order_items
  for each row execute function public.set_updated_at();

create index group_order_items_group_id_idx on public.group_order_items(group_id);
create index group_order_items_member_id_idx on public.group_order_items(member_id);
create index group_order_items_dish_id_idx on public.group_order_items(dish_id);

alter table public.group_orders enable row level security;
alter table public.group_order_members enable row level security;
alter table public.group_order_items enable row level security;

revoke all on public.group_orders, public.group_order_members, public.group_order_items from anon, authenticated;
grant select on public.group_orders to authenticated;

create policy "group_orders_select_host" on public.group_orders
  for select to authenticated using ((select auth.uid()) = host_user_id);