import psycopg, os, json

con = psycopg.connect(
    host="aws-1-us-west-2.pooler.supabase.com", port=5432, dbname="postgres",
    user="postgres.enhnlektomuoumozjsfp", password=os.environ["PGPASS"],
    sslmode="verify-full",
    sslrootcert=os.path.join(os.environ["LOCALAPPDATA"], "SeekerAI", "contingencia", "prod-ca-2021.crt"),
    connect_timeout=30, autocommit=True)
cur = con.cursor()
urls = {k: "/media/seekerai-reel.mp4" for k in ["pt", "en", "es", "fr", "de", "it"]}
cur.execute(
    "update app_settings set value = jsonb_set(value, '{video_urls}', %s::jsonb) where key='landing_content'",
    [json.dumps(urls)])
print("rows:", cur.rowcount)
cur.execute("select value->'video_enabled', value->'video_urls'->'pt' from app_settings where key='landing_content'")
print(cur.fetchall())
con.close()
