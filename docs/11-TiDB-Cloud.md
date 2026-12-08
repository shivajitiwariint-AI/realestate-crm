# TiDB Cloud Database Setup

This project connects with `mysql2` (`lib/db.js`). TiDB Cloud is MySQL-compatible,
listens on port **4000**, and requires TLS. SSL is enabled automatically when
`DB_PORT=4000` or the host contains `tidbcloud.com` (or set `DB_SSL=true` explicitly).
The schema (`database/schema.sql`, InnoDB tables) is TiDB-compatible.

## 1. Create the cluster (TiDB Cloud console)

In **Shivaji's Org** (matching your other projects):

1. **Create Project** → name `realestate_crm`
2. **Create Resource** → Plan: **Starter** (free), Name: `realestatecrm`,
   Cloud: AWS, Region: **Singapore (ap-southeast-1)** (same as your other clusters),
   Compatibility: MySQL Compatible
3. Set the root password when prompted and wait until the cluster status is **Active**
4. Open the cluster → **Connect** and note: Host (gateway…tidbcloud.com),
   Port `4000`, Username (`<prefix>.root`), and the password you set

Do not reuse the `societymanagement`, `mockexam`, or `aileadGeneration` clusters —
each project should have its own database cluster.

## 2. Create the database and import data

Create the database (connect without a default database):

```powershell
& "C:\xampp\mysql\bin\mysql.exe" -h <TIDB_HOST> -P 4000 -u <TIDB_USER> -p --ssl-mode=REQUIRED -e "CREATE DATABASE IF NOT EXISTS realestate_crm;"
```

Option A — migrate existing local MariaDB data (recommended):

```powershell
New-Item -ItemType Directory -Force exports | Out-Null
& "C:\xampp\mysql\bin\mysqldump.exe" -h 127.0.0.1 -P 3306 -u root --single-transaction --set-gtid-purged=OFF --result-file=exports\realestate_crm_tidb.sql realestate_crm
cmd /c '"C:\xampp\mysql\bin\mysql.exe" -h <TIDB_HOST> -P 4000 -u <TIDB_USER> -p --ssl-mode=REQUIRED realestate_crm < exports\realestate_crm_tidb.sql'
```

Option B — fresh empty database with demo seed data:

```powershell
cmd /c '"C:\xampp\mysql\bin\mysql.exe" -h <TIDB_HOST> -P 4000 -u <TIDB_USER> -p --ssl-mode=REQUIRED realestate_crm < database\schema.sql'
# set SEED_PASSWORD in .env first, then:
npm run db:seed
```

## 3. Configure local `.env`

```ini
DB_HOST=<TIDB_HOST>
DB_PORT=4000
DB_USER=<TIDB_USER>
DB_PASSWORD=<TIDB_PASSWORD>
DB_NAME=realestate_crm
DB_SSL=true
APP_ORIGIN=http://127.0.0.1:3001
```

Never commit the real `.env` (it is gitignored).

## 4. Verify locally

```powershell
npm run dev -- --port 3001
```

Open http://127.0.0.1:3001 and sign in (demo: `admin@example.test` / `EstateDemo2026`
for migrated/seeded demo data).

## 5. Vercel deployment

In the Vercel project → Settings → Environment Variables (Production), set:

| Variable | Value |
|---|---|
| `DB_HOST` | TiDB host from step 1 |
| `DB_PORT` | `4000` |
| `DB_USER` | TiDB username |
| `DB_PASSWORD` | TiDB password |
| `DB_NAME` | `realestate_crm` |
| `DB_SSL` | `true` |
| `APP_ORIGIN` | `https://<your-vercel-domain>` |

Then deploy either by pushing to GitHub `main` (if the Vercel project is connected
to this repository) or from this directory with:

```powershell
vercel --prod
```
