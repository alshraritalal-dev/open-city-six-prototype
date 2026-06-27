# Open City Six Prototype

Browser and Android prototype for an open-city 3D game concept built with Vite, Three.js, and Capacitor.

## Highlights

- Three.js city prototype with a Vite development workflow.
- Capacitor Android wrapper for producing a runnable APK from the web build.
- Windows helper scripts for local launch and Android build flow.
- Clean portfolio copy excludes generated builds, local logs, `node_modules`, and external IPA/APK artifacts.

## Tech Stack

- JavaScript
- Three.js
- Vite
- Capacitor Android
- Gradle / Android project wrapper

## Scripts

```powershell
npm install
npm run dev
npm run build
npm run android:sync
```

For Windows local launch:

```powershell
.\start-game.cmd
```

To build the Android debug APK from this source tree:

```powershell
.\build-android-apk.cmd
```

## Repository Layout

- `src` - game logic and styling.
- `index.html` - Vite entry page.
- `android` - Capacitor Android project. Generated web assets under `android/app/src/main/assets/public` are excluded and recreated by `npm run android:sync`.
- `capacitor.config.json` - native wrapper configuration.

## Notes

The original local workspace contained large generated APK/IPA files. They are intentionally excluded from this portfolio repository so the repo stays source-focused and suitable for GitHub.
