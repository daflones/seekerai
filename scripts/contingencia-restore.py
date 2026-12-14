"""Contingencia: wipe + restore do dump do SeekerAI no projeto temporario.

Uso (senha via env PGPASS, nunca em argv):
  python scripts/contingencia-restore.py inspect
  python scripts/contingencia-restore.py wipe --yes
  python scripts/contingencia-restore.py filter
  python scripts/contingencia-restore.py load [--skip-errors N]
  python scripts/contingencia-restore.py verify
"""
import gzip
import json
import os
import re
import sys
import time

import psycopg

REF = "enhnlektomuoumozjsfp"
HOST = "aws-1-us-west-2.pooler.supabase.com"
DUMP = r"C:\Users\Eduardo Daflon\Downloads\db_cluster-14-12-2026@10-02-20.backup.gz"
LOCALAPPDATA = os.environ.get("LOCALAPPDATA", r"C:\Users\Eduardo Daflon\AppData\Local")
CA = os.path.join(LOCALAPPDATA, "SeekerAI", "contingencia", "prod-ca-2021.crt")
FILTERED = r"C:\Users\Eduardo Daflon\Downloads\seekerai-restore-filtered.sql"
RESUME = r"C:\Users\Eduardo Daflon\Downloads\seekerai-restore-resume.sql"
ERRLOG = r"C:\Users\Eduardo Daflon\Downloads\seekerai-restore-errors.jsonl"

# Tabelas cujas linhas NAO serao restauradas (sessoes/tokens, estado gerenciado
# do destino, segredos, jobs que apontam para o dominio de producao).
SKIP_COPY = {
    "auth.sessions",
    "auth.refresh_tokens",
    "auth.instances",
    "auth.schema_migrations",
    "storage.migrations",
    "supabase_functions.migrations",
    "cron.job",
}
SKIP_COPY_PREFIX = ("vault.",)

EXPECTED = {
    "auth.users": 9518,
    "auth.identities": 9587,
    "public.profiles": 9505,
    "public.credit_wallets": 9505,
    "public.payments": 3942,
    "public.credit_ledger": 26733,
    "public.webhook_events": 4090,
    "public.subscriptions": 991,
    "public.leads": 20458,
    "public.search_jobs": 0,
    "public.sites": 661,
    "storage.objects": 8002,
    "supabase_migrations.schema_migrations": 84,
}


def conn():
    pw = os.environ.get("PGPASS")
    if not pw:
        sys.exit("Falta PGPASS no ambiente.")
    return psycopg.connect(
        host=HOST,
        port=5432,
        dbname="postgres",
        user=f"postgres.{REF}",
        password=pw,
        sslmode="verify-full",
        sslrootcert=CA,
        keepalives=1,
        keepalives_idle=20,
        keepalives_interval=10,
        keepalives_count=6,
        connect_timeout=30,
        options="-c statement_timeout=0",
        autocommit=True,
    )


def q(cur, sql, args=None):
    cur.execute(sql, args)
    try:
        return cur.fetchall()
    except psycopg.ProgrammingError:
        return []


def cmd_inspect():
    with conn() as c, c.cursor() as cur:
        out = {}
        out["lk_tables"] = [r[0] for r in q(
            cur, "SELECT schemaname||'.'||tablename FROM pg_tables WHERE tablename LIKE 'lk\\_%' ORDER BY 1")]
        out["lk_functions"] = [
            r[0] for r in q(
                cur,
                "SELECT n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')'"
                " FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace"
                " WHERE p.proname LIKE 'lk\\_%' ORDER BY 1",
            )
        ]
        out["lk_types"] = [r[0] for r in q(
            cur, "SELECT n.nspname||'.'||t.typname FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace"
            " WHERE t.typname LIKE 'lk\\_%' ORDER BY 1")]
        out["lk_triggers"] = [list(r) for r in q(
            cur, "SELECT n.nspname, c.relname, tg.tgname FROM pg_trigger tg"
            " JOIN pg_class c ON c.oid=tg.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace"
            " WHERE NOT tg.tgisinternal AND tg.tgname LIKE 'lk\\_%' ORDER BY 1")]
        out["auth_users"] = [list(r) for r in q(cur, "SELECT id::text, email FROM auth.users ORDER BY 1")]
        out["buckets"] = [r[0] for r in q(cur, "SELECT id FROM storage.buckets ORDER BY 1")]
        out["storage_rows"] = {r[0]: r[1] for r in q(
            cur, "SELECT b.id, count(o.*)::int FROM storage.buckets b"
            " LEFT JOIN storage.objects o ON o.bucket_id=b.id GROUP BY b.id ORDER BY b.id")}
        out["migrations"] = [r[0] for r in q(
            cur, "SELECT version FROM supabase_migrations.schema_migrations ORDER BY 1")]
        try:
            out["cron_jobs"] = [list(r) for r in q(cur, "SELECT jobid, jobname, active FROM cron.job ORDER BY 1")]
        except Exception:
            out["cron_jobs"] = "sem pg_cron"
        print(json.dumps(out, indent=2, ensure_ascii=False))


def cmd_wipe():
    if "--yes" not in sys.argv:
        sys.exit("Requer --yes.")
    with conn() as c, c.cursor() as cur:
        tables = [r[0] for r in q(
            cur, "SELECT schemaname||'.'||quote_ident(tablename) FROM pg_tables WHERE tablename LIKE 'lk\\_%'")]
        funcs = q(
            cur,
            "SELECT n.nspname||'.'||quote_ident(p.proname)||'('||pg_get_function_identity_arguments(p.oid)||')'"
            " FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE p.proname LIKE 'lk\\_%'",
        )
        types_ = q(
            cur,
            "SELECT n.nspname||'.'||quote_ident(t.typname) FROM pg_type t"
            " JOIN pg_namespace n ON n.oid=t.typnamespace WHERE t.typname LIKE 'lk\\_%'",
        )
        trigs = q(
            cur,
            "SELECT n.nspname, c.relname, tg.tgname FROM pg_trigger tg"
            " JOIN pg_class c ON c.oid=tg.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace"
            " WHERE NOT tg.tgisinternal AND tg.tgname LIKE 'lk\\_%'",
        )
        for sch, rel, tg in trigs:
            cur.execute(f'DROP TRIGGER IF EXISTS {tg} ON "{sch}"."{rel}"')
            print(f"trigger removido: {sch}.{rel}.{tg}")
        for f in funcs:
            cur.execute(f"DROP FUNCTION IF EXISTS {f[0]} CASCADE")
            print(f"funcao removida: {f[0]}")
        for t in tables:
            cur.execute(f"DROP TABLE IF EXISTS {t} CASCADE")
            print(f"tabela removida: {t}")
        types_ = q(
            cur,
            "SELECT n.nspname||'.'||quote_ident(t.typname) FROM pg_type t"
            " JOIN pg_namespace n ON n.oid=t.typnamespace WHERE t.typname LIKE 'lk\\_%'",
        )
        for t in types_:
            cur.execute(f"DROP TYPE IF EXISTS {t[0]} CASCADE")
            print(f"tipo removido: {t[0]}")
        users = [r[0] for r in q(cur, "SELECT id FROM auth.users")]
        for u in users:
            cur.execute("DELETE FROM auth.users WHERE id=%s", (u,))
            print(f"auth user removido: {u}")
        n = q(cur, "SELECT count(*) FROM supabase_migrations.schema_migrations")[0][0]
        cur.execute("DELETE FROM supabase_migrations.schema_migrations")
        print(f"migration rows removidas: {n}")
        try:
            for jid, jname in q(cur, "SELECT jobid, jobname FROM cron.job"):
                cur.execute("SELECT cron.unschedule(%s)", (jid,))
                cur.execute("DELETE FROM cron.job WHERE jobid=%s", (jid,))
                print(f"cron job removido: {jid} {jname}")
        except Exception as e:
            print(f"cron: {e}")
        # storage: delecao direta e bloqueada por storage.protect_delete();
        # os buckets sao removidos via Storage API no comando wipe-storage.
    print("WIPE CONCLUIDO")


def _storage_req(method, path, secret):
    import urllib.request
    req = urllib.request.Request(
        f"https://{REF}.supabase.co/storage/v1{path}", method=method,
        headers={"apikey": secret, "authorization": f"Bearer {secret}"})
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, r.read()[:200]
    except urllib.error.HTTPError as e:
        return e.code, e.read()[:200]


def cmd_wipe_storage():
    secret = os.environ.get("TEMP_SUPABASE_SECRET")
    if not secret:
        sys.exit("Falta TEMP_SUPABASE_SECRET no ambiente.")
    with conn() as c, c.cursor() as cur:
        buckets = [r[0] for r in q(cur, "SELECT id FROM storage.buckets")]
    for b in buckets:
        print(b, "empty ->", _storage_req("POST", f"/bucket/{b}/empty", secret))
        print(b, "delete ->", _storage_req("DELETE", f"/bucket/{b}", secret))
    with conn() as c, c.cursor() as cur:
        print("buckets restantes:", q(cur, "SELECT id FROM storage.buckets"))


# ---------------------------------------------------------------- filtro/loader
DQ_RE = re.compile(r"\$[A-Za-z_][A-Za-z0-9_]*\$|\$\$")
COPY_RE = re.compile(r"COPY\s+([A-Za-z0-9_.\"]+)\s*\(.*\)\s*FROM\s+stdin\s*;?\s*$", re.I)


def iter_statements(src):
    """Gera (stmt_text, copy_data|None, copy_target) de um stream pg_dump.

    Varredura incremental: cada caractere visitado uma vez (cursor `scan`
    persistente entre linhas). Cobre quotes, dollar-quoting e comentarios.
    """
    buf = ""
    scan = 0
    sq = dq = line_c = block_c = False
    dollar = None
    for line in src:
        if line.lstrip().startswith("\\"):
            continue
        buf += line
        n = len(buf)
        while scan < n:
            ch = buf[scan]
            if line_c:
                if ch == "\n":
                    line_c = False
                scan += 1
                continue
            if block_c:
                if buf.startswith("*/", scan):
                    block_c = False
                    scan += 2
                else:
                    scan += 1
                continue
            if dollar:
                if buf.startswith(dollar, scan):
                    scan += len(dollar)
                    dollar = None
                else:
                    scan += 1
                continue
            if sq:
                if ch == "\\":
                    scan += 2
                    continue
                if ch == "'":
                    if buf.startswith("''", scan):
                        scan += 2
                        continue
                    sq = False
                scan += 1
                continue
            if dq:
                if ch == '"':
                    dq = False
                scan += 1
                continue
            if buf.startswith("--", scan):
                line_c = True
                scan += 2
                continue
            if buf.startswith("/*", scan):
                block_c = True
                scan += 2
                continue
            if ch == "'":
                sq = True
                scan += 1
                continue
            if ch == '"':
                dq = True
                scan += 1
                continue
            m = DQ_RE.match(buf, scan)
            if m:
                dollar = m.group(0)
                scan += len(dollar)
                continue
            if ch == ";":
                stmt = buf[: scan + 1]
                buf = buf[scan + 1:]
                scan = 0
                n = len(buf)
                m2 = COPY_RE.search(stmt)
                if m2:
                    data = []
                    for dline in src:
                        if dline.rstrip("\n") == "\\.":
                            break
                        data.append(dline)
                    yield stmt, "".join(data), m2.group(1)
                else:
                    yield stmt, None, None
                continue
            scan += 1
    if buf.strip():
        yield buf, None, None


def _skip_table(target):
    t = target.replace('"', "").strip().lower()
    if t in SKIP_COPY:
        return True
    return any(t.startswith(p) for p in SKIP_COPY_PREFIX)


def cmd_filter2():
    kept = skipped = 0
    in_pg = False
    t0 = time.time()
    with gzip.open(DUMP, "rt", encoding="utf-8", errors="replace") as src, open(
        FILTERED, "w", encoding="utf-8", newline="\n"
    ) as out:
        out.write("SET statement_timeout = 0;\n")
        # posiciona apos '\connect postgres'
        for raw in src:
            if raw.strip() == "\\connect postgres":
                in_pg = True
                break
        if not in_pg:
            raise SystemExit("secao postgres nao encontrada no dump")
        for stmt, data, target in iter_statements(src):
            head = stmt.strip().split(None, 3)
            if not head:
                continue
            up = " ".join(head[:2]).upper()
            if up.startswith(("CREATE ROLE", "ALTER ROLE", "CREATE DATABASE",
                              "ALTER DATABASE", "DROP DATABASE", "CREATE TABLESPACE")):
                skipped += 1
                continue
            if target and _skip_table(target):
                skipped += 1
                continue
            out.write(stmt)
            out.write("\n")
            if data is not None:
                out.write(data)
                out.write("\\.\n")
            kept += 1
        out.write("\\echo FIM\n")
    print(f"filter ok em {time.time()-t0:.0f}s: {kept} stmts, {skipped} pulados -> {FILTERED}")


def _sql_payload(stmt):
    """True se o statement contem algo alem de comentarios/linhas vazias."""
    for line in stmt.splitlines():
        t = line.strip()
        if t and not t.startswith("--"):
            return True
    return False


def cmd_resume():
    """Gera RESUME: exclui COPYs de tabelas ja carregadas (COPY e' atomico).

    Tabela com count>0 = COPY concluido; count=0 = pendente ou COPY vazio.
    """
    expected = {}
    with open(FILTERED, "rt", encoding="utf-8") as src:
        for stmt, data, target in iter_statements(src):
            if target and data is not None:
                expected[target.lower()] = data.count("\n")
    with conn() as c, c.cursor() as cur:
        done = set()
        for t, exp in expected.items():
            try:
                got = cur.execute(f"SELECT count(*) FROM {t}").fetchone()[0]
            except Exception:
                got = -1
            if got == exp or got > 0:
                done.add(t.lower())
            print(f"{t:45s} dump={exp:<8} dest={got:<8} {'SKIP' if t.lower() in done else 'PENDENTE'}")
    kept = skipped = 0
    with open(FILTERED, "rt", encoding="utf-8") as src, open(
        RESUME, "w", encoding="utf-8", newline="\n"
    ) as out:
        for stmt, data, target in iter_statements(src):
            if target and target.lower() in done:
                skipped += 1
                continue
            out.write(stmt + "\n")
            if data is not None:
                out.write(data)
                out.write("\\.\n")
            kept += 1
    print(f"resume: {kept} stmts ({skipped} COPYs ja carregados) -> {RESUME}")


def cmd_load():
    path = FILTERED
    if "--file" in sys.argv:
        path = sys.argv[sys.argv.index("--file") + 1]
    max_err = 999999
    if "--skip-errors" in sys.argv:
        max_err = int(sys.argv[sys.argv.index("--skip-errors") + 1])
    n = err = 0
    t0 = time.time()
    c = conn()
    cur = c.cursor()
    with open(path, "rt", encoding="utf-8") as src, open(
        ERRLOG, "a", encoding="utf-8"
    ) as elog:
        for stmt, data, target in iter_statements(src):
            s = stmt.strip()
            if not _sql_payload(s):
                continue
            n += 1
            for attempt in range(6):
                try:
                    if data is not None:
                        with cur.copy(stmt) as cp:
                            for i in range(0, len(data), 1 << 20):
                                cp.write(data[i : i + (1 << 20)])
                    else:
                        cur.execute(stmt)
                    break
                except (psycopg.OperationalError, psycopg.InterfaceError) as e:
                    elog.write(json.dumps({
                        "n": n, "target": target, "stmt": s[:300],
                        "err": f"conn-loss tentativa {attempt}: {str(e)[:300]}",
                    }) + "\n")
                    elog.flush()
                    try:
                        cur.close(); c.close()
                    except Exception:
                        pass
                    time.sleep(3 * (attempt + 1))
                    c = conn()
                    cur = c.cursor()
                except Exception as e:
                    err += 1
                    elog.write(json.dumps({
                        "n": n, "target": target,
                        "stmt": s[:300], "err": str(e)[:500],
                    }) + "\n")
                    break
            else:
                raise SystemExit(f"sem conexao apos 6 tentativas no stmt {n}")
            if err > max_err:
                raise SystemExit(f"limite de erros ({max_err})")
            if n % 500 == 0:
                el = time.time() - t0
                print(f"[{el:6.0f}s] {n} stmts, {err} erros", flush=True)
    print(f"LOAD FIM: {n} stmts, {err} erros em {time.time()-t0:.0f}s -> {ERRLOG}")


def cmd_verify():
    with conn() as c, c.cursor() as cur:
        rows = []
        for t, exp in EXPECTED.items():
            got = q(cur, f"SELECT count(*)::bigint FROM {t}")[0][0]
            rows.append((t, exp, got, "OK" if got == exp else "DIFERE"))
        for r in rows:
            print(f"{r[0]:45s} esperado={r[1]:<8} atual={r[2]:<8} {r[3]}")
        print("--- precos ---")
        for r in q(cur, "SELECT id, preco_centavos, ativo FROM public.plans ORDER BY 1"):
            print(r)
        print("--- subscriptions por status ---")
        for r in q(cur, "SELECT status, count(*) FROM public.subscriptions GROUP BY 1 ORDER BY 1"):
            print(r)
        print("--- lk remanescentes ---")
        print(q(cur, "SELECT count(*) FROM pg_tables WHERE tablename LIKE 'lk\\_%'"))
        print(q(cur, "SELECT count(*) FROM auth.users WHERE email LIKE '%lovekoala%'"))


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "inspect"
    {"inspect": cmd_inspect, "wipe": cmd_wipe, "wipe-storage": cmd_wipe_storage,
     "filter": cmd_filter2, "resume": cmd_resume, "load": cmd_load,
     "verify": cmd_verify}[cmd]()
