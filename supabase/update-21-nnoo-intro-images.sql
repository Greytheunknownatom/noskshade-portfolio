-- Update 21: Designing Nnọọ shows the current interface (new cover and four screens). The words are not touched:
-- only the four image links and the cover are swapped, so any edits you made in the admin stay.
-- Run once in Supabase → SQL Editor → New query → paste → Run, AFTER the site with the images is live.
update public.posts set
  cover = '/assets/nnoo/intro/cover.webp',
  cover_alt = 'Nnọọ guest app on three phones: room picks, Onye Ozi’s welcome and the 360° room',
  blocks = replace(replace(replace(replace(blocks::text,
    '/assets/nnoo/03-picks.webp', '/assets/nnoo/intro/picks.webp'),
    '/assets/nnoo/02-ozi-welcome.webp', '/assets/nnoo/intro/ozi-welcome.webp'),
    '/assets/nnoo/04-room-360.webp', '/assets/nnoo/intro/room-360.webp'),
    '/assets/nnoo/08-room-controls.webp', '/assets/nnoo/intro/room-controls.webp')::jsonb,
  updated_at = now()
where slug = 'designing-nnoo';
