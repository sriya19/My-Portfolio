#!/usr/bin/env bash
# Cleans up the first intro clip with ffmpeg. Re-run after replacing the source.
#   - holds the first settled frame over the half-second crash zoom
#   - stops at 6.5 s, before the jump cut at 6.79 s
#   - crops away the watermark (top of the frame) to a 4:5 picture
#   - slows the voice by 5% (the most that still sounds natural)
#   - high-pass at 80 Hz and two-pass loudness normalisation to -16 LUFS with peaks under -1.5 dBTP
# No noise reduction: the noise floor in the pauses is about -53 dB, which is already quiet.
set -euo pipefail
SRC="${1:-src/video/intro-original.mp4}"
OUT="${2:-assets/video/intro-v1-cleaned.mp4}"
END=6.50
TEMPO=0.95
AF_PRE="atrim=0:${END},asetpts=PTS-STARTPTS,highpass=f=80,atempo=${TEMPO},afade=t=out:st=6.72:d=0.1"

# Pass 1: measure loudness of the trimmed, filtered voice.
STATS=$(ffmpeg -hide_banner -nostats -i "$SRC" -af "${AF_PRE},loudnorm=I=-16:TP=-2.0:LRA=7:print_format=json" -f null - 2>&1 | sed -n '/^{/,/^}/p')
val() { echo "$STATS" | python3 -c "import json,sys; print(json.load(sys.stdin)['$1'])"; }
I=$(val input_i); TP=$(val input_tp); LRA=$(val input_lra); TH=$(val input_thresh); OFF=$(val target_offset)
echo "measured: I=${I} LUFS, TP=${TP} dBTP, LRA=${LRA}"

# Pass 2: apply it, and build the picture.
mkdir -p "$(dirname "$OUT")"
ffmpeg -hide_banner -loglevel error -y -i "$SRC" -filter_complex "
  [0:v]split[a][b];
  [a][b]freezeframes=first=0:last=11:replace=12,trim=0:${END},setpts=(PTS-STARTPTS)/${TEMPO},
       crop=800:1000:0:96,scale=640:800:flags=lanczos,fade=t=out:st=6.64:d=0.2,format=yuv420p[v];
  [0:a]${AF_PRE},loudnorm=I=-16:TP=-2.0:LRA=7:measured_I=${I}:measured_TP=${TP}:measured_LRA=${LRA}:measured_thresh=${TH}:offset=${OFF}:linear=true,aresample=48000[au]" \
  -map "[v]" -map "[au]" -r 24 -c:v libx264 -preset slow -crf 23 -profile:v high -movflags +faststart \
  -c:a aac -b:a 128k -ac 2 "$OUT"
echo "wrote $OUT"
