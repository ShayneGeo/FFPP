@echo off
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0"
title FireFamilyPlus Pro - FireFamilyPlus Pro 3.0

rem No powershell.exe, pwsh.exe, .ps1 files or administrator changes.
rem Uses an approved existing Python or a portable runtime under AppData.
set "VGOV_MODE=%~1"
if /I "%VGOV_MODE%"=="--diagnose" (set "VGOV_DESC=FEMS connection diagnostic") else (set "VGOV_DESC=local application")

echo.
echo =============================================================
echo    FIREFAMILYPLUS PRO - FireFamilyPlus Pro 3.0
 echo    Local Python runtime; no PowerShell scripts
 echo =============================================================
echo.

set "APP_DIR=%~dp0"
set "PY_EXE="
set "PY_CMD="
set "VGOV_HOME=%LOCALAPPDATA%\FireFamilyPlusPro_Runtime"
if not defined LOCALAPPDATA set "VGOV_HOME=%TEMP%\FireFamilyPlusPro_Runtime"
set "RUNTIME_DIR=%VGOV_HOME%\python-3.12.10-amd64"
set "DOWNLOAD_DIR=%VGOV_HOME%\downloads"
set "DOWNLOAD_FILE=%DOWNLOAD_DIR%\python-3.12.10-embed-amd64.zip"
set "PYTHON_URL=https://www.python.org/ftp/python/3.12.10/python-3.12.10-embed-amd64.zip"

rem FireFamilyPlus Pro 3.0 can also reuse the official runtime from an existing VGOV1 installation.
if defined LOCALAPPDATA if exist "%LOCALAPPDATA%\FireWeatherExplorer_VGOV1\python-3.12.10-amd64\python.exe" (
    set "PY_EXE=%LOCALAPPDATA%\FireWeatherExplorer_VGOV1\python-3.12.10-amd64\python.exe"
    echo Reusing FireFamilyPlus Pro VGOV1 portable Python.
    goto :launch
)

rem Use the portable runtime if available.
if exist "%RUNTIME_DIR%\python.exe" (
    set "PY_EXE=%RUNTIME_DIR%\python.exe"
    echo Found FireFamilyPlus Pro portable Python.
    goto :launch
)
if defined LOCALAPPDATA if exist "%LOCALAPPDATA%\DraftingAtlas\python-3.12.10-amd64\python.exe" (
    set "PY_EXE=%LOCALAPPDATA%\DraftingAtlas\python-3.12.10-amd64\python.exe"
    echo Reusing Drafting Atlas portable Python.
    goto :launch
)

rem A preinstalled Python is equally fine if it supports the standard library.
where py.exe >nul 2>nul
if not errorlevel 1 (
    py.exe -3 -c "import sys,http.server; assert sys.version_info >= (3,10)" >nul 2>nul
    if not errorlevel 1 (
        set "PY_CMD=py.exe -3"
        echo Found an existing Python via py.exe.
        goto :launch
    )
)
where python.exe >nul 2>nul
if not errorlevel 1 (
    python.exe -c "import sys,http.server; assert sys.version_info >= (3,10)" >nul 2>nul
    if not errorlevel 1 (
        set "PY_EXE=python.exe"
        echo Found an existing Python installation.
        goto :launch
    )
)

echo First launch: no compatible Python was found.
echo Downloading Python 3.12.10 into your own Windows AppData folder.
echo No system-wide Python install or administrator access is required.
echo HTTPS certificate verification remains enabled.
echo.
if not exist "%DOWNLOAD_DIR%" mkdir "%DOWNLOAD_DIR%" >nul 2>nul
if not exist "%RUNTIME_DIR%" mkdir "%RUNTIME_DIR%" >nul 2>nul
if not exist "%DOWNLOAD_DIR%" goto :download_failure
if not exist "%RUNTIME_DIR%" goto :download_failure
where curl.exe >nul 2>nul
if errorlevel 1 goto :download_failure
where tar.exe >nul 2>nul
if errorlevel 1 goto :tar_failure

curl.exe --location --fail --show-error --retry 2 --connect-timeout 25 --max-time 240 --output "%DOWNLOAD_FILE%" --url "%PYTHON_URL%"
if errorlevel 1 goto :download_failure

echo Extracting private Python runtime...
tar.exe -xf "%DOWNLOAD_FILE%" -C "%RUNTIME_DIR%"
if errorlevel 1 goto :tar_failure
if not exist "%RUNTIME_DIR%\python.exe" goto :download_failure
set "PY_EXE=%RUNTIME_DIR%\python.exe"

:launch
echo.
if /I "%VGOV_MODE%"=="--diagnose" (
    echo Running real FEMS connectivity tests...
) else (
    echo App address: http://127.0.0.1:8777/ - Pro 3.0
    echo Keep this window open while using the app.
    echo Runs as a standalone FireFamilyPlus Pro application.
)
echo.
if defined PY_CMD (
    %PY_CMD% "%APP_DIR%app\server.py" %*
) else (
    "%PY_EXE%" "%APP_DIR%app\server.py" %*
)
set "VGOV_EXIT=%ERRORLEVEL%"
if not "%VGOV_EXIT%"=="0" (
    echo.
    echo FireFamilyPlus Pro 3.0 exited with error %VGOV_EXIT%.
    echo Check the specific error above. If this is a managed government
    echo computer, your agency may need to approve Python or FEMS access.
)
echo.
pause
exit /b %VGOV_EXIT%

:tar_failure
echo.
echo ERROR: Windows tar.exe is missing, blocked or could not extract Python.
echo Ask IT for an approved Python 3.10+ runtime. No security-policy changes needed.
goto :fail

:download_failure
echo.
echo ERROR: Could not obtain portable Python from python.org.
echo If a compatible Python installation is available, use it
 echo or ask IT for an approved Python installation.
echo The organization may block downloads/executables even without .ps1.
goto :fail

:fail
echo.
pause
exit /b 1
