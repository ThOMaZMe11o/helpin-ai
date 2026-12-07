create table public.support_requests (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  message text not null check (char_length(btrim(message)) between 1 and 3000),
  response text,
  created_at timestamptz not null default now()
);

create index support_requests_by_user on public.support_requests (user_id, created_at desc);

alter table public.support_requests enable row level security;
revoke all on public.support_requests from public, anon, authenticated;
grant select (id, message, response, created_at), insert (id, message) on public.support_requests to authenticated;

create policy support_requests_select_own
  on public.support_requests for select to authenticated
  using (user_id = (select auth.uid()));

create policy support_requests_insert_own
  on public.support_requests for insert to authenticated
  with check (user_id = (select auth.uid()));
