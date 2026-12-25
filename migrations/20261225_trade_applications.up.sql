-- Trade account applications (trade plan Step 1, Dec 2026). One row per application from
-- /contractor-flooring. Service role only: the site's server routes read and write it; a browser
-- session (anon or signed in) has no access at all. Abram decides each one (Approve / Decline);
-- approval is the only thing that sets users.role = 'trade', and the server does that.
-- Additive: no existing table or policy changes. Undo: drop table public.trade_applications;
create table if not exists public.trade_applications (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  email text not null,
  contact_name text not null,
  phone text,
  company_name text,
  trade_type text,
  monthly_volume text,
  hst_number text,
  message text,
  user_id uuid references public.users(id) on delete set null,
  lead_id uuid,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  decided_at timestamptz,
  decided_via text,
  activated_at timestamptz
);
create index if not exists trade_applications_user_id_idx on public.trade_applications (user_id);
create index if not exists trade_applications_status_idx on public.trade_applications (status, created_at desc);
alter table public.trade_applications enable row level security;
revoke all on public.trade_applications from anon, authenticated;
