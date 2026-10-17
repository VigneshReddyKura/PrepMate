-- Read-only confirmation of committed rules and rollback fixture cleanup.
select jsonb_build_object(
  'foreign_keys', (select jsonb_agg(jsonb_build_object(
    'table',c.conrelid::regclass::text,'constraint',c.conname,
    'definition',pg_get_constraintdef(c.oid)) order by c.conname)
    from pg_constraint c where c.contype='f' and c.connamespace='public'::regnamespace),
  'remaining_deletion_test_users', (select count(*) from auth.users where email like 'prepmate-deletion-%@example.com')
) as metadata;
