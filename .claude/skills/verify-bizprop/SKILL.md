---
name: verify-bizprop
description: Launch and drive the BizProp+ (PropTech) web app on Windows - real Keycloak sign-in, asset registration, indicative valuation and the result page - through the repo's own Playwright E2E specs, and keep screenshots, traces and database rows as proof. Use it to prove a web or API change works for a user, not just in unit tests.
---

# Verify BizProp+ (web)

The web app (Next.js on :3000, with its BFF) talks to the FastAPI API (:8000), PostGIS (:5433), Keycloak (:8080), S3 (SeaweedFS, :8333), ClamAV (:3310) and the OCR service (:8884). The containers are shared dev infrastructure, started once with `scripts\local-windows.ps1`. The API and web are processes on the host.

Everything below runs in PowerShell from the repository root through one helper:

```powershell
.\.claude\skills\verify-bizprop\verify.ps1 doctor|launch|drive|cleanup [-Spec <name>] [-Grep <regex>]
```

State and evidence live in `%LOCALAPPDATA%\bizprop-verify\`, outside the repo, so a worktree or a cleanup never loses them.

## Isolation: one instance, shared data

Only one instance can run. Keycloak's `proptech-web` client accepts one origin (`http://localhost:3000/auth/callback`, from `PROPTECH_WEB_ORIGIN`), the ports are fixed, and every checkout and worktree shares the same PostgreSQL, Keycloak and S3. So:

- Run `doctor` first. It names the process on each port and says whether `verify.ps1` started it.
- **Never stop an instance you did not start.** The user often keeps one running from the main checkout. `launch` refuses when a port is taken, and `cleanup` stops only the PIDs that `launch` recorded.
- When a foreign instance is up, either ask the user to stop it, or drive it as is, but only if `doctor` shows it runs the code you mean to prove (same checkout and commit). Say in your report which instance you drove.
- `launch` runs `alembic upgrade head` from this checkout on the shared database. A branch with a new migration moves the database for every checkout. A database already ahead of this checkout makes the upgrade fail. That is a reason to stop and report, never to downgrade.
- Other agent sessions start their own instance on the same ports, sometimes seconds after one stops. `launch` re-checks the ports after the build and fails if a listener is not a child of what it started. Never "win" the ports by stopping the other session's processes: wait, or ask the user.
- Runs add rows (assets, deeds, valuations, market prices) to the shared dev database. The specs use per-run numbers, so repeated runs do not collide. Nothing deletes them.

## Launch

First time on a machine, once, from the checkout that will own the secrets:

```powershell
.\scripts\local-windows.ps1 setup    # creates infrastructure\compose\.env, starts containers, migrates, loads S3 + reference data, installs packages
```

Then, from the checkout to verify (a worktree reuses the main checkout's `.env` automatically):

```powershell
.\.claude\skills\verify-bizprop\verify.ps1 launch
```

`launch` starts the containers if Keycloak is down, runs migrations, `uv sync`, `pnpm install`, a production `next build`, then starts uvicorn on :8000 and `next start` on :3000 as hidden processes. It records their PIDs and the build (commit plus a digest of uncommitted tracked changes) in `instance.json`. It is ready when it ends by printing `doctor` with `verdict : READY`. Expect 2 to 4 minutes, mostly the web build. Server logs go to `%LOCALAPPDATA%\bizprop-verify\instance\` until cleanup.

If `uv` reports "`.venv` ... is not a valid Python environment", an earlier `uv sync` was interrupted. Delete that `.venv` folder (in `database\` or `apps\api\`) and launch again.

The valuer journeys need `valuer.test` and `analyst.test` to be valuation officers. The Playwright global setup grants that on every `drive` (idempotent), so no extra step is needed.

## Doctor

```powershell
.\.claude\skills\verify-bizprop\verify.ps1 doctor
```

It is read-only. It checks the four containers, the Keycloak realm, API `/health` (and its valuation model version), reference provinces (setup loaded them), web `/` and the `/auth/login` redirect. It names the owner of :8000 and :3000 and, for an instance it started, whether its build still matches this checkout. Anything but `verdict : READY` means: do not drive yet. `build : STALE` means the code changed since `launch`: run `cleanup` then `launch`.

## Drive

Driving reuses the E2E specs in `apps/web/e2e/`. They sign in through the real Keycloak page (`#username`, `#password`, `#kc-login`) and assert on `data-testid` handles and Lao accessible names, never coordinates.

```powershell
.\.claude\skills\verify-bizprop\verify.ps1 drive -Spec valuation -Grep "registers land; the valuation|reviewer verifies|records market prices|six questions"
```

`-Spec` is a file name in `apps/web/e2e/` without `.spec.ts`. `-Grep` picks tests by title. Specs run serially and share state between tests (the asset id, the zone), so pick a prefix of a spec's tests, never a test from the middle on its own. `drive` runs the desktop project with Microsoft Edge (`CHROMIUM_PATH`; no Playwright browser download is needed), reduced motion, a trace and a screenshot for every test. Its exit code is Playwright's.

The feature map in [features/README.md](features/README.md) lists what each spec proves and the exact `-Grep` for each journey. Read the feature's file before driving it. To prove something no spec covers yet, add the test to the matching spec in `apps/web/e2e/` in your change (it then runs in CI too), and drive that.

## Evidence

Each `drive` writes `%LOCALAPPDATA%\bizprop-verify\runs\<yyyyMMdd-HHmmss>-<spec>\`, which contains:

- `doctor.txt`: which instance was driven, its ports and its build.
- `playwright.txt`: each test with pass or fail and its time.
- `playwright\<test>\test-finished-<n>.png`: the last screen of each page open when the test ends, one file per page. The highest number is usually the page the test ended on, such as the valuation result page in the "six questions" folder. `trace.zip` holds every action with before and after DOM snapshots and network calls (`npx -y pnpm@10.28.0 exec playwright show-trace <trace.zip>` from `apps\web`).
- `db-rows.txt`: rows written during the run, read back from PostgreSQL: each new `asset.asset` (asset code) and `valuation.evaluation` (number, outcome, value, currency). This is the side-effect proof: the screen said it, and the database holds it.
- `api.log`, `web.log`: server logs, only when `launch` started the instance.
- `summary.txt`: spec, grep, exit code, screenshot count and build.

Proof standards:
- Drive the user's path: the Keycloak page, the BFF and the real API. Calling `/bff/...` from the page is acceptable only for setup steps that another role performs, which the specs already do.
- Report the action and the resulting state: the screenshot, plus the matching row in `db-rows.txt`.
- No mocks. Every service is real.
- A pass on a foreign instance proves only the code that instance runs. Name it.

## Cleanup

```powershell
.\.claude\skills\verify-bizprop\verify.ps1 cleanup
```

It stops the recorded PIDs and their child processes (`taskkill /T`), stops the containers only if `launch` started them, and removes `instance.json` and the instance logs. It never touches a process it did not start, and never removes `runs\`. Run it after every failed `launch` as well. If it reports a port still held, check `doctor` before the next launch.

## Helpers

- `verify.ps1` (this folder): the four steps above. It reads secrets only through `scripts\local-windows.ps1 env` and never prints them.
- `scripts\local-windows.ps1 env`: sets the app variables in the current PowerShell process. `PROPTECH_ENV_FILE` points it at another checkout's `.env`.
