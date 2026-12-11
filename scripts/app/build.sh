#!/bin/bash
# Builds ../../braindump.app (the app that starts the server and shows braindump in its own window).
cd "$(dirname "$0")" || exit 1
APP="$(cd ../.. && pwd)/braindump.app"
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
swiftc -O main.swift -o "$APP/Contents/MacOS/braindump" || exit 1
cp AppIcon.icns "$APP/Contents/Resources/AppIcon.icns"
cp Info.plist "$APP/Contents/Info.plist"
codesign --force --deep -s - "$APP"
echo "built $APP"
