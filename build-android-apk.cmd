@echo off
setlocal
cd /d "%~dp0"

set "NODE_OPTIONS=--use-system-ca"
set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
set "ANDROID_SDK_ROOT=%ANDROID_HOME%"
set "JAVA_HOME=C:\Program Files\Android\Android Studio\jbr"
set "PATH=%JAVA_HOME%\bin;%ANDROID_HOME%\platform-tools;%ANDROID_HOME%\cmdline-tools\latest\bin;%PATH%"
set "BUILD_DRIVE=Z:"

if not exist "%ANDROID_HOME%\platform-tools\adb.exe" (
  echo Android SDK was not found at:
  echo %ANDROID_HOME%
  pause
  exit /b 1
)

if not exist node_modules (
  echo Installing dependencies...
  call npm.cmd install
  if errorlevel 1 exit /b 1
)

echo Building web assets...
call npm.cmd run build
if errorlevel 1 exit /b 1

echo Syncing Android project...
call npx.cmd cap sync android
if errorlevel 1 exit /b 1

echo Building Android APK...
subst %BUILD_DRIVE% >nul 2>nul
if not errorlevel 1 (
  echo Drive %BUILD_DRIVE% is already in use. Edit BUILD_DRIVE in this file and try again.
  pause
  exit /b 1
)

subst %BUILD_DRIVE% "%~dp0."
pushd %BUILD_DRIVE%\android
call gradlew.bat assembleDebug --offline
set "BUILD_STATUS=%ERRORLEVEL%"
popd
subst %BUILD_DRIVE% /D
if not "%BUILD_STATUS%"=="0" exit /b %BUILD_STATUS%

copy /Y "android\app\build\outputs\apk\debug\app-debug.apk" "OpenCitySix-android-debug.apk" >nul

echo.
echo APK created:
echo %~dp0OpenCitySix-android-debug.apk
pause
