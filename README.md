# Odin Dev Toolkit

**Developer Utility Suite** — 20 essential tools, 100% client-side, offline-ready PWA.

![Theme: Deep Valhalla](https://img.shields.io/badge/theme-Deep%20Valhalla-020617?style=flat-square&labelColor=020617&color=eab308)
![Offline Ready](https://img.shields.io/badge/offline-ready-22c55e?style=flat-square)
![No Backend](https://img.shields.io/badge/backend-none-dc2626?style=flat-square)

---

## Tools

| # | Tool | Description |
|---|------|-------------|
| 1 | **Productive Timer** | Focus timer with session planning (todo/actual), daily session log & Markdown export |
| 2 | **Regex Tester** | Real-time matching, color-coded groups, common patterns cheatsheet |
| 3 | **QR Code Engine** | Generate QR codes with size control, download as PNG |
| 4 | **JSON Formatter** | Beautify/Minify with instant validation, an **error locator** (exact line, column, highlighted character, hint, "Go to error" and one-click fix for invisible/curly characters from copy-paste), plus Form View, Table View, a JSON Structure tree (search, collapse, breadcrumb) and a live JSON Preview — edit JSON as a form or table |
| 5 | **XML Formatter** | Beautify/Minify with instant validation & line indicators |
| 6 | **Diff Checker** | Compare two JSON/XML payloads and highlight added/removed/changed lines |
| 7 | **Password Guard** | Secure generation with entropy meter (uses `crypto.getRandomValues`) |
| 8 | **Model Generator** | JSON → C#, Go, Python & PHP classes/structs/dataclasses |
| 9 | **JWT Explorer** | Local-only JWT decoder with color-coded Header, Payload & Signature panels, plus token signing (HS256, RS256, ES256) |
| 10 | **Image Shrink** | Resize & compress images via Canvas API, export as WebP, JPEG, or PNG — no uploads |
| 11 | **Case Converter** | Transform text to UPPERCASE, lowercase, camelCase, PascalCase, snake_case, kebab-case & Title Case |
| 12 | **Flex/Grid Lab** | Interactive visual playground for CSS Flexbox & Grid with live preview & code generation |
| 13 | **Base64 Codec** | Encode/decode text & files to Base64 with MIME type detection |
| 14 | **URL Encoder** | Encode/decode URL strings with percent-encoding (encodeURI/encodeURIComponent) |
| 15 | **Timestamp Converter** | Convert between Unix timestamps (seconds/milliseconds) and human-readable dates |
| 16 | **UUID Generator** | Generate cryptographically secure UUIDs (v4) with bulk generation & format options |
| 17 | **Hash Generator** | Generate SHA-256 hashes and HMAC-SHA256 signatures using Web Crypto API |
| 18 | **YAML Converter** | Convert between YAML and JSON formats with JSONPath query support |
| 19 | **Key Pair Generator** | Ed25519 (OpenSSH), RSA 2048/4096 & ECDSA P-256 keys in PEM or JWK via Web Crypto API — kept in memory only. For development and testing; generate production keys on your own machine |
| 20 | **Signature Builder** | Combine your own parameters into a string-to-sign with a template, then sign it: RSA (PKCS#1 v1.5 / PSS), ECDSA P-256, Ed25519 or HMAC. Includes SNAP BI presets |

## Tech Stack

- **HTML5** + **Tailwind CSS** (Local Standalone)
- **Alpine.js** for reactive state management
- **Prism.js** for syntax highlighting (JSON, XML/Markup, C#, Go, Python, PHP)
- **Lucide Icons**
- **QRCode Generator** (qrcode-generator)
- **js-yaml** for YAML parsing and output
- **Inter** & **JetBrains Mono** fonts, self-hosted
- **Web Audio API** for Productive timer sounds
- **Canvas API** for client-side image processing

## Quick Start

```bash
# Clone & open
git clone https://github.com/noerarief23/Odin-Dev-Toolkit.git
cd Odin-Dev-Toolkit

# Serve locally (any static server works)
npx serve .
# or
python -m http.server 8000
```

Then open `http://localhost:8000` (or simply open `index.html` directly).

**Live Demo:** [noerarief23.github.io/Odin-Dev-Toolkit](https://noerarief23.github.io/Odin-Dev-Toolkit/)

## Features

- **Pomodoro Session Log** — Plan tasks before each focus session, record actuals after completion, download daily log as Markdown
- **Sticky Input** — JSON, XML, Diff, Model Generator, Regex and QR inputs persist in `sessionStorage` across refreshes; the eraser button in the sidebar clears them
- **Keyboard Shortcuts** — `Ctrl+1` through `Ctrl+8` to switch tools (first 8 tools)
- **PWA Installable** — Add to home screen, works offline via Service Worker
- **100% Client-Side** — No data ever leaves your browser, all processing is local
- **"Deep Valhalla" Theme** — Dark Slate-950 with Gold-500 and Crimson-600 accents, glassmorphism effects
- **Browser Notifications** — Get alerted when Productive timer ends, even in another tab
- **Drag & Drop** — Drop images directly into Image Shrink
- **Color-Coded JWT** — Header (gold), Payload (emerald), Signature (sky) panels with Prism JSON highlighting

## Project Structure

```
├── index.html              # Main app shell with all 20 tool panels
├── manifest.json           # PWA manifest
├── sw.js                   # Service worker (network-first, offline fallback)
├── _test.js                # Unit tests (node _test.js)
├── _e2e.js                 # Browser tests for all tools (node _e2e.js, needs Playwright)
├── css/
│   └── valhalla.css        # Deep Valhalla theme & component styles
├── js/
│   └── odin.js             # Core logic (Odin.JWT, Odin.ImageShrink, Odin.CaseConverter, etc.)
├── vendor/                 # All dependencies bundled locally
│   ├── alpine.min.js
│   ├── tailwindcss.js
│   ├── prism.js + prism.css + language modules
│   ├── qrcode.min.js
│   ├── js-yaml.min.js
│   ├── fonts/
│   └── lucide.min.js
└── icons/
    └── icon-odin.png
```

## License

MIT