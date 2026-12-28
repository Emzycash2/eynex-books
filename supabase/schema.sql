-- EYNEX BOOKS database. Supabase → SQL Editor → paste all of this → Run. Safe to run again.

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text not null,
  display_name text,
  role text not null default 'reader' check (role in ('reader','admin')),
  terms_accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.books (
  id text primary key,
  title text not null,
  author text default '', category text default '', description text default '',
  status text not null default 'draft' check (status in ('draft','published')),
  featured boolean not null default false,
  cover text,
  chapters jsonb not null default '[]',
  views integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  require_login boolean not null default false,
  announcement text not null default ''
);
insert into public.settings (id) values (1) on conflict do nothing;
create table if not exists public.shelf (
  user_id uuid not null references auth.users on delete cascade,
  book_id text not null references public.books on delete cascade,
  chapter_id text, page int not null default 0, favourite boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, book_id)
);
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) <= 80),
  email text not null check (char_length(email) <= 120),
  reason text not null check (char_length(reason) <= 60),
  book text check (char_length(book) <= 200),
  message text not null check (char_length(message) <= 3000),
  status text not null default 'open' check (status in ('open','resolved')),
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') $$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, display_name, terms_accepted_at)
  values (new.id, new.email, left(new.raw_user_meta_data->>'display_name', 60),
          case when new.raw_user_meta_data ? 'accepted_terms' then now() end)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.set_role(target uuid, new_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() or target = auth.uid() then raise exception 'Not allowed'; end if;
  update public.profiles set role = new_role where id = target;
end $$;

create or replace function public.count_view(book text) returns void
language sql security definer set search_path = '' as
$$ update public.books set views = views + 1 where id = book and status = 'published' and deleted_at is null $$;

create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Row level security: these rules are what really protect the data.
alter table public.profiles enable row level security;
alter table public.books    enable row level security;
alter table public.settings enable row level security;
alter table public.shelf    enable row level security;
alter table public.reports  enable row level security;

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select using (id = auth.uid() or public.is_admin());
drop policy if exists profiles_rename on public.profiles;
create policy profiles_rename on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (display_name) on public.profiles to authenticated;   -- nobody can make themselves admin

drop policy if exists books_read on public.books;
create policy books_read on public.books for select using (
  public.is_admin() or (
    status = 'published' and deleted_at is null
    and (auth.uid() is not null or not (select require_login from public.settings where id = 1))
  ));
drop policy if exists books_admin on public.books;
create policy books_admin on public.books for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists settings_read on public.settings;
create policy settings_read on public.settings for select using (true);
drop policy if exists settings_admin on public.settings;
create policy settings_admin on public.settings for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists shelf_own on public.shelf;
create policy shelf_own on public.shelf for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists reports_send on public.reports;
create policy reports_send on public.reports for insert with check (status = 'open');
drop policy if exists reports_admin_read on public.reports;
create policy reports_admin_read on public.reports for select using (public.is_admin());
drop policy if exists reports_admin_update on public.reports;
create policy reports_admin_update on public.reports for update using (public.is_admin()) with check (public.is_admin());

-- Picture storage. Files are readable by anyone who has the exact link; only admins can add or remove.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('books', 'books', true, 8388608, array['image/jpeg','image/png','image/webp','image/gif','image/bmp'])
on conflict (id) do nothing;
drop policy if exists books_files_admin on storage.objects;
create policy books_files_admin on storage.objects for all
using (bucket_id = 'books' and public.is_admin()) with check (bucket_id = 'books' and public.is_admin());

-- AFTER you sign up on the site, make yourself admin by running this one line on its own:
-- update public.profiles set role = 'admin' where email = 'eynexventures@gmail.com';
