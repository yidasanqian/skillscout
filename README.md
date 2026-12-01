<div align="center">

# SkillScout

The cross-platform desktop GUI for the open agent skills tool — `npx skills`.

Search, install, preview, update, and remove Claude Code, Codex, and Cursor agent skills on Windows, macOS, and Linux.

[![Release](https://img.shields.io/github/v/release/yidasanqian/skillscout?color=0F766E)](https://github.com/yidasanqian/skillscout/releases/latest)
[![Tauri](https://img.shields.io/badge/Tauri-v2-24C8DB?logo=tauri&logoColor=white)](https://tauri.app/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=111111)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Platform](https://img.shields.io/badge/Platform-macOS%20%7C%20Windows%20%7C%20Linux-0F766E)](#release)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](#license)

[中文](README.zh-CN.md)

**[⬇ Download the latest release](https://github.com/yidasanqian/skillscout/releases/latest)**
macOS · Windows · Linux

![SkillScout Preview](docs/assets/preview-en.png)

</div>

SkillScout is a cross-platform desktop GUI (Windows / macOS / Linux) for `npx skills`, the open agent skills tool. It helps you browse skills.sh leaderboards, search, install, inspect, update, remove, and troubleshoot AI Agent skills from a visual desktop interface.

Upstream: the open agent skills tool — `npx skills`, official CLI [vercel-labs/skills](https://github.com/vercel-labs/skills), skills directory [skills.sh](https://skills.sh).

## Download

| Platform | Package |
| --- | --- |
| macOS (universal, Intel + Apple silicon) | `SkillScout_<version>_universal.dmg` |
| Windows x64 | `SkillScout_<version>_x64-setup.exe` |
| Windows arm64 | `SkillScout_<version>_arm64-setup.exe` |
| Linux x64 | `SkillScout_<version>_amd64.AppImage` |
| Linux arm64 | `SkillScout_<version>_aarch64.AppImage` |

Every release also attaches `SHA256SUMS.txt` with the SHA256 of every bundle, so you can check what you downloaded before running it.

## Why SkillScout

- **Cross-platform desktop app**: built with Tauri v2 for macOS, Windows, and Linux.
- **Built for `npx skills`**: provides a desktop GUI for the open agent skills tool while executing the official `npx skills` commands instead of redefining install behavior.
- **Explicit install target**: project-scoped installs require a concrete target project directory, so skills are not accidentally installed into the app directory.
- **Safer Agent selection**: only detected Agents are preselected; unavailable targets are not selected automatically.
- **Discovery and preview stay in the app**: leaderboard and search results open the skills.sh skill page inside the app, so you can inspect a skill before installing it.
- **One place for the proxy**: app updates, skill installs / updates, and leaderboard requests share the network proxy from settings, so proxied environments no longer need system or git-wide configuration.
- **Visible command execution**: installation opens the command log and streams stdout / stderr in real time.
- **Decoupled persistent logs**: command results are written to the OS app log directory through the official Tauri log plugin.

## Features

- Checks local Node.js, npx, and `skills` CLI availability.
- Loads the official agent catalog and only preselects detected agents.
- Browses skills.sh leaderboards with trending / hot views, paged loading, a 5-minute local cache, and a retry hint when rate limited.
- Searches installable skills through `npx skills find`; results can be installed directly or previewed as a skills.sh page inside the app.
- Supports both global and project-scoped installation; project installs require an explicit target project directory.
- Opens the command log after installation starts and streams stdout / stderr in real time.
- Lists installed skills and supports update / remove actions.
- Previews a skill as a file tree: directory tree on the left, rendered Markdown, text, and scripts on the right; 512 KB per-file cap with path traversal protection.
- Configures a network proxy in settings, shared by app updates, skill installs / updates, and leaderboard requests.
- Writes persistent command logs to the OS app log directory through the official Tauri log plugin.
- Builds desktop bundles for macOS, Windows, and Linux through GitHub Actions.
- Provides Chinese / English UI.

## Requirements

- Node.js and npx
- Rust toolchain
- Network access to npm and skill source repositories (configure a proxy in settings when needed)

## Development

```bash
npm install
npm run tauri:dev
```

`npm run tauri:dev` starts the full Tauri desktop app with frontend hot reload. `npm run dev` only starts the Vite frontend server; Tauri API calls will fail without the desktop runtime.

Useful checks:

```bash
npm run typecheck
cargo test --manifest-path src-tauri/Cargo.toml
npm run tauri:build
```

## Install Scope

SkillScout follows the official `npx skills` CLI semantics:

- Global install: installs into the selected Agent's user-level skills directory.
- Project install: runs `npx skills add` from the explicitly selected target project directory, not from the SkillScout app directory.

If an Agent is not detected, SkillScout does not preselect it as an install target.

## Network Proxy

Set the address under Settings → General → Network proxy, for example `127.0.0.1:7890`. `http://` is assumed when the scheme is omitted, and http / https / socks4 / socks5 / socks5h are accepted.

The same value is applied to three paths:

- App updates (Tauri updater).
- Skill installs and updates: injected into the `npx skills` child process so git, npm and Node requests use it; per-host proxy entries already present in `~/.gitconfig` still take precedence.
- skills.sh leaderboard requests.

## Logs

SkillScout exposes two log surfaces:

- UI command log: streams live output while install, update, and remove commands run.
- Persistent command log: writes command results to the OS app log directory through the official Tauri log plugin.

The command log file is named `commands.log` and is written to:

| Platform | Path |
|----------|------|
| macOS | `~/Library/Logs/com.skillscout.desktop/commands.log` |
| Windows | `%LOCALAPPDATA%\com.skillscout.desktop\logs\commands.log` |
| Linux | `$XDG_DATA_HOME/com.skillscout.desktop/logs/commands.log`, or `~/.local/share/com.skillscout.desktop/logs/commands.log` when `XDG_DATA_HOME` is not set |

## Stack

- Tauri v2
- Rust
- React 19
- TypeScript
- Vite
- official `npx skills` CLI

## Release

This repository includes a GitHub Actions release workflow. Pushing a `v*` tag or manually dispatching the workflow builds desktop bundles for macOS, Windows, and Linux; tag builds also create a draft release and upload the Tauri updater `latest.json` asset.

In-app updates are available starting with `v0.1.1`; an installed `v0.1.0` build does not include the updater and cannot update itself to `v0.1.1`.

Release bundles are built by GitHub Actions. Because the project has not yet integrated platform code signing and notarization, operating systems may show warnings such as "unverified developer" or "unknown publisher". This means the OS cannot verify the publisher identity; only download builds from this repository's GitHub Releases, and continue only after confirming the source is trusted.

When the operating system shows a security warning:

- macOS: after the first launch is blocked, open System Settings > Privacy & Security, then choose to open the app from the security notice.
- Windows: if SmartScreen shows an unknown publisher warning, confirm the file came from this repository's Releases, then choose More info and continue running it.
- Linux: run the `.AppImage` build (x64 or arm64) directly; in-app updates replace the AppImage in place. If the desktop environment blocks launch, allow the file to run as a program in file properties.

## Verifying your download

Each release attaches `SHA256SUMS.txt` with the SHA256 of every bundle. Check the file you downloaded before running it:

```bash
# macOS
shasum -a 256 -c SHA256SUMS.txt

# Linux
sha256sum -c SHA256SUMS.txt

# Windows: compare the printed hash with the matching line in SHA256SUMS.txt
certutil -hashfile SkillScout_<version>_x64-setup.exe SHA256
```

## License

MIT. See [LICENSE](LICENSE).
