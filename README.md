# StackedMemos

[![CI](https://github.com/swayvsys/StackedMemos/actions/workflows/ci.yml/badge.svg)](https://github.com/swayvsys/StackedMemos/actions/workflows/ci.yml)

**A homelab-first, open-source mobile client for self-hosted [Memos](https://github.com/usememos/memos) servers (`v0.24` & `26.x`).**

Zero trackers. Zero proprietary SDKs. Built specifically for people who keep their notes inside their own homelab behind private Root CAs or WireGuard VPNs.

---

## Screenshots

<p align="center">
  <img src="fastlane/metadata/android/en-US/images/phoneScreenshots/1_home.jpg" width="220" alt="Home feed with WireGuard VPN toggle" />
  <img src="fastlane/metadata/android/en-US/images/phoneScreenshots/5_proxmox_theme.jpg" width="220" alt="Proxmox / Homelab theme" />
  <img src="fastlane/metadata/android/en-US/images/phoneScreenshots/6_secops_theme.jpg" width="220" alt="Red Team / SecOps theme" />
</p>
<p align="center">
  <img src="fastlane/metadata/android/en-US/images/phoneScreenshots/2_themes.jpg" width="220" alt="Appearance picker with 14 IT and dark themes" />
  <img src="fastlane/metadata/android/en-US/images/phoneScreenshots/3_wireguard.jpg" width="220" alt="WireGuard VPN toggle and storage settings" />
  <img src="fastlane/metadata/android/en-US/images/phoneScreenshots/4_onboarding.jpg" width="220" alt="Onboarding screen with EN/DE language toggle" />
</p>

---

## Key Features

- **Homelab-First Networking** — Supports HTTPS with **private / user-installed Root CAs** (e.g. Step-CA, mkcert) as well as local HTTP IPs via custom Android `network_security_config.xml`.
- **1-Tap WireGuard VPN Toggle** *(opt-in)* — Optional shield button right in the header to toggle your official WireGuard tunnel before syncing (long-press opens WireGuard).
- **14 Themes (12 IT / Ops / Cyber / Retro Themes)** — Switch live between:
  - *Classic & Web*: Memos Obsidian (default), Soft Graphite
  - *Ops, Cloud & Homelab*: Sysadmin Terminal (`OPS`), DevOps Pipeline (`CI/CD`), Proxmox / Homelab (`PVE`), Cisco / NetOps (`NET`), Nordic Cloud / SRE (`SRE`), Ansible / Neovim (`IAC`)
  - *Cyber, Hacker & Retro-IT*: Red Team / SecOps (`SEC`), Zero-Day / Matrix (`0DAY`), Synthwave / Cyberdeck (`DECK`), Amber Mainframe (`TTY`), Blue Screen / BIOS (`BIOS`), Vim / Gruvbox Retro (`VIM`)
  - All 12 IT themes include monospace typography, sharp pane radii, and custom theme-specific header status / editor prompts.
- **Bilingual UI (EN / DE)** — English default with instant live switching to German in Onboarding & App Settings.
- **Dual-API Compatibility** — Auto-detects modern Memos `26.x` (`/api/...`) and legacy `v0.24.x` (`/api/v1/...`).
- **Offline Outbox & Auto-Sync** — Capture memos and attachments offline; queued items upload automatically when your server is reachable again.
- **Full Mobile Workflow** — Android Share Intent receiver, camera/gallery/file attachments, inline memo editing, tag renaming/merging, Markdown & JSON export, link preview cards, Personal Access Token management, and live admin panels (Members, System, SSO).
- **Lean FOSS Build** — Optimized `arm64-v8a` + R8 release APK (~29 MB) with no Firebase, analytics, or Google Play Services.

---

## Installation

### 1. GitHub Releases / Obtainium *(recommended)*
Download the latest signed APK from the [Releases](https://github.com/swayvsys/StackedMemos/releases) page, or add this repository directly to [Obtainium](https://github.com/ImranR98/Obtainium) for automatic updates.

### 2. IzzyOnDroid / F-Droid
- Fastlane store metadata (`fastlane/metadata/android/`) is included in this repository for IzzyOnDroid and F-Droid distribution.

---

## Security & Transparency Notes

- **`network_security_config.xml`**: Explicitly enables `user` trust anchors and cleartext HTTP so self-hosters can connect to private Step-CA instances or LAN IPs (`http://192.168.x.x:5230`). If your Memos instance is exposed over public HTTPS, always use `https://`.
- **WireGuard Integration**: Uses the official WireGuard Android app's documented remote control broadcast API (`com.wireguard.android.action.SET_TUNNEL_UP` / `DOWN`). Disabled by default — enable it in **Settings → App Settings → WireGuard VPN Toggle** and grant permission once in WireGuard (*Settings → Advanced → Allow remote control apps*).
- **Credentials**: Server URL and Personal Access Token are stored locally on-device only and are sent exclusively to the server you configure.

---

## Development & Tests

```bash
npm ci
npm test
npx expo-doctor
```

### Build from Source (Android)

```bash
npx expo prebuild --platform android --clean
cd android
./gradlew assembleRelease
```

The release APK is generated at `android/app/build/outputs/apk/release/app-release.apk`.

---

## License

[MIT](./LICENSE) © 2026 swayvsys
