#!/usr/bin/env bash
# CLAUDE.md §5.3: YouTube media must never be downloaded. Fail if any downloader library appears.
set -euo pipefail
PATTERN='yt-dlp|yt_dlp|youtube-dl|youtube_dl|pytube|ytdl-core|ytdl_core|@distube/ytdl|youtubei\.js|node-ytdl|pafy'
if git grep -nIiE "$PATTERN" -- . ':!scripts/scan-media-downloaders.sh' ':!CLAUDE.md' ':!docs/**' ; then
  echo "✗ YouTube downloader reference found. See CLAUDE.md §5.3." >&2
  exit 1
fi
echo "✓ no YouTube downloader libraries"
