#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")/.."
if [[ ! -d node_modules/electron/dist/Electron.app ]]; then
  npx --no-install install-electron
fi
npm run build

stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
app_name="Wings of the Adriatic"
bundle="$stage/$app_name.app"
version="$(node -p "require('./package.json').version")"
output="../desktop-release/Wings-of-the-Adriatic-$version-macOS-$(uname -m).dmg"

mkdir -p ../desktop-release
ditto node_modules/electron/dist/Electron.app "$bundle"
resources="$bundle/Contents/Resources/app"
mkdir -p "$resources"
cp desktop/main.cjs "$resources/main.cjs"
cat > "$resources/package.json" <<JSON
{"name":"wings-of-the-adriatic","productName":"Wings of the Adriatic","version":"$version","main":"main.cjs"}
JSON
ditto dist "$resources/dist"

plist="$bundle/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $version" -c "Set :CFBundleVersion $version" -c "Set :CFBundleName $app_name" -c "Set :CFBundleDisplayName $app_name" -c "Set :CFBundleIdentifier com.wingsoftheadriatic.game" "$plist"
/usr/libexec/PlistBuddy -c "Set :NSSupportsAutomaticGraphicsSwitching false" "$plist" 2>/dev/null || /usr/libexec/PlistBuddy -c "Add :NSSupportsAutomaticGraphicsSwitching bool false" "$plist"
codesign --force --deep --sign - "$bundle"
codesign --verify --deep --strict "$bundle"
ln -s /Applications "$stage/Applications"
hdiutil create -ov -volname "$app_name" -srcfolder "$stage" -format UDZO "$output"
hdiutil verify "$output"
