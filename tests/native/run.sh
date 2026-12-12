#!/bin/bash
# Compiles and runs the reminder-rule tests on a plain JDK (no Android needed).
# Same as the old app's tests/native/run.sh, with the new package com.atharva.dailylog.next.
# Fails (exit 1) when a test fails or the code does not compile.
set -eo pipefail
cd "$(dirname "$0")/../.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
javac -d "$out" android-shell/native/java/ReminderCore.java tests/native/ReminderCoreTest.java 2>&1 | { grep -v "^Picked up" || true; }
java -cp "$out" com.atharva.dailylog.next.ReminderCoreTest 2>&1 | { grep -v "^Picked up" || true; }
