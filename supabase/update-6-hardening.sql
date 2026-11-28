-- Update 6: rate limits and data deletion. Run once in Supabase → SQL Editor. Safe to run again.

-- 1. Rate limits, enforced by the database itself so nobody can skip them.
--    Briefs: at most 10 in any 10 minutes for the whole site, and the same email only once a minute.
create or replace function public.limit_enquiries() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from enquiries where created_at > now() - interval '10 minutes') >= 10 then
    raise exception 'Too many briefs right now. Please try again in a few minutes.' using errcode = 'P0001';
  end if;
  if new.data ? 'email' and exists (select 1 from enquiries where created_at > now() - interval '1 minute' and data->>'email' = new.data->>'email') then
    raise exception 'This brief was already received.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists enquiries_rate_limit on public.enquiries;
create trigger enquiries_rate_limit before insert on public.enquiries for each row execute function public.limit_enquiries();

--    Visits: at most 60 a minute from one browser tab, 1,000 a minute for the whole site.
do $$ begin
  if to_regclass('public.page_views') is not null then
    create or replace function public.limit_page_views() returns trigger language plpgsql security definer set search_path = public as $f$
    begin
      if new.sid is not null and (select count(*) from page_views where sid = new.sid and created_at > now() - interval '1 minute') >= 60 then return null; end if;
      if (select count(*) from page_views where created_at > now() - interval '1 minute') >= 1000 then return null; end if;
      return new;
    end $f$;
    drop trigger if exists page_views_rate_limit on public.page_views;
    create trigger page_views_rate_limit before insert on public.page_views for each row execute function public.limit_page_views();
    create index if not exists page_views_sid_time on public.page_views (sid, created_at desc);
  end if;
end $$;

-- 2. Let the admin permanently delete an enquiry (for "please delete my data" requests).
drop policy if exists "admins delete enquiries" on public.enquiries;
create policy "admins delete enquiries" on public.enquiries for delete using (public.is_admin());
grant delete on public.enquiries to authenticated;
