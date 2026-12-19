-- Update 17: jobs and clients kept apart, contract roles labelled.
-- Run once in Supabase → SQL Editor → New query → paste → Run, right after the code that goes with it is live. Safe to run again.
--
-- LEARN: "Contract or freelance role" leads were job openings sitting under Clients. They move to Jobs
-- (labelled Contract) and leave Clients, so a client is always someone who might hire you for a project.

alter table public.ap_jobs add column if not exists job_type text not null default '' check (job_type in ('', 'contract'));

insert into public.ap_jobs (title, company, match, source_url, source, description, apply_method, apply_email, apply_url, job_type, history)
select
  case when position(' · ' in l.name) > 0 then substr(l.name, position(' · ' in l.name) + 3) else l.name end,
  case when position(' · ' in l.name) > 0 and split_part(l.name, ' · ', 1) <> 'A company' then split_part(l.name, ' · ', 1) else '' end,
  coalesce(l.fit, 70), l.source_url, l.source, l.signal,
  case when l.contact ~* '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' then 'email' else 'form' end,
  nullif(l.contact, ''), l.source_url, 'contract',
  jsonb_build_array(jsonb_build_object('at', now(), 'text', 'Moved here from Clients: it is a contract job opening'))
from public.ap_leads l
where l.kind = 'Contract or freelance role' and l.source_url like 'https://%'
on conflict (source_url) do update set job_type = 'contract';

delete from public.ap_leads where kind = 'Contract or freelance role';

update public.ap_jobs set job_type = 'contract'
  where job_type = '' and (title ~* '\m(contract|contractor|freelance|freelancer|part[- ]time)\M' or split_part(description, E'\n', 1) ~* '\m(contract|freelance|part[- ]time)\M');
