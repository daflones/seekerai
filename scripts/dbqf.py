import psycopg, os, sys
sys.stdout.reconfigure(encoding="utf-8", errors="replace")

con = psycopg.connect(
    host="aws-1-us-west-2.pooler.supabase.com", port=5432, dbname="postgres",
    user="postgres.enhnlektomuoumozjsfp", password=os.environ["PGPASS"],
    sslmode="verify-full",
    sslrootcert=os.path.join(os.environ["LOCALAPPDATA"], "SeekerAI", "contingencia", "prod-ca-2021.crt"),
    connect_timeout=30, autocommit=True)
cur = con.cursor()
for path in sys.argv[1:]:
    for sql in open(path, encoding="utf-8").read().split(";;"):
        sql = sql.strip()
        if not sql:
            continue
        cur.execute(sql)
        try:
            for row in cur.fetchall():
                print(row)
        except psycopg.ProgrammingError:
            pass
        print("---")
con.close()
