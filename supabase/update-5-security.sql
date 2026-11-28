-- Update 5: lock down what the public can write (stops "mass assignment").
-- The site's public key is visible in every browser, so anyone can call the database directly.
-- These rules make sure that even then, they can only fill in the fields they're meant to.
-- Run once in Supabase → SQL Editor → New query → paste → Run. Safe to run again.

-- 1. Enquiries: the public may send the brief itself (the "data" column) and nothing else.
--    They can't set status ("won"), the date, or the id. The database fills those in.
revoke insert on public.enquiries from anon, authenticated;
grant insert (data) on public.enquiries to anon, authenticated;
drop policy if exists "public sends enquiries" on public.enquiries;
create policy "public sends enquiries" on public.enquiries for insert
  with check (status = 'new' and jsonb_typeof(data) = 'object' and pg_column_size(data) < 20000);

-- 2. Visits: only the five fields the tracker sends. The time is always the database's own clock.
do $$ begin
  if to_regclass('public.page_views') is not null then
    revoke insert on public.page_views from anon, authenticated;
    grant insert (path, ref, device, country, sid) on public.page_views to anon, authenticated;
  end if;
end $$;

-- 3. Admin rights are never set through the API. Only you, in this SQL Editor, can add an admin.
revoke insert, update, delete on public.admins from anon, authenticated;

-- 4. Content tables: the public can read, never write. Signed-in non-admins are still blocked by
--    the row rules (is_admin()), but we also take the write grant away from the public role entirely.
revoke insert, update, delete on public.posts, public.case_studies, public.settings from anon;
