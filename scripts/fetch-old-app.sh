#!/usr/bin/env sh
# Read-only copy of the old app at a fixed commit (87fa6e1: merge of PR #15, Home built from the design kit),
# for side-by-side screenshots. Never pushed anywhere.
set -e
DIR=${1:-old-app}
REF=87fa6e1
rm -rf "$DIR" && git clone -q https://github.com/atharva26mane/daily-log "$DIR" && git -C "$DIR" checkout -q "$REF"
