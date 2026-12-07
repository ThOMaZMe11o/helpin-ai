create table public.billing_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  dev_mode boolean not null,
  initial_plan text not null check (initial_plan in ('standard', 'premium')),
  product_id text not null,
  status text not null default 'pending' check (status in ('pending', 'active', 'ending', 'cancelled', 'expired')),
  checkout_id text unique,
  subscription_id text unique,
  paid_plan text check (paid_plan in ('standard', 'premium')),
  next_plan text check (next_plan in ('standard', 'premium')),
  next_plan_requested_at timestamptz,
  expires_at timestamptz,
  provider_updated_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index billing_one_open_subscription
  on public.billing_subscriptions (user_id, dev_mode)
  where status in ('pending', 'active', 'ending');

alter table public.billing_subscriptions enable row level security;
revoke all on public.billing_subscriptions from public, anon, authenticated;
grant select, insert, update on public.billing_subscriptions to service_role;

-- The billing record and the entitlement visible to the desktop change together.
create function public.apply_billing_subscription(
  bill_id uuid,
  checkout text,
  subscription text,
  new_status text,
  new_plan text,
  end_at timestamptz,
  provider_time timestamptz
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_id uuid;
begin
  update public.billing_subscriptions b
  set status = new_status,
      checkout_id = checkout,
      subscription_id = subscription,
      paid_plan = new_plan,
      expires_at = end_at,
      provider_updated_at = provider_time,
      next_plan = case when new_status = 'active' and b.next_plan is distinct from new_plan then b.next_plan end
  where b.id = bill_id
    and b.status in ('pending', 'active', 'ending')
    and (b.checkout_id is null or b.checkout_id = checkout)
    and (b.subscription_id is null or b.subscription_id = subscription)
    and (b.provider_updated_at is null or b.provider_updated_at < provider_time
      or (b.provider_updated_at = provider_time and b.status = 'active' and new_status in ('ending', 'cancelled'))
      or (b.provider_updated_at = provider_time and b.status = 'ending' and new_status = 'cancelled'))
  returning b.user_id into account_id;

  if account_id is not null then
    update auth.users
    set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object(
      'plan', case when new_status = 'cancelled' then 'free' else new_plan end,
      'plan_expires_at', end_at
    )
    where id = account_id;
  end if;
end;
$$;

revoke all on function public.apply_billing_subscription(uuid, text, text, text, text, timestamptz, timestamptz)
  from public, anon, authenticated;
grant execute on function public.apply_billing_subscription(uuid, text, text, text, text, timestamptz, timestamptz)
  to service_role;
