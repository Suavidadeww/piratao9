alter table public.titles
  add column release_date date,
  add column votes integer not null default 0 check (votes >= 0),
  drop constraint titles_age_check,
  add constraint titles_age_check check (age in ('L','10','12','14','16','18','ND'));
