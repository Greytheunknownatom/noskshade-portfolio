-- Update 19: step-by-step client outreach (up to 4 short steps per company, each one approved by you).
-- Run once in Supabase → SQL Editor → New query → paste → Run, right after the code that goes with it is live.
-- Safe to run again.
--
-- LEARN: before this, the database allowed exactly ONE cold email per company, ever. Now it allows one email
-- per STEP (1 to 4) per company, and only in order, at least 2 days apart. The daily limit (10 cold a day), the
-- opt-out list and "only the server can send" all stay exactly as they were.

-- 1. The steps on each client
alter table public.ap_leads add column if not exists website text;
alter table public.ap_leads add column if not exists seq_step int not null default 0;
alter table public.ap_leads add column if not exists seq_next_at timestamptz;
alter table public.ap_leads add column if not exists seq_first_at timestamptz;
alter table public.ap_leads add column if not exists seq_stopped text;
alter table public.ap_leads add column if not exists seq_drafts jsonb not null default '{}'::jsonb;
alter table public.ap_leads add column if not exists seq_thread text;
do $$ begin
  alter table public.ap_leads add constraint ap_leads_seq_step_range check (seq_step between 0 and 4);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.ap_leads add constraint ap_leads_website_https check (website is null or website ~ '^https://[a-z0-9.-]+\.[a-z]{2,}(/[^\s]*)?$');
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.ap_leads add constraint ap_leads_seq_drafts_object check (jsonb_typeof(seq_drafts) = 'object' and pg_column_size(seq_drafts) < 20000);
exception when duplicate_object then null; end $$;

-- Which step a client is on, when the next is due and which Gmail thread it's in: set by the server only.
create or replace function public.ap_guard_seq_fields() returns trigger language plpgsql set search_path = public as $$
declare trusted boolean := current_user in ('service_role', 'postgres', 'supabase_admin');
begin
  if not trusted then
    if tg_op = 'INSERT' then
      new.seq_step := 0; new.seq_next_at := null; new.seq_first_at := null; new.seq_thread := null;
    elsif new.seq_step is distinct from old.seq_step or new.seq_next_at is distinct from old.seq_next_at
       or new.seq_first_at is distinct from old.seq_first_at or new.seq_thread is distinct from old.seq_thread then
      raise exception 'Only the server can move a client to the next step' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists ap_leads_seq_guard on public.ap_leads;
create trigger ap_leads_seq_guard before insert or update on public.ap_leads for each row execute function public.ap_guard_seq_fields();

-- Your admin login may edit the drafts, the website and stop the steps; nothing else new.
revoke update on public.ap_leads from anon, authenticated;
grant update (name, kind, fit, signal, source, status, why, approach, msg, art, follow, fmt, chan, notes, history, case_study_slug, website, seq_drafts, seq_stopped) on public.ap_leads to authenticated;

-- 2. The send log: one cold email per step per company, in order, 2 days apart
alter table public.ap_sends add column if not exists step int not null default 1;
do $$ begin
  alter table public.ap_sends add constraint ap_sends_step_range check (step between 1 and 4);
exception when duplicate_object then null; end $$;
drop index if exists public.ap_sends_one_cold_per_company;
create unique index if not exists ap_sends_one_cold_per_company_step on public.ap_sends(company_key, step) where kind = 'cold';

create or replace function public.ap_check_send() returns trigger language plpgsql set search_path = public as $$
declare n int; cap int; prev timestamptz;
begin
  new.created_at := now();
  new.to_email := lower(trim(new.to_email));
  new.company_key := lower(trim(new.company_key));
  cap := case new.kind when 'job' then 20 when 'reply' then 20 else 10 end;
  select count(*) into n from public.ap_sends where kind = new.kind and created_at > now() - interval '24 hours';
  if n >= cap then raise exception 'Daily limit reached: % % emails in the last 24 hours', cap, new.kind using errcode = 'P0001'; end if;
  if exists (select 1 from public.ap_suppression s
             where lower(s.email) = new.to_email or (s.domain is not null and lower(s.domain) = new.company_key)) then
    raise exception 'This address opted out, so it is never emailed' using errcode = 'P0001';
  end if;
  if new.kind = 'cold' then
    if new.step > 1 then
      select max(created_at) into prev from public.ap_sends where kind = 'cold' and company_key = new.company_key and step = new.step - 1;
      if prev is null then raise exception 'Step % can only go after step %', new.step, new.step - 1 using errcode = 'P0001'; end if;
      if prev > now() - interval '2 days' then raise exception 'The next step can go 2 days after the last one' using errcode = 'P0001'; end if;
    end if;
  else
    new.step := 1;
  end if;
  return new;
end $$;
