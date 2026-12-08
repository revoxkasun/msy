#!/usr/bin/env bash
# Turn screencast frames (from record-cara-episode.cjs) into a 1440x900 MP4.
# Usage: ./make-video.sh <frames-dir> <out.mp4>
set -euo pipefail
dir=$1; out=$2
node -e '
const fs = require("fs"); const d = process.argv[1];
const t = JSON.parse(fs.readFileSync(d + "/times.json"));
let s = "";
for (let i = 0; i < t.length; i++) {
  const dur = i + 1 < t.length ? t[i + 1] - t[i] : 0.5;
  s += `file f${String(i).padStart(5, "0")}.jpg\nduration ${dur.toFixed(4)}\n`;
}
s += `file f${String(t.length - 1).padStart(5, "0")}.jpg\n`;
fs.writeFileSync(d + "/list.txt", s);
' "$dir"
ffmpeg -y -loglevel error -f concat -safe 0 -i "$dir/list.txt" \
  -vf fps=30,scale=1440:900,format=yuv420p -c:v libx264 -crf 18 -movflags +faststart "$out"
