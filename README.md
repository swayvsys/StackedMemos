<p align="center">
  <img src="assets/readme-banner.png" alt="StackedMemos — Homelab-First Android Client for Memos" width="100%" />
</p>

<p align="center">
  <a href="https://github.com/swayvsys/StackedMemos/releases/latest"><img src="https://img.shields.io/github/v/release/swayvsys/StackedMemos?style=flat-square&color=22c55e&label=Release" alt="Latest Release" /></a>
  <a href="https://github.com/swayvsys/StackedMemos/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/swayvsys/StackedMemos/ci.yml?branch=main&style=flat-square&label=CI" alt="CI" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-3b82f6?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white" alt="Android" />
  <img src="https://img.shields.io/badge/Memos-v0.24%20%26%2026.x-18181b?style=flat-square" alt="Memos v0.24 & 26.x" />
  <img src="https://img.shields.io/badge/Trackers-0-22c55e?style=flat-square" alt="Zero Trackers" />
</p>

<p align="center">
  <strong>A homelab-first, open-source Android client for self-hosted <a href="https://github.com/usememos/memos">Memos</a> servers (<code>v0.24</code> &amp; <code>26.x</code>).</strong><br/>
  Zero trackers. Zero proprietary SDKs. Built for people who keep their notes behind private Root CAs or WireGuard VPNs.
</p>

---

## Screenshots

### Core Workflow & Homelab Networking

<table>
  <tr>
    <td align="center" valign="top" width="33%">
      <img src="fastlane/metadata/android/en-US/images/phoneScreenshots/1_home.jpg" width="230" alt="Clean Feed & Quick Capture" /><br/>
      <strong>Clean Feed &amp; Quick Capture</strong><br/>
      <sub>Timeline with date &amp; tag filters, inline editor, multi-image grid &amp; offline outbox</sub>
    </td>
    <td align="center" valign="top" width="33%">
      <img src="fastlane/metadata/android/en-US/images/phoneScreenshots/3_wireguard.jpg" width="230" alt="1-Tap WireGuard & Private CA" /><br/>
      <strong>1-Tap WireGuard &amp; Private CA</strong><br/>
      <sub>Opt-in VPN toggle in the header, Step-CA / user CA trust &amp; storage controls</sub>
    </td>
    <td align="center" valign="top" width="33%">
      <img src="fastlane/metadata/android/en-US/images/phoneScreenshots/4_onboarding.jpg" width="230" alt="Fast Self-Hosted Setup" /><br/>
      <strong>Fast Self-Hosted Setup</strong><br/>
      <sub>Connect via URL + Personal Access Token with live EN / DE switch</sub>
    </td>
  </tr>
</table>

### 14 Built-in Themes (Ops, DevOps & Retro-IT)

<table>
  <tr>
    <td align="center" valign="top" width="33%">
      <img src="fastlane/metadata/android/en-US/images/phoneScreenshots/2_themes.jpg" width="230" alt="Live Theme Switcher" /><br/>
      <strong>Live Theme Switcher</strong><br/>
      <sub>2 clean dark themes + 12 monospace Ops, Cloud &amp; Cyber themes</sub>
    </td>
    <td align="center" valign="top" width="33%">
      <img src="fastlane/metadata/android/en-US/images/phoneScreenshots/5_proxmox_theme.jpg" width="230" alt="Proxmox / Homelab Theme" /><br/>
      <strong>Proxmox / Homelab (<code>PVE</code>)</strong><br/>
      <sub>Amber PVE terminal accents, custom prompt &amp; monospace feed</sub>
    </td>
    <td align="center" valign="top" width="33%">
      <img src="fastlane/metadata/android/en-US/images/phoneScreenshots/6_secops_theme.jpg" width="230" alt="Red Team / SecOps Theme" /><br/>
      <strong>Red Team / SecOps (<code>SEC</code>)</strong><br/>
      <sub>Crimson SOC console palette, sharp pane radii &amp; Kali-style header</sub>
    </td>
  </tr>
</table>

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
- **Lean FOSS Builds** — ABI-split R8 release APKs (`arm64-v8a` ~29 MB, `armeabi-v7a` ~23 MB, `x86_64` ~31 MB) with no Firebase, analytics, or Google Play Services.

---

## Installation

### 1. Obtainium *(recommended — automatic updates)*

<p>
  <a href="https://apps.obtainium.imranr.dev/redirect?r=obtainium://app/%7B%22id%22%3A%22io.github.swayvsys.stackedmemos%22%2C%22url%22%3A%22https%3A%2F%2Fgithub.com%2Fswayvsys%2FStackedMemos%22%2C%22author%22%3A%22swayvsys%22%2C%22name%22%3A%22StackedMemos%22%7D">
    <img src="assets/badge_obtainium.png" width="180" alt="Get it on Obtainium" />
  </a>
</p>

Tap the badge above on your Android device to import **StackedMemos** directly into [Obtainium](https://github.com/ImranR98/Obtainium) (automatically selects the matching ABI APK and delivers future GitHub release updates), or add `https://github.com/swayvsys/StackedMemos` manually inside Obtainium.

### 2. Direct APK Download (GitHub Releases)
Download the signed APK for your device architecture from the [Releases](https://github.com/swayvsys/StackedMemos/releases) page (SHA-256 checksums included in `SHA256SUMS.txt`):
- **`arm64-v8a`** — modern Android smartphones & tablets *(most devices)*
- **`armeabi-v7a`** — older 32-bit ARM devices
- **`x86_64`** — Android emulators & Chromebooks

### 3. F-Droid *(in preparation)*
- Fastlane store metadata (`fastlane/metadata/android/en-US` and `de-DE`) is included in this repository for official F-Droid packaging.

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

The ABI-split release APKs are generated at `android/app/build/outputs/apk/release/app-*-release.apk`.

---

## License

[MIT](./LICENSE) © 2026 swayvsys
