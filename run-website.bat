@echo off
rem Try the website edition on this computer: sign-in, plans, the account page.
rem It keeps its own data in data\website-test, so your progress in the local app isn't touched.
rem Sensei uses the Gemini key in .env, so replies cost a little, as on the real website.
cd /d "%~dp0"
if not exist .venv (
    echo Creating virtual environment...
    python -m venv .venv
)
echo Checking packages...
.venv\Scripts\python.exe -m pip install --quiet --disable-pip-version-check -r requirements.txt

set TUTOR_MODE=cloud
set TUTOR_DATA_DIR=data\website-test
set TUTOR_COOKIE_SECURE=0
set TUTOR_PUBLIC_URL=http://127.0.0.1:8002
set TUTOR_SIGNIN_LINK_ON_PAGE=1

echo.
echo  The website opens at http://127.0.0.1:8002
echo  Type any email address there. No email is sent: the page shows an
echo  "Open the sign-in link" button (the link is also printed in this window).
echo  Close this window to stop the website.
echo.
start "" http://127.0.0.1:8002
.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8002
