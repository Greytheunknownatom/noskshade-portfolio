-- Update 18: private pitch links for clients, and read access for the scheduled runs.
-- Run once in Supabase → SQL Editor → New query → paste → Run. Safe to run again, and safe to run before the
-- code that uses it is live (the old code ignores the new columns).
--
-- LEARN: each client can get a private link like /p/Xy3k...  The 32-character code is made by the server,
-- never typed or sent from the browser, and the page shows only while the link is switched on.
-- Two walls stop anyone else from making or changing a link:
--   1. Your admin login is NOT granted these two columns (the column list below leaves them out).
--   2. A trigger refuses any change to them unless it comes from the server key.

alter table public.ap_leads add column if not exists pitch_token text;
alter table public.ap_leads add column if not exists pitch_on boolean not null default false;
create unique index if not exists ap_leads_pitch_token_key on public.ap_leads (pitch_token) where pitch_token is not null;
do $$ begin
  alter table public.ap_leads add constraint ap_leads_pitch_token_shape check (pitch_token is null or pitch_token ~ '^[A-Za-z0-9_-]{32}$');
exception when duplicate_object then null; end $$;

create or replace function public.ap_guard_pitch_fields() returns trigger language plpgsql set search_path = public as $$
declare trusted boolean := current_user in ('service_role', 'postgres', 'supabase_admin');
begin
  if not trusted then
    if tg_op = 'INSERT' then
      new.pitch_token := null; new.pitch_on := false;
    elsif new.pitch_token is distinct from old.pitch_token or new.pitch_on is distinct from old.pitch_on then
      raise exception 'Only the server can change pitch links' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists ap_leads_pitch_guard on public.ap_leads;
create trigger ap_leads_pitch_guard before insert or update on public.ap_leads for each row execute function public.ap_guard_pitch_fields();

-- Same list as update 16: pitch_token and pitch_on are left out on purpose.
revoke update on public.ap_leads from anon, authenticated;
grant update (name, kind, fit, signal, source, status, why, approach, msg, art, follow, fmt, chan, notes, history, case_study_slug) on public.ap_leads to authenticated;

-- Part 2: the scheduled runs (3 a day) and the pitch pages use the server key. It could reach the Autopilot
-- tables but not your site's own content, so each run failed with "permission denied" on case_studies.
-- LEARN: the server key gets READ access only to these three tables: never insert, update or delete.
--   posts and case_studies: what Autopilot drafts posts and one-pagers about.
--   enquiries: briefs sent from your Services page, so a run can add them to Clients.
grant select on public.posts, public.case_studies, public.enquiries to service_role;
