"""Synthetic PostgreSQL rehearsal. Never connect to a configured database."""
import os
from pathlib import Path
import secrets
import socket
import subprocess
from tempfile import TemporaryDirectory

SETUP = """
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create table auth.users(id uuid primary key, email_confirmed_at timestamptz,
                         raw_user_meta_data jsonb, raw_app_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as
  $$select current_setting('drill.uid')::uuid$$;
create table interview_sessions(user_id uuid, feedback jsonb);
create table communication_attempts(user_id uuid, status text);
"""
SEED = """
insert into auth.users(id) values
('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
insert into preparation_settings(user_id,settings)
select id, jsonb_build_object('owner',id) from auth.users;
insert into security_buckets values ('past',1,now()-interval '1 hour'),('live',2,now()+interval '1 hour');
insert into pilot_events select gen_random_uuid(),id,'page_view','core','visit',stamp from auth.users;
insert into app_requests select gen_random_uuid(),id,'core',200,10,stamp from auth.users;
insert into ai_calls(id,request_id,user_id,feature,model,created_at)
select gen_random_uuid(),gen_random_uuid(),id,'mock','test',stamp from auth.users;
""".replace('stamp from auth.users', "case when right(id::text,1)='1' then now()-interval '91 days' else now() end from auth.users")
COUNTS = """select (select count(*) from preparation_settings),
(select count(*) from security_buckets),(select count(*) from pilot_events),
(select count(*) from app_requests),(select count(*) from ai_calls);"""


def run():
    with TemporaryDirectory(prefix='prepmate-drill-') as temp:
        root = Path(temp)
        env = {k:v for k,v in os.environ.items() if not k.upper().startswith('PG')}
        with socket.socket() as sock:
            sock.bind(('127.0.0.1',0))
            port = str(sock.getsockname()[1])
        password = secrets.token_hex(32)
        (root/'pw').write_text(password, encoding='ascii')
        env.update(PGHOST='127.0.0.1', PGPORT=port, PGUSER='drill', PGPASSWORD=password,
                   PGDATABASE='postgres', PGCONNECT_TIMEOUT='5')
        def command(*args, sql=None):
            output = subprocess.PIPE if args[0]=='psql' else subprocess.DEVNULL
            result = subprocess.run(args, env=env, cwd=root, check=True, text=True,
                                    input=sql, stdout=output)
            return (result.stdout or '').strip()
        def query(sql, database='postgres'):
            return command('psql','-XAtq','-v','ON_ERROR_STOP=1','-d',database,sql=sql)
        command('initdb','-D','data','-U','drill','--pwfile=pw','-A','scram-sha-256','-E','UTF8','--no-locale')
        (root/'pw').unlink()
        command('pg_ctl','-D','data','-l','server.log','-o',f'-h 127.0.0.1 -p {port}','-w','start')
        try:
            query(SETUP)
            for name in ('007_preparation_settings','008_pilot_release','009_retention'):
                query((Path(__file__).parent/'migrations'/(name+'.sql')).read_text(encoding='utf8'))
            query(SEED)
            command('pg_dump','-Fc','-f','sample.dump','postgres')
            query('create database restored')
            command('pg_restore','--exit-on-error','-d','restored','sample.dump')
            def expect(sql, value):
                if query(sql,'restored') != value:
                    raise RuntimeError('Restored data failed verification')
            expect(COUNTS,'2|2|2|2|2')
            for digit in '12':
                owner = '00000000-0000-0000-0000-00000000000'+digit
                expect(f"set drill.uid='{owner}'; set role authenticated; select settings->>'owner' from preparation_settings",owner)
            expect("select has_function_privilege('authenticated','prepmate_ops.expire_telemetry()', 'execute')",'f')
            for _ in range(2):
                query('select prepmate_ops.expire_telemetry()', 'restored')
                expect(COUNTS,'2|1|1|1|1')
                expect('select key from security_buckets','live')
                for table in ('app_requests','ai_calls','pilot_events'):
                    expect('select right(user_id::text,1) from '+table,'2')
            print('PASS synthetic dump, restore, student isolation and idempotent retention')
        finally:
            command('pg_ctl','-D','data','-w','stop')


if __name__ == '__main__':
    run()
