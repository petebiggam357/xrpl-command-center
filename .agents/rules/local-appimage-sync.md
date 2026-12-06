# Local Linux AppImage Launcher Sync Rule

- **Never hardcode a versioned AppImage in the desktop launcher:** Keep `~/.local/share/applications/xrpl-command-center.desktop` pointing at `"/media/ptah/Files/XRPL Control Center/scripts/launch-latest-appimage.sh" %U`, which dynamically resolves the highest-version `XRPL-Command-Center-*-linux-x86_64.AppImage` in `release/`.
- **Preserve the dynamic launcher inside `electron/main.ts`:** `ensureLinuxDesktopIconIntegration()` must preserve `scripts/launch-latest-appimage.sh` when present instead of overwriting `Exec=` with a versioned `process.env.APPIMAGE` path.
- **Verify after every `npm run dist:linux` build:** After packaging a new Linux `.AppImage`, confirm `chmod +x` on the new binary and run `./scripts/launch-latest-appimage.sh --print-path` to verify it resolves to the newly built version so the user's tray/menu launcher always opens the latest build immediately without re-downloading.
