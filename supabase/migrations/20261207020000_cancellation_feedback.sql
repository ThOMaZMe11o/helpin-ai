alter table public.billing_subscriptions
  add column cancellation_reason text check (
    cancellation_reason in ('price', 'low_usage', 'missing_features', 'technical_issues', 'other')
  ),
  add column cancellation_details text,
  add constraint billing_cancellation_details_check check (
    case when cancellation_reason = 'other'
      then cancellation_details is not null and char_length(btrim(cancellation_details)) >= 10
      else cancellation_details is null
    end
  );
