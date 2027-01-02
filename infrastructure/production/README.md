# bProp on one Linux server: runbook

Everything runs with Docker Compose on one server (ADR-0004). Only the proxy is open to the internet, on ports
80 and 443. Certificates are issued and renewed by themselves.

| Name | What answers |
|---|---|
| `APP_HOST` | The web app and the API |
| `AUTH_HOST` | The sign-in server. Its administration is closed from outside |
| `FILES_HOST` | Short-lived signed links to uploaded documents, nothing else |

## Before the first install

These are the owner's choices and accounts; nothing here makes them for you.

- A Linux server with Docker Engine and the Compose plugin: 4 CPU cores, 8 GB of memory, 100 GB of disk. An idle
  install uses about 2.1 GB of memory; the sign-in server and the virus scanner take most of it.
- A firewall that opens only 22 (from your own addresses), 80 and 443.
- A domain, with the three names above pointing at the server.
- A mail provider login for sign-in mail, storage on another machine for backups, and an uptime service that gives
  you a check address and tells you when calls to it stop (a grace time of 15 minutes suits the schedule below).
- A map provider whose terms allow public use. Without one the maps show boundaries on a plain background.

## First install

```sh
git clone https://github.com/bstBizEra/proptech.git /opt/bprop
cd /opt/bprop/infrastructure/production
./ops.sh init        # writes .env with fresh secrets
nano .env            # fill in the first part
docker compose up -d --build --wait
```

Keep a copy of `.env` somewhere safe that is not this server. Without `RESTIC_PASSWORD` the backups cannot be read.

The mail settings are read only when the sign-in server starts for the first time. To change them later:
`./ops.sh kcadm update realms/proptech -s 'smtpServer.host=...'` (same for `port`, `from`, `user`, `password`).

### Two staff administrators

Staff decisions need two people, so create two named accounts. Repeat this for each:

```sh
./ops.sh kcadm create users -r proptech -s username=NAME@DOMAIN -s email=NAME@DOMAIN -s emailVerified=true -s enabled=true
./ops.sh kcadm add-roles -r proptech --uusername NAME@DOMAIN --rolename platform_admin
```

Each person opens the sign-in page, chooses "Forgot password" to set their own password, and then sets up an
authenticator app when the staff desk asks for it. Until then the desk stays closed. They give every other staff
role inside the app, where one proposes and the other approves.

### Plans and the free trial

While no plan is offered, every service is free. Before you open to the public, one administrator signs in and adds the
plan under Subscriptions: its services, price, length, free trial (7 or 14 days) and how to pay.

### Daily backup and the alert

`crontab -e`, as the user that runs Docker:

```
15 1 * * *   /opt/bprop/infrastructure/production/ops.sh backup >> /var/log/bprop-backup.log 2>&1
*/5 * * * *  /opt/bprop/infrastructure/production/ops.sh check  >> /var/log/bprop-check.log 2>&1
```

The check covers every service, the app with its database, sign-in, disk space (below 85% used) and a good backup in
the last 26 hours. It calls `ALERT_PING_URL` only when all of that is well. So the uptime service also tells you when
the whole server is down. Run `./ops.sh backup` once by hand, then `./ops.sh check`, and make sure a first call arrived.

## Update

```sh
cd /opt/bprop && ./infrastructure/production/ops.sh backup
git fetch && git checkout <commit that passed CI on main>
cd infrastructure/production && docker compose up -d --build --wait && ./ops.sh check
```

Migrations run before the new API starts. If one fails, the old data is unchanged and the API stays stopped: go back.

## Go back

Check out the previous commit and run the same `docker compose up` line. If that stops at the `setup` step, the update
had changed the database: run `docker compose build` and then `./ops.sh restore` (below) to go back to the backup from
before the update. Work saved since that backup is lost, so decide quickly after an update.

The sign-in realm file is read only on the first start. When an update changes it, the release note says which
`kcadm` command brings a running server up to date.

## Restore

`./ops.sh restore` replaces everything on the server with the latest backup. On a new server: install as above with the
old `.env`, then run it. The CI test restores the small test data set in under a minute; the target is 4 hours.

Older copies: `docker compose run --rm backup sh -c '. /opt/bprop/env.sh; restic snapshots'`, then
`./ops.sh restore <snapshot>`. Try a restore on a spare machine every three months.

## When something is wrong

| Sign | First step |
|---|---|
| The alert arrives | `./ops.sh check` names each problem; `docker compose ps` and `docker compose logs --tail 100 <service>` say more |
| The disk fills up | `docker system prune` removes old images; documents live in the `storage` volume and only grow |
| Uploads are refused | The virus scanner is down or still loading: `docker compose logs clamav` |
| A staff member lost their phone | See "lost phone" in `../keycloak/README.md`; run the commands with `./ops.sh kcadm` |
| A secret leaked | Change it in `.env`, then `docker compose up -d`. Exceptions: `POSTGRES_PASSWORD` and `WEB_CLIENT_SECRET` must also be changed inside the database (`ALTER ROLE postgres PASSWORD`) and the sign-in server (`kcadm update clients/<id> -s secret=`). Never change `S3_ENCRYPTION_KEY`: stored files would become unreadable |

## What this setup does not do

One server means a failure stops the service until it is repaired or restored, and up to a day of work can be lost.
ADR-0004 says when to move on.
