# YTAnalytics Studio

A local YouTube analytics, monetization estimator, timestamped transcript & hook analyzer, and AI-ready export studio.

## Features
- **Flexible Multi-Link Input**: Paste single videos, Shorts, playlists, channel URLs (`@handle`, `/channel/`, `/c/`, `/user/`), or multiple mixed links at once.
- **Zero-Setup Hybrid Engine**: Works immediately with no API key via `yt-dlp` + `youtube-transcript-api`, with optional YouTube Data API v3 key support for faster bulk channel scans.
- **Channel Deep-Dive**: Average & median views, engagement rate, views-to-subscriber ratio, upload cadence, Shorts vs. Long-form split, and automatic outlier/viral video detection (`>=1.8x` channel median).
- **Revenue & Monetization Estimator**: Niche-calibrated RPM **ranges** (Finance, Tech/SaaS, Business, Education, Gaming, etc.) with custom Min–Max RPM range overrides, AdSense min–max ranges, Shorts vs. Long-form split, and sponsorship estimates.
- **Timestamped Scripts & Hook Analyzer**: Searchable `[MM:SS]` transcripts with clickable YouTube timestamp jumps, 30s & 60s opening hook extraction, speaking pace (WPM), keyword/phrase frequency, and chapters.
- **AI Export Studio**: 1-click Copy AI Prompt (with 5 built-in comparison templates + token counter), plus `.md`, `.json`, `.csv`, and `.zip` bundles (including downloaded HD thumbnails + `.txt` timestamped scripts).

## Run on Another Machine

### Prerequisites
- **Python 3.10+**
- **Node.js 18+** (with `npm`)
- **Git**

### Clone & Launch (One Command)
```bash
git clone https://github.com/khawajayy/YTToolPersonal.git
cd YTToolPersonal
```

**Windows (PowerShell):**
```powershell
.\start.ps1
```

**macOS / Linux:**
```bash
chmod +x start.sh
./start.sh
```

Both scripts automatically create `backend/.venv`, install Python & npm dependencies on the first run, and start the app. Then open **http://localhost:5173** in your browser.
