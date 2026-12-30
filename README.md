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
  Zero trackers. Zero proprietary SDKs. Built for private Root CAs, WireGuard VPNs, and people who actually run their own stack.
</p>

<p align="center">
  <a href="#-screenshots">Screenshots</a> &middot;
  <a href="#-why-stackedmemos">Why StackedMemos</a> &middot;
  <a href="#-prerequisites-self-hosted-memos">Prerequisites</a> &middot;
  <a href="#-installation">Install</a> &middot;
  <a href="#-quick-setup">Quick Setup</a> &middot;
  <a href="#-security--transparency">Security</a>
</p>

<p align="center">
  <a href="https://apps.obtainium.imranr.dev/redirect?r=obtainium://app/%7B%22id%22%3A%22io.github.swayvsys.stackedmemos%22%2C%22url%22%3A%22https%3A%2F%2Fgithub.com%2Fswayvsys%2FStackedMemos%22%2C%22author%22%3A%22swayvsys%22%2C%22name%22%3A%22StackedMemos%22%7D">
    <img src="assets/badge_obtainium.png" width="190" alt="Get it on Obtainium" />
  </a><br/>
  <sub>or download signed APKs directly from <a href="https://github.com/swayvsys/StackedMemos/releases/latest">GitHub Releases</a></sub>
</p>

> [!IMPORTANT]
> **StackedMemos is a client app — it requires a running, self-hosted [Memos](https://github.com/usememos/memos) instance (`v0.24.x` or `26.x`)** reachable over your LAN, WireGuard/VPN, or HTTPS. It does not include a built-in cloud service or standalone local-only database.
> New to Memos? Start with the [Official Memos Deployment Guide](https://usememos.com/docs/deploy) (Docker, Docker Compose, Kubernetes &amp; binary) or browse the [Memos Docs](https://usememos.com/docs).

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

## Why StackedMemos?

| Feature | What it gives you |
| --- | --- |
| **Private Root CA & LAN HTTP** | Trusts user-installed CA certificates (Step-CA, mkcert, internal PKI) and local LAN HTTP IPs out of the box via custom `network_security_config.xml`. |
| **1-Tap WireGuard Toggle** | Optional shield button in the header to bring up your official WireGuard tunnel before syncing (long-press opens WireGuard). |
| **14 Built-in Themes** | Instant live switching between 2 clean dark themes and 12 monospace Ops, Cloud, Cyber & Retro-IT themes with custom prompts and sharp pane radii. |
| **Dual-API Support** | Auto-detects modern Memos `26.x` (`/api/...`) and legacy `v0.24.x` (`/api/v1/...`) servers automatically. |
| **Offline Outbox & Auto-Sync** | Capture memos and attachments while offline; queued items flush automatically in FIFO order once your server is reachable again. |
| **Multi-Server Profiles & App Lock** | Switch between multiple Memos instances (e.g. Homelab & Work) from the header and lock the app with biometrics or device PIN + configurable timeout. |
| **Advanced 3-Tab Editor** | Open any memo in a full-screen, theme-aware **View / Editor / Markdown** modal with nested checklists, collapsible `Completed (N)`, block reorder/indent, and a Markdown toolbar with Undo. |
| **Rich Mobile Workflow** | Pin memos, emoji reactions, threaded comments, interactive synced checkboxes, Android Quick-Capture shortcuts & Quick Settings tile, Share Sheet target, multi-image grid & lightbox, inline video player, inline editing, tag renaming/merging, Markdown & JSON export, link preview cards, PAT management, and live admin panels (Members, System diagnostics with ping latency, SSO). |
| **Bilingual UI (EN / DE)** | English default with instant live switching to German in Onboarding & App Settings. |
| **Lean & Private FOSS** | ABI-split R8 release APKs (~23–31 MB) with zero trackers, ads, analytics, Firebase, or Google Play Services. |

<details>
<summary><strong>Browse all 14 built-in themes</strong></summary>

<br/>

| Category | Theme | Badge |
| --- | --- | :---: |
| Classic & Web | Memos Obsidian *(default)* | — |
| Classic & Web | Soft Graphite (Classic) | — |
| Ops, Cloud & Homelab | Sysadmin Terminal | `OPS` |
| Ops, Cloud & Homelab | DevOps Pipeline | `CI/CD` |
| Ops, Cloud & Homelab | Proxmox / Homelab | `PVE` |
| Ops, Cloud & Homelab | Cisco / NetOps | `NET` |
| Ops, Cloud & Homelab | Nordic Cloud / SRE | `SRE` |
| Ops, Cloud & Homelab | Ansible / Neovim | `IAC` |
| Cyber, Hacker & Retro-IT | Red Team / SecOps | `SEC` |
| Cyber, Hacker & Retro-IT | Zero-Day / Matrix | `0DAY` |
| Cyber, Hacker & Retro-IT | Synthwave / Cyberdeck | `DECK` |
| Cyber, Hacker & Retro-IT | Amber Mainframe | `TTY` |
| Cyber, Hacker & Retro-IT | Blue Screen / BIOS | `BIOS` |
| Cyber, Hacker & Retro-IT | Vim / Gruvbox Retro | `VIM` |

</details>

---

## Prerequisites: Self-Hosted Memos

Before connecting StackedMemos, make sure you have your own Memos server running on your network or VPS:

- **Memos Source Repository:** [github.com/usememos/memos](https://github.com/usememos/memos)
- **Installation & Deployment Guide:** [usememos.com/docs/deploy](https://usememos.com/docs/deploy) *(Docker, Docker Compose, Kubernetes, standalone binary)*
- **Official Documentation:** [usememos.com/docs](https://usememos.com/docs)

<details>
<summary><strong>Quick 1-command Memos Docker setup</strong></summary>

<br/>

```bash
docker run -d \
  --name memos \
  -p 5230:5230 \
  -v ~/.memos:/var/opt/memos \
  neosmemo/memos:stable
```

Open `http://localhost:5230` to create your admin account, then generate a Personal Access Token in Memos settings. For Docker Compose, reverse proxy, and Kubernetes examples, follow the [official Memos deployment guide](https://usememos.com/docs/deploy).

</details>

---

## Installation

### 1. Obtainium *(recommended — automatic updates)*

<p>
  <a href="https://apps.obtainium.imranr.dev/redirect?r=obtainium://app/%7B%22id%22%3A%22io.github.swayvsys.stackedmemos%22%2C%22url%22%3A%22https%3A%2F%2Fgithub.com%2Fswayvsys%2FStackedMemos%22%2C%22author%22%3A%22swayvsys%22%2C%22name%22%3A%22StackedMemos%22%7D">
    <img src="assets/badge_obtainium.png" width="180" alt="Get it on Obtainium" />
  </a>
</p>

Tap the badge above on your Android device to import **StackedMemos** directly into [Obtainium](https://github.com/ImranR98/Obtainium) (automatically picks the right ABI APK and delivers future GitHub release updates), or add `https://github.com/swayvsys/StackedMemos` manually inside Obtainium.

### 2. Direct APK Download (GitHub Releases)

Download the signed APK matching your device architecture from the [Releases](https://github.com/swayvsys/StackedMemos/releases) page (SHA-256 checksums included in `SHA256SUMS.txt`):

| Architecture | Size | Recommended for |
| --- | :---: | --- |
| **`arm64-v8a`** | ~29 MB | Modern Android phones & tablets *(most devices)* |
| **`armeabi-v7a`** | ~23 MB | Older 32-bit ARM Android devices |
| **`x86_64`** | ~31 MB | Android emulators & Chromebooks |

### 3. F-Droid *(planned)*

Fastlane store metadata (`fastlane/metadata/android/en-US` and `de-DE`) is already included in this repository for future F-Droid submission.

---

## Quick Setup

1. Open your Memos web UI → **Settings → My Account → Access Tokens** and create a Personal Access Token.
2. Open **StackedMemos**, pick your language (`EN` / `DE`), and enter your server URL (e.g. `https://memos.example.com` or `http://192.168.x.x:5230`) along with your token.
3. *(Optional — Private CA)* If your server uses a self-signed or private Root CA (e.g. Step-CA, mkcert), install the Root CA certificate in Android's user certificate store — StackedMemos trusts it automatically.
4. *(Optional — WireGuard)* Enable **Settings → App Settings → WireGuard VPN Toggle**, enter your exact tunnel name, and allow remote control once inside the official WireGuard app (*Settings → Advanced → Allow remote control apps*).

---

## Security & Transparency

- **`network_security_config.xml`**: Explicitly enables `user` trust anchors and cleartext HTTP so self-hosters can connect to private Step-CA instances or LAN IPs (`http://192.168.x.x:5230`). If your Memos instance is exposed over the public internet, always use `https://`.
- **WireGuard Integration**: Uses the official WireGuard Android app's documented remote control broadcast API (`com.wireguard.android.action.SET_TUNNEL_UP` / `DOWN`). Disabled by default (strictly opt-in).
- **Local-Only Credentials**: Server URL and Personal Access Token stay on-device in local app storage and are sent exclusively to the server you configure.
- **Zero Trackers**: No analytics, crash reporters, advertising SDKs, Firebase, or Google Play Services.

---

## Development & Building

```bash
npm ci
npm test
npx expo-doctor
```

<details>
<summary><strong>Build from Source (Android)</strong></summary>

<br/>

```bash
npx expo prebuild --platform android --clean
cd android
./gradlew assembleRelease
```

The ABI-split release APKs are generated at `android/app/build/outputs/apk/release/app-*-release.apk`.

</details>

---

## Disclaimer & License

StackedMemos is an independent, community-built third-party Android client and is **not affiliated with** [`usememos/memos`](https://github.com/usememos/memos).

Licensed under the [MIT License](./LICENSE) © 2026 swayvsys. If StackedMemos improves your homelab workflow, consider leaving a star or opening an issue/PR!
