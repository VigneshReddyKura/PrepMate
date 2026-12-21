-- Run as the database owner after migration 009 and enabling Supabase Cron.
-- Reapplying the same name updates the job. No browser or API key is involved.
select cron.schedule('prepmate-expire-telemetry', '17 2 * * *',
  'select prepmate_ops.expire_telemetry()');
