# Docker Deployment (Production)

Only `main` (production, server `19.38.40.32`) runs in Docker. Local, `development` and `staging` keep the existing setup.

A push to `main` makes GitLab connect to the server, pull the code and run `scripts/deploy-docker.sh`. The image is built on the server.

| Service | Purpose |
|---|---|
| `app` | Website and WebSocket (`/ws`) |
| `worker` | Background jobs |
| `mysql`, `redis`, `minio` | Database, queue and cache, file storage |
| `migrate`, `minio-init` | One-time jobs: migrations, and creating the file bucket |

Commands below run in `/opt/tta-crm`. This shortcut is used throughout:

```bash
alias dc='docker compose -f docker-compose.prod.yml'
```

## 1. Prepare the server (once)

1. Check Docker. If either command fails, install Docker Engine with the Compose plugin: <https://docs.docker.com/engine/install/>

   ```bash
   docker --version
   docker compose version
   ```

2. Clone the project. The server needs its own read access to GitLab (a deploy key), because every deploy runs `git pull`.

   ```bash
   git clone -b main <repository-url> /opt/tta-crm
   cd /opt/tta-crm
   ```

3. Create the settings file and fill in every empty required value.

   ```bash
   cp .env.production.example .env
   chmod 600 .env
   ```

   Database, Redis and MinIO passwords must be set **before** the first start. MySQL only reads its passwords when the database is first created.

4. Add the public key that matches GitLab's `SSH_PRIVATE_KEY` variable to `/root/.ssh/authorized_keys`.

5. Set up the HTTPS reverse proxy:

   | Public address | Forward to |
   |---|---|
   | `APP_URL`, and `CUSTOMER_APP_URL` if used | `127.0.0.1:3000` |
   | `AWS_ENDPOINT` (for example `files.example.com`) | `127.0.0.1:9000` |

   Nginx example for the app:

   ```nginx
   client_max_body_size 50m;

   location / {
     proxy_pass http://127.0.0.1:3000;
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

   For the file address, use `proxy_set_header Host $http_host;`. Changing the host breaks signed file links. The app container must also be able to reach this address.

   Docker bypasses UFW rules for published ports. Keep `APP_BIND` and `MINIO_BIND` on `127.0.0.1` unless the proxy is on another machine.

## 2. Copy staging data (once, before go-live)

Do this before the first deploy. Keep `app` and `worker` stopped until step 6.

1. Export the staging database. This only reads from staging. The file contains customer data, so keep it private and delete it when finished.

   ```bash
   mysqldump -h <staging-host> -u <user> -p --single-transaction --no-tablespaces \
     --set-gtid-purged=OFF <staging-database> | gzip > staging.sql.gz
   ```

   Remove `--set-gtid-purged=OFF` if staging runs MariaDB.

2. Start the storage services and import into the empty production database.

   ```bash
   dc build app
   dc up -d --wait mysql redis minio
   dc run --rm minio-init
   gunzip -c staging.sql.gz | dc exec -T mysql sh -c \
     'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot "$MYSQL_DATABASE"'
   ```

3. Copy the files with [rclone](https://rclone.org/s3/). Configure two S3 remotes, `staging` and `production` (endpoint `http://127.0.0.1:9000`), and keep file names unchanged.

   ```bash
   rclone copy staging:<staging-bucket> production:<production-bucket> --progress
   rclone check staging:<staging-bucket> production:<production-bucket>
   ```

4. Apply missing migrations, then compare table counts with staging.

   ```bash
   dc run --rm migrate
   ```

5. Clean the imported data **before** starting the worker.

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

6. Run the first deploy.

   ```bash
   bash scripts/deploy-docker.sh
   ```

7. Test login, a chat, a file upload and a ticket attachment. Then switch the domain and register the Qontak webhook for the new server.

**Starting without staging data instead?** Skip this section, run the deploy, then run `dc run --rm app node_modules/.bin/tsx scripts/seed-rbac.ts` once and change the default `admin` password immediately.

## 3. Daily use

```bash
dc ps                        # status
dc logs -f --tail 100 app    # website logs
dc logs -f --tail 100 worker # job logs
dc restart app worker        # restart
bash scripts/deploy-docker.sh # deploy current code by hand
```

After changing `.env`, run the deploy script again. `dc restart` does not load new values.

Each image is about 1.6 GB. If disk space runs low, `docker image prune` removes only untagged images and keeps the current and previous versions.

> **Never run `dc down -v` on the server.** The `-v` permanently deletes the database, queue and uploaded files.

## 4. Backups

Each deploy saves the database to `backups/` and keeps the newest 14 files. These backups:

- are on the same server, so copy them somewhere else regularly
- are only made on deploy, so add a daily scheduled backup
- **do not include uploaded files**, so back up the MinIO bucket separately

## 5. Rollback

Return to the previous version without running migrations:

```bash
docker tag tta-crm:previous tta-crm:latest
dc up -d --no-build --no-deps --wait app worker
```

Then revert the bad change on `main`, otherwise the next deploy brings it back.

Migrations are not undone. If the new database structure is the problem, restore the backup from before that deploy. This **replaces the current database**, and everything saved since the backup is lost:

```bash
dc stop app worker
dc exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot -e "DROP DATABASE \`$MYSQL_DATABASE\`; CREATE DATABASE \`$MYSQL_DATABASE\`"'
gunzip -c backups/<file>.sql.gz | dc exec -T mysql sh -c \
  'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot "$MYSQL_DATABASE"'
dc up -d --no-build --no-deps --wait app worker
```

## 6. MinIO image

The official `minio/minio` images can no longer be pulled, so this setup uses `pgsty/minio`, a community-maintained build pinned to an exact version. To use an external S3 bucket instead, change the `AWS_*` values and remove the `minio` and `minio-init` services from `docker-compose.prod.yml` and `scripts/deploy-docker.sh`.
