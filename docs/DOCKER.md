# Docker Deployment (Production)

Only `main` (production) runs in Docker, on `19.38.40.32`. This server also runs `tta-loyalty-backend`. Local, `development` and `staging` keep the existing setup.

On a push to `main`, GitLab builds the image and pushes it to `registry.tongtji.id`. The server then downloads it and runs `scripts/deploy-docker.sh`. This is the same method `tta_loyalty_be` uses.

| Service | Purpose |
|---|---|
| `app` | Website and WebSocket (`/ws`) |
| `worker` | Background jobs |
| `mysql`, `redis` | Database, queue and cache, for CRM only |
| `migrate` | One-time job on each deploy: settings check and migrations |

Files are stored on `https://cdn.tongtji.com`.

Commands below run on the server in `/opt/stacks/prod-tta-crm-core`. This shortcut is used throughout:

```bash
alias dc='docker compose -f docker-compose.prod.yml'
```

## 1. Prepare (once)

### GitLab project `tta-crm-core`

1. Turn on the Container Registry, and make sure the runner that builds the loyalty images can run this project's jobs.
2. Check that the `SSH_PRIVATE_KEY` variable gives access to `root@19.38.40.32`.
3. Add these CI/CD variables if the feature is used. They are public values built into the website, so changing one needs a new pipeline.
   - `NEXT_PUBLIC_TURNSTILE_SITE_KEY`
   - `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`, `NEXT_PUBLIC_FIREBASE_VAPID_KEY`
   - `NEXT_PUBLIC_WS_URL` and `NEXT_PUBLIC_CDN_URL` are normally left out

   If a variable is marked *protected*, `main` must be a protected branch.

### File storage

Create a production bucket and access key on `cdn.tongtji.com`. The bucket must be **private**, because it holds customer evidence. Do not share the staging bucket.

### Server

1. Check that the port is free. No output means it is free. Loyalty uses 8081, 8181 and 8281.

   ```bash
   ss -ltn | grep ':8282 '
   ```

2. Create the folder and copy `docker-compose.prod.yml` and `.env.production.example` into it. Then create the settings file and fill in the empty required values.

   ```bash
   mkdir -p /opt/stacks/prod-tta-crm-core
   cd /opt/stacks/prod-tta-crm-core
   cp .env.production.example .env
   chmod 600 .env
   ```

   Set the database and Redis passwords **before** the first start. MySQL only reads its passwords when the database is first created.

3. Point the HTTPS reverse proxy for `APP_URL`, and `CUSTOMER_APP_URL` if used, to port `8282`. `/ws` needs WebSocket support. Nginx example:

   ```nginx
   client_max_body_size 50m;

   location / {
     proxy_pass http://19.38.40.32:8282;
     proxy_http_version 1.1;
     proxy_set_header Upgrade $http_upgrade;
     proxy_set_header Connection "upgrade";
     proxy_set_header Host $host;
     proxy_set_header X-Real-IP $remote_addr;
     proxy_set_header X-Forwarded-For $remote_addr;
     proxy_set_header X-Forwarded-Host $host;
     proxy_set_header X-Forwarded-Proto $scheme;
     proxy_read_timeout 120s;
   }
   ```

   If Cloudflare or another proxy sits in front of Nginx, configure Nginx's real IP module. Otherwise all visitors share one address and one rate limit.

   Allow port `8282` only from the proxy. Docker bypasses UFW rules for published ports, so if the proxy runs on this same server, set `APP_BIND=127.0.0.1` instead.

## 2. Copy staging data (once, before go-live)

Do this **before** merging to `main`, because the merge starts `app` and `worker`.

1. Export the staging database. This only reads from staging. The file contains customer data, so keep it private and delete it when finished.

   ```bash
   mysqldump -h <staging-host> -u <user> -p --single-transaction --no-tablespaces \
     --set-gtid-purged=OFF <staging-database> | gzip > staging.sql.gz
   ```

   Remove `--set-gtid-purged=OFF` if staging runs MariaDB.

2. Start only MySQL on the production server and import into the empty database.

   ```bash
   dc up -d --wait mysql
   gunzip -c staging.sql.gz | dc exec -T mysql sh -c \
     'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot "$MYSQL_DATABASE"'
   ```

3. Copy the files from the staging bucket to the production bucket with [rclone](https://rclone.org/s3/), keeping file names unchanged.

   ```bash
   rclone copy staging:<staging-bucket> production:<production-bucket> --progress
   rclone check staging:<staging-bucket> production:<production-bucket>
   ```

4. Compare table counts with staging. The first deploy applies any missing migrations.

5. Clean the imported data **before** the first deploy.

   > **Warning:** about 10 seconds after it starts, the worker closes every chat idle for 24 hours and asks Qontak to resolve the matching WhatsApp room. Imported open chats can therefore affect real Qontak rooms.

   Check which chats are still open:

   ```sql
   SELECT status, COUNT(*) FROM conversation_sessions GROUP BY status;
   ```

   If none of them should continue in production, close them in the **production** database:

   ```sql
   UPDATE conversation_sessions
   SET status = 'CLOSED', resolved_at = NOW(3)
   WHERE status IN ('BOT', 'QUEUED', 'ACTIVE');
   ```

   Also review user accounts, webhook settings and test chats. Change the `admin` password if it is still the default. Do not run `rbac:seed`: roles and users are already in the import.

6. Merge to `main`. GitLab builds and deploys the first version.

7. Test login, a chat, a file upload and a ticket attachment. Then switch the domain and register the Qontak webhook for the new server.

**Starting without staging data instead?** Skip this section, merge to `main`, then run `dc run --rm app node_modules/.bin/tsx scripts/seed-rbac.ts` once and change the default `admin` password immediately.

## 3. Daily use

```bash
dc ps                         # status
dc logs -f --tail 100 app     # website logs
dc logs -f --tail 100 worker  # job logs
dc restart app worker         # restart
bash scripts/deploy-docker.sh # apply .env changes (backs up first)
```

`dc restart` does not load new `.env` values. The server keeps the current and previous images, about 1.6 GB each.

> **Never run `dc down -v` on the server.** The `-v` permanently deletes the database and queue.

## 4. Backups

Each deploy saves the database to `backups/` and keeps the newest 14 files. These backups:

- are on the same server, so copy them somewhere else regularly
- are only made on deploy, so add a daily scheduled backup
- **do not include uploaded files**, so make sure the bucket on `cdn.tongtji.com` is backed up

## 5. Rollback

Return to the previous version without running migrations:

```bash
docker tag tta-crm-core:previous tta-crm-core:latest
dc up -d --no-deps --wait app worker
```

Then revert the bad change on `main`, otherwise the next deploy brings it back.

Migrations are not undone. If the new database structure is the problem, restore the backup from before that deploy. This **replaces the current database**, and everything saved since the backup is lost:

```bash
dc stop app worker
dc exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot -e "DROP DATABASE \`$MYSQL_DATABASE\`; CREATE DATABASE \`$MYSQL_DATABASE\`"'
gunzip -c backups/<file>.sql.gz | dc exec -T mysql sh -c \
  'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot "$MYSQL_DATABASE"'
dc up -d --no-deps --wait app worker
```
