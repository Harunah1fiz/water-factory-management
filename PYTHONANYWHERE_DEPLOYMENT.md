# Anasam Table Water — PythonAnywhere Deployment

This guide deploys the existing React/Vite interface and Django API on one PythonAnywhere domain. Django serves `/` and React's static bundle; Django API routes remain under `/api/`. This keeps session cookies and CSRF same-origin and avoids production CORS configuration.

## Before you start

- Keep a separate backup of any local business database. Never upload a real SQLite database to GitHub. Production's SQLite file is placed outside the Git checkout so `git pull` cannot replace/delete it.
- The repository's `backend/db.sqlite3` was already tracked. `.gitignore` cannot stop Git from tracking an existing file. Before committing, run `git rm --cached backend/db.sqlite3` (this keeps the local file) and verify `git status`. Rotate any secret that has ever been used outside development; the previous development key was in the repository.
- Migrations `0001`–`0012` are additive and must be kept. Do not delete migrations or run `flush`/database reset commands.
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
