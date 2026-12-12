create table if not exists public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  role text not null default 'seller' check (role in ('seller', 'owner')),
  status text not null default 'active' check (status in ('active', 'suspended', 'banned')),
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  category text not null,
  price numeric(12, 2) not null check (price > 0),
  currency text not null default 'NGN' check (currency in ('NGN', 'USD')),
  quantity integer not null default 1 check (quantity >= 0),
  image text not null default '',
  seller_id uuid not null references public.users (id) on delete cascade,
  seller_name text not null,
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null check (char_length(customer_name) between 1 and 80),
  phone text not null check (char_length(phone) between 6 and 30),
  product_id text not null,
  product_name text not null check (char_length(product_name) between 1 and 100),
  price numeric(12, 2) not null check (price >= 0),
  currency text not null check (currency in ('NGN', 'USD')),
  quantity integer not null check (quantity between 1 and 50),
  status text not null default 'Pending' check (status in ('Pending', 'Confirmed', 'Completed', 'Cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create or replace function public.is_marketplace_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.users
    where id = (select auth.uid())
      and role = 'owner'
      and status = 'active'
  );
$$;

create or replace function public.create_marketplace_seller()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, email, full_name, role, status)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    'seller',
    'active'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_marketplace_auth_user_created on auth.users;
create trigger on_marketplace_auth_user_created
  after insert on auth.users
  for each row execute function public.create_marketplace_seller();

alter table public.users enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;

grant usage on schema public to anon, authenticated;

drop policy if exists "Users read own or owner-visible profiles" on public.users;
create policy "Users read own or owner-visible profiles"
  on public.users for select to authenticated
  using (id = (select auth.uid()) or (select public.is_marketplace_owner()));

drop policy if exists "Owner updates profiles" on public.users;
create policy "Owner updates profiles"
  on public.users for update to authenticated
  using ((select public.is_marketplace_owner()))
  with check ((select public.is_marketplace_owner()));

drop policy if exists "Public reads active products" on public.products;
create policy "Public reads active products"
  on public.products for select to anon, authenticated
  using (
    status = 'active'
    or seller_id = (select auth.uid())
    or (select public.is_marketplace_owner())
  );

drop policy if exists "Sellers create their own products" on public.products;
create policy "Sellers create their own products"
  on public.products for insert to authenticated
  with check (
    seller_id = (select auth.uid())
    and status = 'active'
  );

drop policy if exists "Sellers or owner update products" on public.products;
create policy "Sellers or owner update products"
  on public.products for update to authenticated
  using (
    seller_id = (select auth.uid())
    or (select public.is_marketplace_owner())
  )
  with check (
    seller_id = (select auth.uid())
    or (select public.is_marketplace_owner())
  );

drop policy if exists "Sellers or owner delete products" on public.products;
create policy "Sellers or owner delete products"
  on public.products for delete to authenticated
  using (
    seller_id = (select auth.uid())
    or (select public.is_marketplace_owner())
  );

drop policy if exists "Customers submit order enquiries" on public.orders;
create policy "Customers submit order enquiries"
  on public.orders for insert to anon, authenticated
  with check (status = 'Pending');

drop policy if exists "Owner reads order enquiries" on public.orders;
create policy "Owner reads order enquiries"
  on public.orders for select to authenticated
  using ((select public.is_marketplace_owner()));

drop policy if exists "Owner updates order enquiries" on public.orders;
create policy "Owner updates order enquiries"
  on public.orders for update to authenticated
  using ((select public.is_marketplace_owner()))
  with check ((select public.is_marketplace_owner()));

drop policy if exists "Owner deletes order enquiries" on public.orders;
create policy "Owner deletes order enquiries"
  on public.orders for delete to authenticated
  using ((select public.is_marketplace_owner()));

grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;
grant select, update on public.users to authenticated;
grant insert on public.orders to anon, authenticated;
grant select, update, delete on public.orders to authenticated;

-- After creating the owner in Supabase Auth, promote that account from the SQL Editor:
-- update public.users set role = 'owner' where email = 'smitadexowner@gmail.com';
