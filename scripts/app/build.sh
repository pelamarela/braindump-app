#!/bin/bash
# Builds ../../braindump.app (the app that starts the server and shows braindump in its own window).
cd "$(dirname "$0")" || exit 1
APP="$(cd ../.. && pwd)/braindump.app"
# Always the same certificate, so macOS keeps the permissions after a rebuild (Calendar, Reminders, Downloads).
# Its name is in data/signing-cert.txt, which stays on this Mac; without that file the app is signed for this Mac only.
CERT="$(cat ../../data/signing-cert.txt 2>/dev/null)"
if [ -z "$CERT" ]; then
  codesign -dvv "$(cd ../.. && pwd)/braindump.app" 2>&1 | grep -q "Authority=Apple Development" && { echo "data/signing-cert.txt is missing: nothing built, or macOS would ask for every permission again"; exit 1; }
  CERT="-"
else
  security find-identity -v -p codesigning | grep -qF "$CERT" || { echo "certificate missing or expired: nothing built"; exit 1; }
fi
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
swiftc -O main.swift calendar.swift reminders.swift notify.swift artifact.swift -o "$APP/Contents/MacOS/braindump" || exit 1
cp AppIcon.icns "$APP/Contents/Resources/AppIcon.icns"
cp Info.plist "$APP/Contents/Info.plist"
# the sounds you can choose for banners (web/src/notify/data.js)
for s in Glass Ping Pop Purr Submarine; do cp "/System/Library/Sounds/$s.aiff" "$APP/Contents/Resources/"; done
codesign --force --timestamp=none -s "$CERT" "$APP" || exit 1
echo "built $APP"
