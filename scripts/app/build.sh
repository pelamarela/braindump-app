#!/bin/bash
# Builds ../../braindump.app (the app that starts the server and shows braindump in its own window) with its widget inside.
# A test copy, with its own name, data port and widget: build.sh <where.app> <port>
cd "$(dirname "$0")" || exit 1
APP="${1:-$(cd ../.. && pwd)/braindump.app}"
# Always the same certificate, so macOS keeps the permissions after a rebuild (Calendar, Reminders, Downloads).
# Its name is in data/signing-cert.txt, which stays on this Mac; without that file the app is signed for this Mac only.
CERT="$(cat ../../data/signing-cert.txt 2>/dev/null)"
if [ -z "$CERT" ]; then
  codesign -dvv "$(cd ../.. && pwd)/braindump.app" 2>&1 | grep -q "Authority=Apple Development" && { echo "data/signing-cert.txt is missing: nothing built, or macOS would ask for every permission again"; exit 1; }
  CERT="-"
else
  security find-identity -v -p codesigning | grep -qF "$CERT" || { echo "certificate missing or expired: nothing built"; exit 1; }
fi
TARGET="$(uname -m)-apple-macos14.0"
# built apart first: the app in use is only replaced once everything worked
OUT="$(mktemp -d)"; trap 'rm -rf "$OUT"' EXIT
NEW="$OUT/braindump.app"; EXT="$NEW/Contents/PlugIns/braindumpWidget.appex"
mkdir -p "$NEW/Contents/MacOS" "$NEW/Contents/Resources" "$EXT/Contents/MacOS" "$EXT/Contents/Resources/icons"

swiftc -O -target "$TARGET" main.swift calendar.swift reminders.swift notify.swift artifact.swift widgethost.swift workfeed.swift login.swift widget/shared.swift -o "$NEW/Contents/MacOS/braindump" & MAIN=$!
cp AppIcon.icns "$NEW/Contents/Resources/AppIcon.icns"
cp Info.plist "$NEW/Contents/Info.plist"
# the sounds you can choose for banners (web/src/notify/data.js)
for s in Glass Ping Pop Purr Submarine; do cp "/System/Library/Sounds/$s.aiff" "$NEW/Contents/Resources/"; done

# the widget
W=(widget/shared.swift widget/shapes.swift widget/view.swift widget/widget.swift)
swiftc -O -wmo -target "$TARGET" -parse-as-library -application-extension -module-name braindumpWidget \
  -Xlinker -e -Xlinker _NSExtensionMain "${W[@]}" -o "$EXT/Contents/MacOS/braindumpWidget" & WDG=$!
wait $MAIN || exit 1; wait $WDG || exit 1
cp widget/Info.plist "$EXT/Contents/Info.plist"
for i in cake sun briefcase dumbbell users house wine graduation-cap plane user calendar star heart bookmark leaf coffee music; do
  # NSImage doesn't know "currentColor"
  sed 's/currentColor/#000/g' "../../public/icons/$i.svg" | perl -p arcs.pl > "$EXT/Contents/Resources/icons/$i.svg"
done

# a new number every time, so macOS doesn't keep showing drawings of the widget from an older build
V="$(date +%Y%m%d.%H%M%S)"; for p in "$NEW" "$EXT"; do plutil -replace CFBundleVersion -string "$V" "$p/Contents/Info.plist"; done
cp app.entitlements "$OUT/app.ent"; cp widget/widget.entitlements "$OUT/widget.ent"
# the shared folder carries the team of the certificate; it is read here, so it is never in the code
TEAM="$(security find-certificate -c "$CERT" -p 2>/dev/null | openssl x509 -noout -subject -nameopt multiline 2>/dev/null | awk '/organizationalUnitName/{print $NF}')"
[ -n "$TEAM" ] || echo "no team in the certificate: the widget will stay empty"
sed -i '' "s/TEAMID\./${TEAM:+$TEAM.}/g" "$NEW/Contents/Info.plist" "$EXT/Contents/Info.plist" "$OUT/app.ent" "$OUT/widget.ent"
if [ -n "$2" ]; then
  sed -i '' 's/com\.pelamarela\.braindump/com.pelamarela.braindumptest/g; s#<string>braindump</string>#<string>braindumptest</string>#g' "$NEW/Contents/Info.plist" "$EXT/Contents/Info.plist" "$OUT/app.ent" "$OUT/widget.ent"
  plutil -replace CFBundleExecutable -string braindump "$NEW/Contents/Info.plist"
  plutil -insert BraindumpPort -integer "$2" "$NEW/Contents/Info.plist"
fi
codesign --force --timestamp=none --entitlements "$OUT/widget.ent" -s "$CERT" "$EXT" || exit 1
codesign --force --timestamp=none --entitlements "$OUT/app.ent" -s "$CERT" "$NEW" || exit 1
rm -rf "$APP"
ditto "$NEW" "$APP" || exit 1
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$APP"
sleep 2; "$APP/Contents/MacOS/braindump" --redraw-widget
echo "built $APP"
