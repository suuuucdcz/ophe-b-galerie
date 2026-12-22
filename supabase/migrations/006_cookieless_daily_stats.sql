-- Migration 006: Privacy-first, cookieless daily audience counters (CNIL-exempt, zero PII)

create table public.page_views_daily (
  view_date date not null default (now() at time zone 'Europe/Paris')::date,
  path text not null check (path ~ '^/[a-z0-9/._-]{0,120}$'),
  referrer_source text not null default 'direct' check (referrer_source in ('direct', 'instagram', 'google', 'social', 'other')),
  device_type text not null default 'desktop' check (device_type in ('mobile', 'desktop')),
  views integer not null default 0 check (views >= 0),
  primary key (view_date, path, referrer_source, device_type)
);

alter table public.page_views_daily enable row level security;

revoke all on public.page_views_daily from public, anon, authenticated;
grant select on public.page_views_daily to authenticated;

create policy page_views_daily_select_admin on public.page_views_daily
  for select to authenticated
  using ((((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'));

create or replace function public.record_page_view(
  p_path text,
  p_referrer_source text,
  p_device_type text
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_path text;
  v_ref text;
  v_dev text;
begin
  v_path := lower(trim(coalesce(p_path, '/')));
  if v_path !~ '^/[a-z0-9/._-]{0,120}$' then
    return;
  end if;

  v_ref := lower(trim(coalesce(p_referrer_source, 'direct')));
  if v_ref not in ('direct', 'instagram', 'google', 'social', 'other') then
    v_ref := 'other';
  end if;

  v_dev := lower(trim(coalesce(p_device_type, 'desktop')));
  if v_dev not in ('mobile', 'desktop') then
    v_dev := 'desktop';
  end if;

  insert into public.page_views_daily (view_date, path, referrer_source, device_type, views)
  values ((now() at time zone 'Europe/Paris')::date, v_path, v_ref, v_dev, 1)
  on conflict (view_date, path, referrer_source, device_type)
  do update set views = public.page_views_daily.views + 1;
end;
$$;

revoke all on function public.record_page_view(text, text, text) from public, anon, authenticated;
grant execute on function public.record_page_view(text, text, text) to service_role;
