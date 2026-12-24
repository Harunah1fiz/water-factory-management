# Anasam Table Water — PythonAnywhere Deployment

This guide deploys the existing React/Vite interface and Django API on one PythonAnywhere domain. Django serves `/` and React's static bundle; Django API routes remain under `/api/`. This keeps session cookies and CSRF same-origin and avoids production CORS configuration.

## Before you start

- Keep a separate backup of any local business database. Never upload a real SQLite database to GitHub. Production's SQLite file is placed outside the Git checkout so `git pull` cannot replace/delete it.
- The repository's `backend/db.sqlite3` was already tracked. `.gitignore` cannot stop Git from tracking an existing file. Before committing, run `git rm --cached backend/db.sqlite3` (this keeps the local file) and verify `git status`. Rotate any secret that has ever been used outside development; the previous development key was in the repository.
- Migrations are additive and must be kept. Do not delete migrations or use Django's generic `flush`; for an intentional production data reset that preserves accounts, follow the guarded procedure in section 12.
- PythonAnywhere's free account uses its provided `yourusername.pythonanywhere.com` address. It is sufficient for a first deployment; the free tier has resource/usage limits and is not intended for high write concurrency. This app currently uses SQLite. Keep the database on PythonAnywhere's filesystem and back it up regularly; consider PythonAnywhere MySQL later only if it is available on your plan and concurrent writes become a problem (do not assume MySQL is enabled on a free account).
- The frontend currently has no URL-based page router, no actual upload endpoint/model, and no media files to map. Existing in-app page navigation remains unchanged. `/some/path` refreshes return the SPA entry point, but do not create new application pages.

For local development, run Django with `DJANGO_DEBUG=1` on `127.0.0.1:8000`, then run Vite from `ghajiwater-main` on port 3000. Vite proxies `/api/` to Django, so local session/CSRF requests remain same-origin too.

## 1. Create your PythonAnywhere account

1. Create/sign in to a PythonAnywhere account.
2. Note your username: the live URL will be `https://YOUR_USERNAME.pythonanywhere.com`.
3. Open a **Bash console**. Replace `YOUR_USERNAME` and the GitHub URL in all commands below. Do not paste secrets into GitHub or this guide.

## 2. Push the deployment-ready project from your computer

Vite 8 needs a recent Node.js release (20.19+ or 22.12+). On your development computer, build the existing frontend into the Django static source directory:

```powershell
cd "C:\Users\HP\Desktop\Anasam Table Water\ghajiwater-main"
npm ci
npm run build
```

This writes `backend/static/frontend/index.html` and its hashed assets. The generated bundle is deliberately in the project tree so PythonAnywhere does not need Node.js. Include it in the GitHub commit. From the repository root, first stop tracking the local database (the file remains on your computer), then commit the deployment files and your intended application changes:

```powershell
cd "C:\Users\HP\Desktop\Anasam Table Water"
git rm --cached --ignore-unmatch backend/db.sqlite3
git add .gitignore PYTHONANYWHERE_DEPLOYMENT.md backend/.env.example backend/requirements.txt backend/config/settings.py backend/config/urls.py backend/core/views.py ghajiwater-main/.env.example ghajiwater-main/src/services/api.ts ghajiwater-main/src/services/auth.ts ghajiwater-main/vite.config.ts backend/static/frontend
git add backend/core/models.py backend/core/serializers.py backend/core/urls.py backend/core/tests.py backend/core/permissions.py backend/core/migrations ghajiwater-main/src
git status
git commit -m "Prepare PythonAnywhere deployment"
git push -u origin HEAD
```

Review `git status` carefully. Include the existing application changes and required new migration/permission files that belong to your work, but **do not** add `.env` files, `backend/db.sqlite3`, `backend/.venv/`, `__pycache__`, or `backend/staticfiles/`. Commit and push to your GitHub repository using your normal workflow.

## 3. Clone the project on PythonAnywhere

In a PythonAnywhere Bash console:

```bash
cd ~
git clone https://github.com/YOUR_GITHUB_NAME/YOUR_REPOSITORY.git Anasam-Table-Water
cd ~/Anasam-Table-Water
```

For later releases, run `cd ~/Anasam-Table-Water && git pull` after pushing. Build the frontend on your computer and commit the generated `backend/static/frontend/` bundle before pulling.

## 4. Create a virtual environment and install backend packages

Select a PythonAnywhere-supported Python 3.12 version (3.11 also works with these dependency ranges):

```bash
mkvirtualenv --python=/usr/bin/python3.12 anasam-water
workon anasam-water
cd ~/Anasam-Table-Water/backend
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

The project requirements support Django 5.2 LTS, Django REST Framework, and `django-cors-headers`. The local workstation may use a newer Django version; production installs the supported 5.2 range.

## 5. Configure environment variables and WSGI

Create the PythonAnywhere web app using **Manual configuration** and Python 3.12. Open its WSGI configuration file from the **Web** tab. Replace its contents with the following after substituting your username and adding a newly generated secret. Generate one in a Bash console with `python -c 'import secrets; print(secrets.token_urlsafe(64))'`; copy the output directly into the WSGI file and never commit that file.

```python
import os
import sys

project_home = "/home/YOUR_USERNAME/Anasam-Table-Water"
backend_path = os.path.join(project_home, "backend")
if backend_path not in sys.path:
    sys.path.insert(0, backend_path)

os.environ["DJANGO_SETTINGS_MODULE"] = "config.settings"
os.environ["DJANGO_DEBUG"] = "0"
os.environ["DJANGO_SECRET_KEY"] = "PASTE_A_NEW_RANDOM_SECRET_HERE"
os.environ["DJANGO_ALLOWED_HOSTS"] = "YOUR_USERNAME.pythonanywhere.com"
os.environ["DJANGO_CSRF_TRUSTED_ORIGINS"] = "https://YOUR_USERNAME.pythonanywhere.com"
os.environ["DJANGO_CORS_ALLOWED_ORIGINS"] = ""
os.environ["DJANGO_DATABASE_NAME"] = "/home/YOUR_USERNAME/.local/share/anasam/db.sqlite3"
os.environ["DJANGO_MEDIA_ROOT"] = "/home/YOUR_USERNAME/Anasam-Table-Water/backend/media"
os.environ["DJANGO_SECURE_SSL_REDIRECT"] = "1"
os.environ["DJANGO_SECURE_HSTS_SECONDS"] = "3600"
os.environ["DJANGO_LOG_LEVEL"] = "INFO"

from django.core.wsgi import get_wsgi_application
application = get_wsgi_application()
```

The WSGI file is outside the cloned repository and is the production environment-variable store. The same values may be configured through PythonAnywhere's environment-variable UI if available on your account; do not put actual values in `backend/.env.example`. HTTPS proxy detection, secure session cookies, and secure CSRF cookies are configured in Django settings. Keep the app on HTTPS.

In the **Web** tab, set **Virtualenv** to:

```text
/home/YOUR_USERNAME/.virtualenvs/anasam-water
```

## 6. Database and initial owner account

This deployment uses SQLite, matching the app's existing Django database engine. The file lives outside the Git checkout at `/home/YOUR_USERNAME/.local/share/anasam/db.sqlite3`, so later pulls cannot overwrite it. Create the directory before migrating. Do not copy a working/business database into the repository. For a new empty production database, apply the existing migrations:

```bash
workon anasam-water
cd ~/Anasam-Table-Water/backend
mkdir -p ~/.local/share/anasam
python manage.py check
python manage.py migrate
python manage.py showmigrations
```

Create an admin login, then link it to an active owner staff profile. The API intentionally rejects users without a linked staff profile, so creating only a Django superuser is not enough to use the React app:

```bash
python manage.py createsuperuser
python manage.py shell
```

At the Python prompt, substitute the exact username and owner name used for the superuser:

```python
from django.contrib.auth import get_user_model
from django.utils import timezone
from core.models import StaffMember
user = get_user_model().objects.get(username="YOUR_OWNER_USERNAME")
StaffMember.objects.get_or_create(user=user, defaults={"name": "Owner Name", "role": "owner", "role_label": "Owner", "department": "Management", "status": "active", "joined_date": timezone.localdate()})
exit()
```

After first login, create additional users through the existing Staff screen so each has a linked account and role. Keep backups before schema upgrades. `migrate` applies pending migrations; it does not erase existing rows.

If you already have real data in the workstation SQLite database, do not replace it casually. Make a private backup and plan a one-time, verified data migration separately; do not commit the database file to GitHub. If an existing PythonAnywhere deployment stores SQLite under the checkout, back it up and copy it to the external path before pulling a commit that removes `backend/db.sqlite3`, then point WSGI at the external file.

## 7. Collect Django and React static files

The generated React bundle must exist at `backend/static/frontend/` (verify `index.html` is present). Collect Django admin and frontend assets:

```bash
cd ~/Anasam-Table-Water/backend
python manage.py collectstatic --noinput
```

The Vite index references `/static/frontend/...`; `STATICFILES_DIRS` includes `backend/static` and `STATIC_ROOT` is `backend/staticfiles`.

## 8. Create/configure the PythonAnywhere web app

1. In the **Web** tab choose **Add a new web app**.
2. Select your `YOUR_USERNAME.pythonanywhere.com` hostname, **Manual configuration**, and Python 3.12. Do not choose a paid custom domain or a Node/Docker option.
3. Set the virtualenv path as shown above.
4. Set the WSGI file to the file containing the configuration in Step 5.
5. Add static mapping **URL** `/static/` → **Directory** `/home/YOUR_USERNAME/Anasam-Table-Water/backend/staticfiles`.
6. No media mapping is needed now because the app has no uploaded files. If upload support is added later, first implement validation and authorization, then map `/media/` to `/home/YOUR_USERNAME/Anasam-Table-Water/backend/media`.
7. Save the page settings.

## 9. Validate and reload

In the Bash console, with the virtualenv active and from `backend`:

```bash
python manage.py check --deploy
python manage.py makemigrations --check --dry-run
python manage.py test
python manage.py collectstatic --noinput
```

`check --deploy` must see the production variables from the WSGI process only if you explicitly export them in the console too; if it reports missing secret/hosts, export the same values in that console before running it. The check does not alter the database. The app intentionally does not opt into HSTS for all subdomains or browser preload on PythonAnywhere's shared domain; those two advisories can remain. `makemigrations --check --dry-run` must say no changes detected. Tests use Django's test database.

Return to the **Web** tab and click **Reload**. Visit `https://YOUR_USERNAME.pythonanywhere.com/`, sign in with the linked owner account, test dashboard loading and representative create/update actions, then reload the page and open `/api/me/` in the same browser session. `/api/me/` should return the logged-in user; an unauthenticated request should be rejected. Check PythonAnywhere's error log if anything fails.

## 10. Troubleshooting

- **Bad Request (400):** add the exact hostname (without scheme/path) to `DJANGO_ALLOWED_HOSTS`, save WSGI, and reload.
- **CSRF verification failed:** set `DJANGO_CSRF_TRUSTED_ORIGINS` to the exact HTTPS origin including `https://`; ensure both the app and API are on the same hostname and reload.
- **Insecure redirect loop:** verify `SECURE_PROXY_SSL_HEADER` remains configured and the PythonAnywhere HTTPS site is being used. Set `DJANGO_SECURE_SSL_REDIRECT=0` temporarily only to diagnose proxy configuration, then restore HTTPS redirect.
- **Static assets are 404:** build locally and push `backend/static/frontend/`, rerun `collectstatic`, and confirm the Web tab's `/static/` mapping points to `backend/staticfiles`.
- **Root says frontend build missing:** the generated `backend/static/frontend/index.html` was not included in the GitHub push.
- **Login says no linked staff profile / API returns 403:** create or activate the linked `StaffMember` for the Django user; check its `role` and `status`.
- **API/database errors after deployment:** inspect the error log, confirm the WSGI database path is writable and matches the migration command path, then run `showmigrations`. Back up before any recovery operation; do not delete the SQLite database or migrations.
- **Large/slow SQLite writes:** keep SQLite for a small, low-concurrency deployment. Back up first and evaluate the PythonAnywhere MySQL service before migrating if simultaneous writes become frequent.
- **Vite build fails locally:** use Node.js 20.19+ or 22.12+, run `npm ci` from `ghajiwater-main`, and review the first build error rather than uploading an old bundle.

## 11. Existing factory upgrade: daily truck distribution (core 0013 and 0014)

This is an upgrade, not a fresh installation. Do not run database reset, seed, fake migration or initial-user commands.

1. Rehearse first on a private, separate copy of the live SQLite database and the same Django environment as production. Check the configured database name: the console does not automatically inherit the WSGI environment. Check whether the source has core 0012 or 0013 applied. Apply outstanding migrations in sequence, without faking 0013. Record finished stock, historic truck receipts, legacy dispatch counts and open trips. Check for conflicting truck/driver assignments; the truck's assigned driver is used for new trips.
2. Release the Django source, migration and matching built frontend together. To rebuild locally, run `npm run lint` then `npm run build` in the frontend directory. Do not include the local SQLite file.
3. At cutover stop writes and take a new, verified SQLite backup outside the checkout. With the correct virtual environment and WSGI variables exported, from the backend directory:

   ```bash
   python manage.py check --deploy
   python manage.py showmigrations core
   python manage.py migrate --plan
   # Review the plan and the DB path before running:
   python manage.py migrate --noinput
   python manage.py collectstatic --noinput
   ```

4. Reload the web application, refresh all browser tabs and compare historical records, financial totals and stock against the backup before reopening for staff. Unreconciled legacy estimates are not booked as actual expenses. Previous capacity is unknown for legacy trips. A manager or owner should close open legacy trips through **Close legacy trip**; never re-dispatch them.
5. Under **Trucks & Dispatch → Fleet, routes & rates**, verify drivers, assignments and capacities, enter real routes and prices, and check both commission rules (initially ₦3 per sold bag each). No route prices are inferred from historical free text. Verify role restrictions with actual staff profiles in staging.
6. **Record Individual Trip** deducts only new stock. **Complete trip** records sold, returned, damaged, missing and carried stock. Keep bags on board only when they will leave on another trip; return good bags at the final stop if unloaded. Only save a draft after the last trip: a draft locks that truck/day against new trips. Select truck and Lagos date, reconcile, submit and finalize. Use **Refresh** to pick up another staff member's updates. Transfers and customer credit reduce physical cash due. Enter deductions only once and use receipt references; without a shared reference the system cannot identify independently retyped expenses.
7. **Record Daily Distribution** is for cumulative entry, not a second sale. After completing any open trips, choose the truck and business date. Enter the whole day, including recorded trips. The form shows what has already been posted and what will change. Use one cumulative line per route and actual price. Leave unknown trip counts blank. Only management can backdate or override prices. No internet is needed to keep a paper log; reconnect before entering the day in the app.
8. **Save Distribution** posts stock only. To also submit the financial statement, select **Reconcile and submit now** and enter deductions and receipts. Otherwise choose **Reconcile** from the saved row later. Daily entry closes individual loading for that date. Use **View** to inspect real trips; do not manufacture trips for bulk-only days.
9. Only owners void statements. Voiding releases the trips, not inventory. For an incorrect daily total, after voiding any active statement, an owner or manager uses **Correct** and supplies a reason. This preserves the original version and posts only the stock difference. Totals cannot erase completed trip quantities. Investigate conflicting source records and later opening balances rather than entering a second sale. Never repost a truck sale as a direct sale.

Rollback: keep writes stopped. If no new operations have occurred, restore the verified pre-upgrade backup with the previous code and static bundle, reload and recheck totals. After new operations, preserve the current database and reconcile/export those changes before recovery; do not reverse 0013 or 0014 or restore an older database over new business records.

## 12. Intentional production reset while preserving accounts

This permanently removes business data, admin history, and active sessions. It preserves Django users, `StaffMember` profiles and roles, groups, permissions, content types, and the schema/migration history. Do not use this as a rollback or migration repair.

1. Stop staff writes and make a fresh, verified SQLite backup outside the repository. Confirm the production database path in the PythonAnywhere WSGI file.
2. Push and pull the version containing `core/management/commands/reset_business_data.py`. Activate the web app's virtualenv and enter the backend directory:

   ```bash
   workon anasam-water
   cd ~/Anasam-Table-Water/backend
   ```

3. Export the exact `DJANGO_DATABASE_NAME` value from WSGI into this console. The shell does not inherit WSGI variables. Then apply the pending migration and collect static files. Migration `0016` changes the default only; an existing stock-account row is unchanged until the reset deletes it.

   ```bash
   export DJANGO_DATABASE_NAME="/home/YOUR_USERNAME/.local/share/anasam/db.sqlite3"
   python manage.py migrate
   python manage.py collectstatic --noinput
   ```

4. Run the command with no options first. This is a dry run: it prints the database path and record counts without deleting anything. Stop if that path or the counts do not match production:

   ```bash
   python manage.py reset_business_data
   ```

5. Only after verifying the dry run, rerun with the exact path it printed and the required confirmation token:

   ```bash
   python manage.py reset_business_data \
     --confirm RESET-BUSINESS-DATA \
     --confirm-db "/home/YOUR_USERNAME/.local/share/anasam/db.sqlite3"
   ```

   The command uses a transaction and refuses a path mismatch or protected records it cannot safely remove. If it reports an error, do not bypass it with SQL.

6. Re-enter the factory configuration, routes, trucks, drivers, and business records as needed. The finished-stock account is lazily recreated with an opening stock of zero bags. Petty cash starts with a zero opening balance. Run `python manage.py check`, confirm users can still sign in, then reload the web app.
