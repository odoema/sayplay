#!/bin/sh
# Rebuilds docs/SayPlay-Windows.zip from docs/ and windows/.
set -e
cd "$(dirname "$0")"
t=$(mktemp -d); mkdir -p "$t/SayPlay/app"
cp docs/index.html docs/app.js docs/manifest.webmanifest docs/icon.png windows/launch.ps1 windows/install.ps1 windows/icon.ico "$t/SayPlay/app/"
cp windows/*.bat "$t/SayPlay/"
rm -f docs/SayPlay-Windows.zip
out="$PWD/docs/SayPlay-Windows.zip"; (cd "$t" && zip -qrX "$out" SayPlay); rm -r "$t"
