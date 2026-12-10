-- Update 8: clean up warnings from Supabase's Security Advisor. Run once in SQL Editor. Safe to run again.
-- Nothing here changes what your site does; it only removes doors nobody should be using.

-- 1. The rate-limit functions only run automatically when a brief or visit is saved.
--    Nobody needs to call them directly through the API, so take that away. The limits keep working.
revoke execute on function public.limit_enquiries() from public, anon, authenticated;
do $$ begin
  if to_regprocedure('public.limit_page_views()') is not null then
    revoke execute on function public.limit_page_views() from public, anon, authenticated;
  end if;
end $$;

-- 2. Supabase's automatic "turn on row-level security for new tables" helper: it runs by itself
--    when a table is created. It should not be callable from the API either.
do $$ begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;

-- 3. Visit stats: only signed-in users may call it (and it already refuses anyone who isn't an admin).
do $$ begin
  if to_regprocedure('public.visit_stats(integer)') is not null then
    revoke execute on function public.visit_stats(integer) from public, anon;
  end if;
end $$;

-- 4. The keep-awake ping: fix its search path so it can't be tricked into using a look-alike object.
do $$ begin
  if to_regprocedure('public.ping()') is not null then
    alter function public.ping() set search_path = '';
  end if;
end $$;

-- Left as it is on purpose: public.is_admin(). Every row-level security rule calls it to decide
-- "is this person the admin?", so visitors must be able to run it. It only answers about the
-- person asking, never anyone else.
