#!/usr/bin/env sh
# Read-only copy of the old app at a fixed commit, for side-by-side screenshots. Never pushed anywhere.
set -e
DIR=${1:-old-app}
REF=54e5791
rm -rf "$DIR" && git clone -q https://github.com/atharva26mane/daily-log "$DIR" && git -C "$DIR" checkout -q "$REF"
