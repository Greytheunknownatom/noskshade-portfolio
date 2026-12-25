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
  -- 10-18. Autopilot sending (needs update-16). Tests 11-14 sign in as YOUR admin login, to prove that even
  -- an admin session can't fake a send, redirect an application or skip the daily limit; only the server can.
  if to_regclass('public.ap_sends') is not null then
    declare jid uuid; adm text;
    begin
      select id into jid from public.ap_jobs limit 1;
      select email into adm from public.admins limit 1;

      begin set local role authenticated; select count(*) into c from public.ap_sends; ok := c > 0;
      exception when others then ok := false; end; reset role;
      insert into _r values (10, 'Signed-in non-admin reads the send log', case when ok then 'FAIL: can read' else 'PASS: blocked' end);

      if jid is not null and adm is not null then
        perform set_config('request.jwt.claims', json_build_object('email', adm, 'role', 'authenticated')::text, true);

        begin set local role authenticated; update public.ap_jobs set send_state = 'sent' where id = jid; get diagnostics c = row_count; ok := c > 0;
        exception when others then ok := false; end; reset role;
        insert into _r values (11, 'Your admin login marks a job as sent', case when ok then 'FAIL: allowed' else 'PASS: blocked' end);

        begin set local role authenticated; update public.ap_jobs set apply_email = 'attacker@evil.test', apply_method = 'email' where id = jid; get diagnostics c = row_count; ok := c > 0;
        exception when others then ok := false; end; reset role;
        insert into _r values (12, 'Your admin login changes where an application goes', case when ok then 'FAIL: allowed' else 'PASS: blocked' end);

        begin set local role authenticated; insert into public.ap_sends (kind, to_email, company_key) values ('job', 'x@acme.test', 'acme.test'); ok := true;
        exception when others then ok := false; end; reset role;
        insert into _r values (13, 'Your admin login writes a fake send to the log', case when ok then 'FAIL: allowed' else 'PASS: blocked' end);

        begin set local role authenticated; update public.ap_jobs set notes = notes where id = jid; get diagnostics c = row_count; ok := c > 0;
        exception when others then ok := false; end; reset role;
        insert into _r values (14, 'Your admin login still edits a job normally', case when ok then 'PASS: allowed' else 'FAIL: blocked (the Autopilot page would break)' end);

        -- 19-21. Pitch links (needs update-18): only the server makes or switches them.
        if exists (select 1 from information_schema.columns where table_name = 'ap_leads' and column_name = 'pitch_token') then
          declare lid uuid;
          begin
            select id into lid from public.ap_leads limit 1;
            if lid is not null then
              begin set local role authenticated; update public.ap_leads set pitch_token = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', pitch_on = true where id = lid; get diagnostics c = row_count; ok := c > 0;
              exception when others then ok := false; end; reset role;
              insert into _r values (19, 'Your admin login sets its own pitch link', case when ok then 'FAIL: allowed' else 'PASS: blocked' end);

              begin set local role authenticated; insert into public.ap_leads (name, source_url, pitch_token, pitch_on) values ('x', 'test:pitch-19', 'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB', true)
                returning (pitch_token is null and not pitch_on) into ok;
              exception when others then ok := true; end; reset role;
              insert into _r values (20, 'Your admin login adds a client with a pitch link already on', case when ok then 'PASS: ignored or blocked' else 'FAIL: link kept' end);

              begin set local role authenticated; update public.ap_leads set notes = notes, fmt = fmt where id = lid; get diagnostics c = row_count; ok := c > 0;
              exception when others then ok := false; end; reset role;
              insert into _r values (21, 'Your admin login still picks a client''s pitch format', case when ok then 'PASS: allowed' else 'FAIL: blocked (the client page would break)' end);
            end if;
          end;
        end if;

        -- 25-27. Outreach steps (needs update-19): only the server moves a client to the next step.
        if exists (select 1 from information_schema.columns where table_name = 'ap_leads' and column_name = 'seq_step') then
          declare lid2 uuid;
          begin
            select id into lid2 from public.ap_leads limit 1;
            if lid2 is not null then
              begin set local role authenticated; update public.ap_leads set seq_step = 3, seq_next_at = now() where id = lid2; get diagnostics c = row_count; ok := c > 0;
              exception when others then ok := false; end; reset role;
              insert into _r values (25, 'Your admin login skips a client ahead to step 3', case when ok then 'FAIL: allowed' else 'PASS: blocked' end);
              begin set local role authenticated; update public.ap_leads set website = 'http://169.254.169.254/latest' where id = lid2; get diagnostics c = row_count; ok := c > 0;
              exception when others then ok := false; end; reset role;
              insert into _r values (26, 'Your admin login saves a non-https or internal website', case when ok then 'FAIL: allowed' else 'PASS: blocked' end);
              begin set local role authenticated; update public.ap_leads set seq_drafts = seq_drafts, website = website where id = lid2; get diagnostics c = row_count; ok := c > 0;
              exception when others then ok := false; end; reset role;
              insert into _r values (27, 'Your admin login still edits step drafts', case when ok then 'PASS: allowed' else 'FAIL: blocked (the client page would break)' end);
            end if;
          end;
        end if;

        -- 30-32. Deleted posts (needs update-20): no backdating, reminders server-only, delete and restore still work.
        if exists (select 1 from information_schema.columns where table_name = 'ap_posts' and column_name = 'deleted_at') then
          declare pid uuid; t timestamptz;
          begin
            insert into public.ap_posts (platform, text, status) values ('LinkedIn', 'security check', 'pending') returning id into pid;
            begin set local role authenticated; update public.ap_posts set delete_reminded = 2 where id = pid; get diagnostics c = row_count; ok := c > 0;
            exception when others then ok := false; end; reset role;
            insert into _r values (30, 'Your admin login marks deletion reminders as sent', case when ok then 'FAIL: allowed' else 'PASS: blocked' end);
            begin set local role authenticated; update public.ap_posts set deleted_at = now() - interval '40 days' where id = pid; ok := true;
            exception when others then ok := false; end; reset role;
            select deleted_at into t from public.ap_posts where id = pid;
            insert into _r values (31, 'Your admin login backdates a deleted post so it goes early', case when t is not null and t > now() - interval '1 minute' then 'PASS: stamped now' when not ok then 'PASS: blocked' else 'FAIL: backdated' end);
            begin set local role authenticated; update public.ap_posts set deleted_at = null where id = pid; get diagnostics c = row_count; ok := c > 0;
            exception when others then ok := false; end; reset role;
            insert into _r values (32, 'Your admin login restores a deleted post', case when ok then 'PASS: allowed' else 'FAIL: blocked (Restore would break)' end);
          end;
        end if;

        -- 33-35. Opportunities (needs update-22): only the search decides which list a job is in.
        if exists (select 1 from information_schema.columns where table_name = 'ap_jobs' and column_name = 'track') then
          declare jid uuid; t text;
          begin
            insert into public.ap_jobs (title, company, source_url, track) values ('security check', 'check', 'https://check.invalid/' || gen_random_uuid(), 'design') returning id into jid;
            begin set local role authenticated; update public.ap_jobs set track = 'learn' where id = jid; get diagnostics c = row_count; ok := c > 0;
            exception when others then ok := false; end; reset role;
            insert into _r values (33, 'Your admin login moves a design job into Opportunities', case when ok then 'FAIL: allowed' else 'PASS: blocked' end);
            begin set local role authenticated; update public.ap_jobs set notes = 'check', status = 'applied', role = 'admin' where id = jid; ok := true;
            exception when others then ok := false; end; reset role;
            select track into t from public.ap_jobs where id = jid;
            insert into _r values (34, 'Your admin login sneaks an extra field into a job update', case when ok then 'FAIL: allowed' when t = 'design' then 'PASS: blocked, job unchanged' else 'FAIL: job changed' end);
            begin set local role authenticated; update public.ap_jobs set notes = 'check', status = 'applied' where id = jid; get diagnostics c = row_count; ok := c > 0;
            exception when others then ok := false; end; reset role;
            insert into _r values (35, 'Your admin login saves notes and marks an Opportunity applied', case when ok then 'PASS: allowed' else 'FAIL: blocked (I applied would break)' end);
            begin insert into public.ap_jobs (title, company, source_url, track) values ('security check', 'check', 'https://check.invalid/x' || gen_random_uuid(), 'admin'); ok := true;
            exception when others then ok := false; end;
            insert into _r values (36, 'A job is saved into a list that doesn''t exist', case when ok then 'FAIL: allowed' else 'PASS: blocked' end);
          end;
        end if;

        perform set_config('request.jwt.claims', '', true);
      end if;

      -- 15. Daily limit: the 11th cold pitch in 24 hours is refused (fake rows, rolled back at the end).
      begin
        for i in 1..11 loop insert into public.ap_sends (kind, to_email, company_key) values ('cold', 'a@co' || i || '.test', 'co' || i || '.test'); end loop; ok := true;
      exception when others then ok := false; end;
      insert into _r values (15, 'Server sends an 11th cold pitch in a day', case when ok then 'FAIL: allowed' else 'PASS: blocked' end);

      -- 16. One cold pitch per company.
      begin
        insert into public.ap_sends (kind, to_email, company_key) values ('cold', 'a@onlyonce.test', 'onlyonce.test');
        insert into public.ap_sends (kind, to_email, company_key) values ('cold', 'b@onlyonce.test', 'onlyonce.test'); ok := true;
      exception when others then ok := false; end;
      insert into _r values (16, 'Server pitches the same company twice', case when ok then 'FAIL: allowed' else 'PASS: blocked' end);

      -- 17. An address that opted out is never emailed.
      begin
        insert into public.ap_suppression (email) values ('optedout@acme.test');
        insert into public.ap_sends (kind, to_email, company_key) values ('reply', 'OptedOut@acme.test', 'acme.test'); ok := true;
      exception when others then ok := false; end;
      insert into _r values (17, 'Server emails an address that opted out', case when ok then 'FAIL: allowed' else 'PASS: blocked' end);

      -- 18. A visitor tries to list files in the private CV bucket.
      begin set local role anon; select count(*) into c from storage.objects where bucket_id = 'private-docs'; ok := c > 0;
      exception when others then ok := false; end; reset role;
      insert into _r values (18, 'Visitor reads your private CV', case when ok then 'FAIL: can read' else 'PASS: blocked' end);

      -- 23-24. The server key (scheduled runs) can read your content, and only read it.
      begin set local role service_role; select count(*) into c from public.case_studies; ok := true;
      exception when others then ok := false; end; reset role;
      insert into _r values (23, 'Scheduled run reads your case studies', case when ok then 'PASS: allowed' else 'FAIL: blocked (run update 18; Autopilot runs fail)' end);
      begin set local role service_role; update public.enquiries set data = data where false; ok := true;
      exception when others then ok := false; end; reset role;
      insert into _r values (24, 'Scheduled run changes an enquiry', case when ok then 'FAIL: allowed' else 'PASS: blocked' end);

      -- 28-29. Steps go in order and at least 2 days apart (needs update-19).
      if exists (select 1 from information_schema.columns where table_name = 'ap_sends' and column_name = 'step') then
        begin insert into public.ap_sends (kind, to_email, company_key, step) values ('cold', 'a@skipahead.test', 'skipahead.test', 2); ok := true;
        exception when others then ok := false; end;
        insert into _r values (28, 'Server sends step 2 before step 1', case when ok then 'FAIL: allowed' else 'PASS: blocked' end);
        begin
          insert into public.ap_sends (kind, to_email, company_key, step) values ('cold', 'a@toosoon.test', 'toosoon.test', 1);
          insert into public.ap_sends (kind, to_email, company_key, step) values ('cold', 'a@toosoon.test', 'toosoon.test', 2); ok := true;
        exception when others then ok := false; end;
        insert into _r values (29, 'Server sends step 2 the same day as step 1', case when ok then 'FAIL: allowed' else 'PASS: blocked' end);
      end if;

      -- 22. A visitor tries to read clients (and their pitch links) straight from the database.
      begin set local role anon; select count(*) into c from public.ap_leads; ok := c > 0;
      exception when others then ok := false; end; reset role;
      insert into _r values (22, 'Visitor reads your clients or their pitch links', case when ok then 'FAIL: can read' else 'PASS: blocked' end);
    end;
  end if;
end $$;

select n as "#", test as "What was tried", outcome as "Result" from _r order by n;
rollback;
