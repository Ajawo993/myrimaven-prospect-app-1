-- Rewords the sample text so it reads from your point of view (no more "the client" or "sandbox").
-- Run once in Supabase → SQL Editor. Safe to run again.
-- It only changes the fictional samples: sample organizations on Discover, the sample prospects already in
-- accounts (ids starting sp-), and the template new accounts are copied from. Real organizations aren't touched.

create or replace function pg_temp.reword(t text) returns text language sql immutable as $$
  select replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(t, 'The client is focused on adults.', 'Your current focus is adults.'), 'About 30 cold emails to K–12 schools got no replies.', 'Schools serve children, and your program is built for adults.'), 'A recruiter the client spoke with didn''t use personality types in their process.', 'Recruiters at similar agencies often don''t use personality types in their process.'), 'the client expects the approach', 'you expect the approach'), 'which the client doesn''t offer', 'which you don''t offer'), 'which the client does not offer', 'which you don''t offer'), 'the client''s tool is built', 'your program is built'), 'The client has a former colleague here.', 'You have a former colleague here.'), 'how the sandbox works', 'how your program works'), 'an online sandbox', 'an online program'), 'see the sandbox as a tool or as a competitor', 'see your program as a resource or as a competitor'), 'About 1 open roles posted', '1 open role posted')
$$;

update public.organizations
   set summary = pg_temp.reword(summary), assessment = pg_temp.reword(assessment::text)::jsonb
 where key not like 'ag-%';  -- 'ag-' = real organizations found by the weekly search

update public.prospects
   set summary = pg_temp.reword(summary), fit_note = pg_temp.reword(fit_note), notes = pg_temp.reword(notes),
       assessment = pg_temp.reword(assessment::text)::jsonb, fit_why = pg_temp.reword(fit_why::text)::jsonb
 where id like 'sp-%';

update public.contacts set notes = pg_temp.reword(notes) where prospect_id like 'sp-%';
update public.outreach set learned = pg_temp.reword(learned) where prospect_id like 'sp-%';

-- the template every new account (and "Load sample prospects") is copied from
update public.starter_prospects set payload = pg_temp.reword(payload::text)::jsonb;
