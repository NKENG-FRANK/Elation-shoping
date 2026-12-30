-- =========================================================================
-- Private Clothing & Accessory Shop Inventory & POS System
-- Supabase PostgreSQL Schema with Strict RBAC & Confidential Pricing RLS
-- =========================================================================

create extension if not exists "pgcrypto";

-- 1. User Role Enum
do $$ begin
  create type public.user_role as enum ('OWNER', 'EMPLOYEE');
exception
  when duplicate_object then null;
end $$;

-- 2. Profiles (Linked to auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text not null unique,
  role public.user_role not null default 'EMPLOYEE',
  created_at timestamptz not null default timezone('utc', now())
);

-- Helper: Check if current user is OWNER
create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'OWNER'
  );
$$;

-- 3. Shop Settings (singleton row id = 1)
create table if not exists public.shop_settings (
  id int primary key check (id = 1),
  shop_name text not null default 'My Clothing Shop',
  currency text not null default '$',
  tax_rate numeric(5,2) not null default 0,
  next_receipt_number integer not null default 1001,
  updated_at timestamptz not null default timezone('utc', now())
);

insert into public.shop_settings (id) values (1) on conflict (id) do nothing;

-- 4. Products (Employee-readable catalog columns ONLY)
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  barcode text not null unique check (barcode ~ '^SHP-[0-9]{6,}$'),
  name text not null,
  category text not null default 'Clothing',
  size text not null default 'One Size',
  description text not null default '',
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  taxed_price numeric(12,2) not null check (taxed_price >= 0),
  image_url text not null default '',
  image_urls jsonb not null default '[]'::jsonb,
  variants jsonb not null default '[]'::jsonb,
  is_archived boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.products add column if not exists image_urls jsonb not null default '[]'::jsonb;
alter table public.products add column if not exists variants jsonb not null default '[]'::jsonb;

create index if not exists idx_products_barcode on public.products (barcode);
create index if not exists idx_products_name on public.products (lower(name));

-- 5. Product Confidential Pricing (Strictly OWNER-ONLY via RLS)
-- Separating cost & floor price guarantees EMPLOYEES can never read them
-- even if they query Supabase directly.
create table if not exists public.product_costs (
  product_id uuid primary key references public.products(id) on delete cascade,
  original_price numeric(12,2) not null check (original_price >= 0),
  minimum_price numeric(12,2) not null check (minimum_price >= 0),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 6. Receipts
create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  receipt_number integer not null unique,
  client_name text not null default 'Walk-in Client',
  client_phone text not null default '',
  employee_id uuid references public.profiles(id) on delete set null,
  employee_name text not null,
  subtotal numeric(12,2) not null check (subtotal >= 0),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  tax_amount numeric(12,2) not null default 0 check (tax_amount >= 0),
  total_amount numeric(12,2) not null check (total_amount >= 0),
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.receipts add column if not exists client_phone text not null default '';

create index if not exists idx_receipts_created_at on public.receipts (created_at desc);

-- 7. Receipt Line Items (Immutable price snapshots for traceability)
create table if not exists public.receipt_items (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.receipts(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  barcode text not null,
  name text not null,
  category text not null default 'Clothing',
  size text not null,
  quantity integer not null check (quantity > 0),
  sold_price numeric(12,2) not null check (sold_price >= 0),
  snapshot_taxed_price numeric(12,2) not null check (snapshot_taxed_price >= 0)
);

-- Confidential Snapshot Columns (Strictly OWNER-ONLY via RLS)
create table if not exists public.receipt_item_snapshots (
  receipt_item_id uuid primary key references public.receipt_items(id) on delete cascade,
  snapshot_original_price numeric(12,2) not null check (snapshot_original_price >= 0),
  snapshot_minimum_price numeric(12,2) not null check (snapshot_minimum_price >= 0),
  sold_price numeric(12,2) not null check (sold_price >= 0),
  price_tier text generated always as (
    case when sold_price >= snapshot_minimum_price then 'ABOVE_OR_AT_MIN' else 'BELOW_MIN' end
  ) stored
);

-- 8. Parked Sales (Drafts)
create table if not exists public.parked_sales (
  id uuid primary key default gen_random_uuid(),
  client_name text not null default 'Draft Client',
  items_json jsonb not null default '[]'::jsonb,
  discount numeric(12,2) not null default 0,
  promo numeric(12,2) not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  parked_at timestamptz not null default timezone('utc', now())
);

-- 9. Stock Holds: Advanced Goods & Out-of-Shop (Unpaid) Goods
-- Does NOT decrement products.stock_quantity while ACTIVE; signals reserved/out units.
create table if not exists public.stock_holds (
  id uuid primary key default gen_random_uuid(),
  hold_type text not null check (hold_type in ('ADVANCED', 'OUT_OF_SHOP')),
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'COMPLETED', 'RETURNED')),
  product_id uuid not null references public.products(id) on delete cascade,
  barcode text not null,
  product_name text not null,
  product_size text not null,
  quantity integer not null check (quantity > 0),
  unit_price numeric(12,2) not null default 0 check (unit_price >= 0),
  advance_paid numeric(12,2) not null default 0 check (advance_paid >= 0),
  payments jsonb not null default '[]'::jsonb,
  client_name text not null,
  client_phone text not null,
  notes text not null default '',
  employee_id uuid references public.profiles(id) on delete set null,
  employee_name text not null,
  receipt_id uuid references public.receipts(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  resolved_at timestamptz
);

create index if not exists idx_stock_holds_active on public.stock_holds (hold_type, status);

alter table public.stock_holds add column if not exists payments jsonb not null default '[]'::jsonb;

-- =========================================================================
-- ROW-LEVEL SECURITY (RLS)
-- =========================================================================
alter table public.profiles enable row level security;
alter table public.shop_settings enable row level security;
alter table public.products enable row level security;
alter table public.product_costs enable row level security;
alter table public.receipts enable row level security;
alter table public.receipt_items enable row level security;
alter table public.receipt_item_snapshots enable row level security;
alter table public.parked_sales enable row level security;
alter table public.stock_holds enable row level security;

-- Profiles policies
create policy "Users can view own profile" on public.profiles
  for select using (id = auth.uid() or public.is_owner());
create policy "Owner manages profiles" on public.profiles
  for all using (public.is_owner()) with check (public.is_owner());

-- Shop settings policies
create policy "Authenticated users read settings" on public.shop_settings
  for select using (auth.uid() is not null);
create policy "Owner updates settings" on public.shop_settings
  for all using (public.is_owner()) with check (public.is_owner());

-- Products policies
create policy "Authenticated users view products" on public.products
  for select using (auth.uid() is not null);
create policy "Owner manages products" on public.products
  for all using (public.is_owner()) with check (public.is_owner());

-- Confidential product_costs policies (OWNER ONLY)
create policy "Owner only product_costs" on public.product_costs
  for all using (public.is_owner()) with check (public.is_owner());

-- Receipts & items policies
create policy "Authenticated users read receipts" on public.receipts
  for select using (auth.uid() is not null);
create policy "Authenticated users read receipt_items" on public.receipt_items
  for select using (auth.uid() is not null);

-- Confidential receipt_item_snapshots policies (OWNER ONLY)
create policy "Owner only receipt_item_snapshots" on public.receipt_item_snapshots
  for all using (public.is_owner()) with check (public.is_owner());

-- Parked sales policies
create policy "Authenticated users manage parked_sales" on public.parked_sales
  for all using (auth.uid() is not null) with check (auth.uid() is not null);

-- Stock holds policies (Accessible to both Owner and Employee)
create policy "Authenticated users manage stock_holds" on public.stock_holds
  for all using (auth.uid() is not null) with check (auth.uid() is not null);

-- =========================================================================
-- ATOMIC CHECKOUT RPC (Server-side Stock Decrement & Price Snapshotting)
-- =========================================================================
create or replace function public.finalize_sale(
  p_client_name text,
  p_discount numeric,
  p_promo numeric,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_employee_id uuid := auth.uid();
  v_employee_name text;
  v_tax_rate numeric;
  v_rcp_num integer;
  v_receipt_id uuid;
  v_subtotal numeric(12,2) := 0;
  v_after_discounts numeric(12,2);
  v_tax_amount numeric(12,2);
  v_total numeric(12,2);
  v_item jsonb;
  v_prod public.products%rowtype;
  v_cost public.product_costs%rowtype;
  v_qty integer;
  v_sold_price numeric(12,2);
  v_item_id uuid;
begin
  if v_employee_id is null then
    raise exception 'Unauthorized';
  end if;

  select name into v_employee_name from public.profiles where id = v_employee_id;
  if v_employee_name is null then
    v_employee_name := 'Shop Staff';
  end if;

  -- Lock settings row for sequential receipt number
  select tax_rate, next_receipt_number
  into v_tax_rate, v_rcp_num
  from public.shop_settings
  where id = 1
  for update;

  update public.shop_settings
  set next_receipt_number = v_rcp_num + 1, updated_at = timezone('utc', now())
  where id = 1;

  -- Calculate subtotal and validate stock atomically
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    v_sold_price := greatest(0, (v_item->>'soldPrice')::numeric(12,2));

    select * into v_prod
    from public.products
    where id = (v_item->>'productId')::uuid and is_archived = false
    for update;

    if not found then
      raise exception 'Product not found';
    end if;

    if v_prod.stock_quantity < v_qty then
      raise exception 'Insufficient stock for % (available: %)', v_prod.name, v_prod.stock_quantity;
    end if;

    v_subtotal := v_subtotal + (v_sold_price * v_qty);
  end loop;

  v_after_discounts := greatest(0, v_subtotal - coalesce(p_discount, 0) - coalesce(p_promo, 0));
  v_tax_amount := round(v_after_discounts * (coalesce(v_tax_rate, 0) / 100.0), 2);
  v_total := v_after_discounts + v_tax_amount;

  insert into public.receipts (
    receipt_number, client_name, employee_id, employee_name,
    subtotal, discount, tax_amount, total_amount
  ) values (
    v_rcp_num, coalesce(nullif(trim(p_client_name), ''), 'Walk-in Client'),
    v_employee_id, v_employee_name,
    v_subtotal, coalesce(p_discount, 0) + coalesce(p_promo, 0), v_tax_amount, v_total
  ) returning id into v_receipt_id;

  -- Deduct stock and snapshot pricing
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    v_sold_price := greatest(0, (v_item->>'soldPrice')::numeric(12,2));

    select * into v_prod from public.products where id = (v_item->>'productId')::uuid;
    select * into v_cost from public.product_costs where product_id = v_prod.id;

    update public.products
    set stock_quantity = stock_quantity - v_qty,
        updated_at = timezone('utc', now())
    where id = v_prod.id;

    insert into public.receipt_items (
      receipt_id, product_id, barcode, name, category, size,
      quantity, sold_price, snapshot_taxed_price
    ) values (
      v_receipt_id, v_prod.id, v_prod.barcode, v_prod.name, v_prod.category, v_prod.size,
      v_qty, v_sold_price, v_prod.taxed_price
    ) returning id into v_item_id;

    insert into public.receipt_item_snapshots (
      receipt_item_id, snapshot_original_price, snapshot_minimum_price, sold_price
    ) values (
      v_item_id, coalesce(v_cost.original_price, 0), coalesce(v_cost.minimum_price, 0), v_sold_price
    );
  end loop;

  return v_receipt_id;
end;
$$;

-- Storage Bucket Setup (run once in Supabase Dashboard -> Storage):
-- Create a public or signed bucket named 'product-images'.

-- =========================================================================
-- REALTIME PUBLICATION (Live DOM Sync Across Devices)
-- =========================================================================
do $$ begin
  alter publication supabase_realtime add table public.products;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.receipts;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.parked_sales;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.shop_settings;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.profiles;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.stock_holds;
exception when duplicate_object then null; end $$;
