-- One automatic follow-up email per lead and template (lead-followup cron, Dec 28 2026).
-- The cron writes the history row BEFORE it sends. When two runs overlap, the second insert is refused here and that
-- run sends nothing. Rows logged from the CRM (sent_by 'admin') are left out: a person may send a template again.
-- Create this index only AFTER the site version that writes the row before the send is live (7895291 or later).
-- The older version (send first, then the row) must NEVER run with this index: a refused row makes it send the same
-- email every hour. Before rolling the site back to a version before 7895291, run the undo line below FIRST.
-- Must answer 0 rows first, or the index is refused:
--   select lead_id, template, count(*) from public.lead_follow_ups where sent_by = 'auto' group by 1, 2 having count(*) > 1;
-- Undo: drop index if exists public.lead_follow_ups_auto_once;
create unique index if not exists lead_follow_ups_auto_once on public.lead_follow_ups (lead_id, template) where sent_by = 'auto';
