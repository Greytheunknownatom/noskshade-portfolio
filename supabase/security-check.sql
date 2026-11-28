-- Security check: pretends to be a visitor (and a signed-in non-admin) and tries to sneak in
-- fields they should never set. Everything runs inside a transaction that is rolled back,
-- so nothing is saved. Run any time: Supabase → SQL Editor → New query → paste → Run.
-- Every row should say PASS.
begin;
create temp table _r (n int, test text, outcome text);

do $$
declare ok boolean; c int;
begin
  -- 1. A visitor tries to mark their own brief as "won"
  begin set local role anon; insert into public.enquiries (status, data) values ('won', '{"name":"check"}'); ok := true;
  exception when others then ok := false; end; reset role;
  insert into _r values (1, 'Visitor sets an enquiry status to "won"', case when ok then 'FAIL: allowed' else 'PASS: blocked' end);

  -- 2. A visitor tries to back-date a brief
  begin set local role anon; insert into public.enquiries (created_at, data) values ('2020-01-01', '{"name":"check"}'); ok := true;
  exception when others then ok := false; end; reset role;
  insert into _r values (2, 'Visitor sets the date on an enquiry', case when ok then 'FAIL: allowed' else 'PASS: blocked' end);

  -- 3. A normal brief still goes through
  begin set local role anon; insert into public.enquiries (data) values ('{"name":"check"}'); ok := true;
  exception when others then ok := false; end; reset role;
  insert into _r values (3, 'Visitor sends a normal brief', case when ok then 'PASS: allowed' else 'FAIL: blocked (the Services form would break)' end);

  -- 4. A visitor tries to read everyone's briefs
  begin set local role anon; select count(*) into c from public.enquiries; ok := c > 0;
  exception when others then ok := false; end; reset role;
  insert into _r values (4, 'Visitor reads other people''s enquiries', case when ok then 'FAIL: can read' else 'PASS: blocked' end);

  -- 5. A visitor tries to make themselves an admin
  begin set local role anon; insert into public.admins (user_id) values (gen_random_uuid()); ok := true;
  exception when others then ok := false; end; reset role;
  insert into _r values (5, 'Visitor adds an admin', case when ok then 'FAIL: allowed' else 'PASS: blocked' end);

  -- 6. A signed-in person who is NOT an admin tries the same
  begin set local role authenticated; insert into public.admins (user_id) values (gen_random_uuid()); ok := true;
  exception when others then ok := false; end; reset role;
  insert into _r values (6, 'Signed-in non-admin adds an admin', case when ok then 'FAIL: allowed' else 'PASS: blocked' end);

  -- 7. A signed-in non-admin tries to publish a post
  begin set local role authenticated;
    insert into public.posts (slug, title, excerpt, category, published_at, read_minutes, cover, cover_alt, status)
    values ('security-check', 'x', 'x', 'code', current_date, 1, '', '', 'published'); ok := true;
  exception when others then ok := false; end; reset role;
  insert into _r values (7, 'Signed-in non-admin publishes a post', case when ok then 'FAIL: allowed' else 'PASS: blocked' end);

  -- 8. A visitor tries to change your prices
  begin set local role anon; update public.settings set value = '{}' where key = 'services'; get diagnostics c = row_count; ok := c > 0;
  exception when others then ok := false; end; reset role;
  insert into _r values (8, 'Visitor changes your prices', case when ok then 'FAIL: allowed' else 'PASS: blocked' end);

  -- 9. A visitor tries to fake visit numbers with a made-up date
  if to_regclass('public.page_views') is not null then
    begin set local role anon; insert into public.page_views (path, created_at) values ('/', '2020-01-01'); ok := true;
    exception when others then ok := false; end; reset role;
    insert into _r values (9, 'Visitor back-dates a page view', case when ok then 'FAIL: allowed' else 'PASS: blocked' end);
  end if;
end $$;

select n as "#", test as "What was tried", outcome as "Result" from _r order by n;
rollback;
