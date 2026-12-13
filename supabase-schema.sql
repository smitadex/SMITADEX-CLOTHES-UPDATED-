create table if not exists public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  role text not null default 'user' check (role in ('user', 'seller', 'owner')),
  whatsapp_number text not null default '',
  status text not null default 'active' check (status in ('active', 'suspended', 'banned')),
  created_at timestamptz not null default now()
);

alter table public.users add column if not exists whatsapp_number text not null default '';
alter table public.users drop constraint if exists users_role_check;
alter table public.users add constraint users_role_check check (role in ('user', 'seller', 'owner'));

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
  seller_whatsapp text not null default '',
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now()
);

alter table public.products add column if not exists seller_whatsapp text not null default '';

create table if not exists public.ads (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  description text not null default '',
  image text not null,
  owner_id uuid not null references public.users (id) on delete cascade,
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
  if new.raw_user_meta_data ->> 'role' = 'seller'
    and char_length(coalesce(new.raw_user_meta_data ->> 'whatsapp_number', '')) not between 6 and 30 then
    raise exception 'Seller accounts require a WhatsApp number.';
  end if;

  insert into public.users (id, email, full_name, role, status, whatsapp_number)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    case when new.raw_user_meta_data ->> 'role' = 'seller' then 'seller' else 'user' end,
    'active',
    coalesce(new.raw_user_meta_data ->> 'whatsapp_number', '')
  )
  on conflict (id) do update
  set full_name = excluded.full_name,
      whatsapp_number = excluded.whatsapp_number;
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
alter table public.ads enable row level security;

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

drop policy if exists "Users update own contact details" on public.users;
create policy "Users update own contact details"
  on public.users for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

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
    and char_length(seller_whatsapp) between 6 and 30
    and exists (
      select 1 from public.users
      where id = (select auth.uid())
        and role in ('seller', 'owner')
        and status = 'active'
    )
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
grant select on public.users to authenticated;
revoke update on public.users from authenticated;
grant update (whatsapp_number, full_name) on public.users to authenticated;
grant insert on public.orders to anon, authenticated;
grant select, update, delete on public.orders to authenticated;
grant select on public.ads to anon, authenticated;
grant insert, delete on public.ads to authenticated;

drop policy if exists "Public reads active marketplace ads" on public.ads;
create policy "Public reads active marketplace ads"
  on public.ads for select to anon, authenticated
  using (status = 'active' or (select public.is_marketplace_owner()));

drop policy if exists "Owner publishes marketplace ads" on public.ads;
create policy "Owner publishes marketplace ads"
  on public.ads for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and (select public.is_marketplace_owner())
    and status = 'active'
  );

drop policy if exists "Owner removes marketplace ads" on public.ads;
create policy "Owner removes marketplace ads"
  on public.ads for delete to authenticated
  using ((select public.is_marketplace_owner()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'products',
  'products',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Sellers upload product images" on storage.objects;
create policy "Sellers upload product images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'products'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- After creating the owner in Supabase Auth, promote that account from the SQL Editor:
-- update public.users set role = 'owner' where email = 'smitadexowner@gmail.com';
