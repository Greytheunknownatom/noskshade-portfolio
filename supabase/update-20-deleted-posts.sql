-- Update 20: a Deleted section for Autopilot posts. Deleting a post keeps it for 30 days, so you can restore it;
-- you get an email 7 days and 3 days before it goes, then a scheduled run removes it for good.
-- Run once in Supabase → SQL Editor → New query → paste → Run. Safe to run again, and safe before or after the
-- code that goes with it is live (the page simply shows no Deleted posts until this has run).
--
-- LEARN: the time a post was deleted is stamped by the database itself, so nobody can backdate it to make a post
-- disappear early. Which reminders went out is recorded by the server only.

alter table public.ap_posts add column if not exists deleted_at timestamptz;
alter table public.ap_posts add column if not exists delete_reminded int not null default 0;
do $$ begin
  alter table public.ap_posts add constraint ap_posts_delete_reminded_range check (delete_reminded between 0 and 2);
exception when duplicate_object then null; end $$;
create index if not exists ap_posts_deleted_idx on public.ap_posts(deleted_at) where deleted_at is not null;

create or replace function public.ap_guard_post_trash() returns trigger language plpgsql set search_path = public as $$
declare trusted boolean := current_user in ('service_role', 'postgres', 'supabase_admin');
begin
  if tg_op = 'INSERT' then
    if not trusted then new.deleted_at := null; new.delete_reminded := 0; end if;
    return new;
  end if;
  if not trusted and new.delete_reminded is distinct from old.delete_reminded then
    raise exception 'Only the server records deletion reminders' using errcode = '42501';
  end if;
  if new.deleted_at is distinct from old.deleted_at then
    if new.deleted_at is not null then new.deleted_at := now(); end if;  -- always "now": no backdating
    new.delete_reminded := 0;                                              -- deleting again starts the reminders over
  end if;
  return new;
end $$;
drop trigger if exists ap_posts_trash_guard on public.ap_posts;
create trigger ap_posts_trash_guard before insert or update on public.ap_posts for each row execute function public.ap_guard_post_trash();

-- Your admin login may edit, approve, mark posted, delete and restore posts; the reminder record stays server-only.
revoke update on public.ap_posts from anon, authenticated;
grant update (text, notes, status, scheduled_for, published_at, external_url, error, history, deleted_at) on public.ap_posts to authenticated;
grant select, insert, update, delete on public.ap_posts to service_role;
