# FolioPress Standalone Desktop App (.exe / .app)

Build a double-clickable standalone desktop application that launches FolioPress directly with zero terminal or VS Code needed.

## Windows (.exe)
1. Make sure Node.js (v20+) is installed once on your build PC.
2. Double-click `desktop/build-windows.bat` (or run `cd desktop && npm install && npm run build:exe`).
3. Your standalone portable executable and installer are generated in `desktop/release/`.
   - Copy `FolioPress 1.0.0.exe` (portable) or install via `FolioPress Setup 1.0.0.exe`.

## macOS (.app / .dmg)
1. Run `chmod +x desktop/build-mac.command` once, then double-click it (or run `cd desktop && npm install && npm run build:mac`).
2. Your `.dmg` and `.app` bundle are generated in `desktop/release/`.

## Using AI Features in the Standalone Desktop App
Place a `.env` file containing `GEMINI_API_KEY=your_key_here` right next to the portable `.exe` (or inside your OS app data folder for FolioPress) to enable AI summaries, study guides, and understanding checks.
