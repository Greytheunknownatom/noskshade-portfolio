-- Update 22: Opportunities (beginner software engineering roles) and wider job reach.
-- Run once in Supabase → SQL Editor → New query → paste → Run, BEFORE the code that goes with it goes live
-- (the new search saves a `track` on each job, so the column has to exist first). Safe to run again.
--
-- LEARN: Opportunities share the jobs table with your design jobs; `track` says which list a row is in
-- ('design' or 'learn'). Only the search sets it. Your admin login can't move a job between lists: `track` is
-- left out of the columns your login may update, so a changed request is refused by the database itself.

-- 1. Which list a job belongs to -----------------------------------------------------------------------
alter table public.ap_jobs add column if not exists track text not null default 'design';
do $$ begin
  alter table public.ap_jobs add constraint ap_jobs_track_valid check (track in ('design', 'learn'));
exception when duplicate_object then null; end $$;
create index if not exists ap_jobs_track_idx on public.ap_jobs(track, status);

-- 2. Your admin login may still edit these columns (unchanged list; `track` is not in it) ----------------------
revoke update on public.ap_jobs from anon, authenticated;
grant update (title, company, match, source, description, subject, cover, notes, history, status, form_answers) on public.ap_jobs to authenticated;
grant select, insert, update, delete on public.ap_jobs to service_role;

-- 3. Settings: We Work Remotely now asks for a paid plan to apply to more than a few jobs, so it is switched off,
--    and graphic / motion roles are switched off (you said you don't apply for them). You can turn either back on
--    in Settings → Jobs. Only these two keys change; everything else in your settings stays as it is.
update public.ap_settings
set data = jsonb_set(jsonb_set(coalesce(data, '{}'::jsonb), '{boards,wwr}', 'false'::jsonb, true), '{roles,visual}', 'false'::jsonb, true)
where id = 1 and data ? 'boards';
