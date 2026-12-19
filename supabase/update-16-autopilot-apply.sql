-- Update 16: Autopilot sends job applications and client pitches.
-- Run once in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
--
-- LEARN (sending safely): sending an email in your name can't be undone, so the database itself guards it:
--  * Only the server (service role) can mark something as sent. Your browser and your admin login can't.
--  * Every email sent is written to ap_sends first. A trigger there refuses the send when a daily limit
--    is reached, when the address opted out, or when a company already got a cold pitch.
--  * Your CV lives in a PRIVATE storage bucket: only you (signed in) and the server can read it.

-- 1. New columns -----------------------------------------------------------------------------------
alter table public.ap_jobs
  add column if not exists apply_method text not null default 'form' check (apply_method in ('email', 'form')),
  add column if not exists apply_email text,
  add column if not exists apply_url text,
  add column if not exists form_answers jsonb not null default '[]'::jsonb,
  add column if not exists applied_at timestamptz,
  add column if not exists send_state text not null default 'idle' check (send_state in ('idle', 'sending', 'sent', 'failed')),
  add column if not exists sent_at timestamptz,
  add column if not exists sent_message_id text,
  add column if not exists send_error text;

alter table public.ap_leads
  add column if not exists contact_method text not null default 'manual' check (contact_method in ('email', 'manual')),
  add column if not exists contact_url text,
  add column if not exists case_study_slug text,
  add column if not exists send_state text not null default 'idle' check (send_state in ('idle', 'sending', 'sent', 'failed')),
  add column if not exists sent_at timestamptz,
  add column if not exists sent_message_id text,
  add column if not exists send_error text;

-- Leads you already have: briefs from your Services form can be answered by email; everything else is "reach out yourself".
update public.ap_leads set contact_method = 'email'
  where kind = 'Brief from your site' and contact ~* '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' and contact_method = 'manual';
update public.ap_leads set contact_url = source_url where contact_url is null and source_url like 'https://%';
update public.ap_jobs set apply_url = source_url where apply_url is null and source_url like 'https://%';

-- 2. Opt-out list and send log ---------------------------------------------------------------------
create table if not exists public.ap_suppression (
  id uuid primary key default gen_random_uuid(),
  email text,                    -- one address that asked not to be emailed
  domain text,                   -- or a whole company (never a free-mail domain like gmail.com)
  reason text default '',
  created_at timestamptz not null default now(),
  constraint ap_suppression_something check (email is not null or domain is not null)
);

create table if not exists public.ap_sends (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('job', 'reply', 'cold')),   -- job application, reply to a brief, cold pitch
  ref_id uuid,
  to_email text not null,
  company_key text not null,     -- the company's domain, or the full address for free-mail (gmail.com…)
  created_at timestamptz not null default now()
);
create index if not exists ap_sends_kind_time_idx on public.ap_sends(kind, created_at);
-- One cold pitch per company, ever. (Delete its row here if you really want to pitch them again.)
create unique index if not exists ap_sends_one_cold_per_company on public.ap_sends(company_key) where kind = 'cold';

create or replace function public.ap_check_send() returns trigger language plpgsql security definer set search_path = public as $$
declare n int; cap int;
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
  return new;
end $$;
drop trigger if exists ap_sends_check on public.ap_sends;
create trigger ap_sends_check before insert on public.ap_sends for each row execute function public.ap_check_send();

-- 3. Send fields only the server can set ------------------------------------------------------------
create or replace function public.ap_guard_send_fields() returns trigger language plpgsql set search_path = public as $$
declare trusted boolean := current_user in ('service_role', 'postgres', 'supabase_admin');
begin
  if not trusted then
    if tg_op = 'INSERT' then
      new.send_state := 'idle'; new.sent_at := null; new.sent_message_id := null; new.send_error := null;
    elsif new.send_state is distinct from old.send_state or new.sent_at is distinct from old.sent_at
       or new.sent_message_id is distinct from old.sent_message_id or new.send_error is distinct from old.send_error then
      raise exception 'Only the server can change send fields' using errcode = '42501';
    end if;
  end if;
  if tg_table_name = 'ap_jobs' then
    if tg_op = 'UPDATE' and not trusted and (new.apply_email is distinct from old.apply_email or new.apply_method is distinct from old.apply_method) then
      raise exception 'Only the server can change where an application goes' using errcode = '42501';
    end if;
    -- The applied time is set here, never taken from a request.
    if new.status = 'applied' and (tg_op = 'INSERT' or old.status is distinct from 'applied') then new.applied_at := now();
    elsif tg_op = 'UPDATE' then new.applied_at := old.applied_at;
    else new.applied_at := null; end if;
  else
    if tg_op = 'UPDATE' and not trusted and (new.contact is distinct from old.contact or new.contact_method is distinct from old.contact_method) then
      raise exception 'Only the server can change where a message goes' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists ap_jobs_guard on public.ap_jobs;
create trigger ap_jobs_guard before insert or update on public.ap_jobs for each row execute function public.ap_guard_send_fields();
drop trigger if exists ap_leads_guard on public.ap_leads;
create trigger ap_leads_guard before insert or update on public.ap_leads for each row execute function public.ap_guard_send_fields();

-- 4. Who may do what --------------------------------------------------------------------------------
alter table public.ap_suppression enable row level security;
alter table public.ap_sends enable row level security;
drop policy if exists "admins all" on public.ap_suppression;
create policy "admins all" on public.ap_suppression for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admins read" on public.ap_sends;
create policy "admins read" on public.ap_sends for select using (public.is_admin());

revoke all on public.ap_suppression, public.ap_sends from anon;
grant select, insert, delete on public.ap_suppression to authenticated;
revoke all on public.ap_sends from authenticated;
grant select on public.ap_sends to authenticated;

-- Second wall: your admin login may only edit these columns. Send fields are left out on purpose.
revoke update on public.ap_jobs from anon, authenticated;
grant update (title, company, match, source, description, subject, cover, notes, history, status, form_answers) on public.ap_jobs to authenticated;
revoke update on public.ap_leads from anon, authenticated;
grant update (name, kind, fit, signal, source, status, why, approach, msg, art, follow, fmt, chan, notes, history, case_study_slug) on public.ap_leads to authenticated;

-- The server key (used for sending and for the 3-a-day runs) needs to reach the Autopilot tables.
grant select, insert, update, delete on public.ap_settings, public.ap_logs, public.ap_posts, public.ap_leads, public.ap_jobs,
  public.ap_sources, public.ap_activity, public.ap_suppression, public.ap_sends to service_role;

-- 5. Private CV storage -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('private-docs', 'private-docs', false, 5242880, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['application/pdf'];

drop policy if exists "admins read private docs" on storage.objects;
create policy "admins read private docs" on storage.objects for select using (bucket_id = 'private-docs' and public.is_admin());
drop policy if exists "admins upload private docs" on storage.objects;
create policy "admins upload private docs" on storage.objects for insert with check (bucket_id = 'private-docs' and public.is_admin());
drop policy if exists "admins change private docs" on storage.objects;
create policy "admins change private docs" on storage.objects for update using (bucket_id = 'private-docs' and public.is_admin());
drop policy if exists "admins delete private docs" on storage.objects;
create policy "admins delete private docs" on storage.objects for delete using (bucket_id = 'private-docs' and public.is_admin());
