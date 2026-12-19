#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")/.."
app_name="Wings of the Adriatic"
package_name="wings-of-the-adriatic"
bundle_id="com.wingsoftheadriatic.game"
preview=false
sea_preview=false
wake_preview=false
light_preview=false
fleet_preview=false
surf_preview=false
case "${1-}" in
  --redwing-preview)
    # A separate bundle and Electron profile keep the installed game and saves intact.
    app_name="Wings of the Adriatic - Redwing"
    package_name="wings-of-the-adriatic-redwing"
    bundle_id="com.wingsoftheadriatic.redwing"
    preview=true
    ;;
  --light-preview)
    app_name="Wings of the Adriatic - Light"
    package_name="wings-of-the-adriatic-light"
    bundle_id="com.wingsoftheadriatic.lighttrial"
    sea_preview=true
    light_preview=true
    ;;
  --fleet-preview)
    app_name="Wings of the Adriatic - Fleet"
    package_name="wings-of-the-adriatic-fleet"
    bundle_id="com.wingsoftheadriatic.fleettrial"
    fleet_preview=true
    ;;
  --surf-preview)
    app_name="Wings of the Adriatic - Surf"
    package_name="wings-of-the-adriatic-surf"
    bundle_id="com.wingsoftheadriatic.surftrial"
    sea_preview=true
    surf_preview=true
    ;;
  --wake-preview)
    app_name="Wings of the Adriatic - Wake"
    package_name="wings-of-the-adriatic-wake"
    bundle_id="com.wingsoftheadriatic.waketrial"
    sea_preview=true
    wake_preview=true
    ;;
  --sea-preview)
    app_name="Wings of the Adriatic - Sea"
    package_name="wings-of-the-adriatic-sea-trial"
    bundle_id="com.wingsoftheadriatic.seatrial"
    sea_preview=true
    ;;
  "") ;;
  *) echo "Usage: $0 [--redwing-preview|--sea-preview|--wake-preview|--light-preview|--surf-preview|--fleet-preview]" >&2; exit 2 ;;
esac
if [[ ! -d node_modules/electron/dist/Electron.app ]]; then
  npx --no-install install-electron
fi
npm run build

stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
bundle="$stage/$app_name.app"
version="$(node -p "require('./package.json').version")"
output="../desktop-release/Wings-of-the-Adriatic-$version-macOS-$(uname -m).dmg"
if [[ "$preview" == true ]]; then
  output="../desktop-release/Redwing-Preview-$version-macOS-$(uname -m).dmg"
elif [[ "$fleet_preview" == true ]]; then
  output="../desktop-release/Fleet-Preview-$version-macOS-$(uname -m).dmg"
elif [[ "$surf_preview" == true ]]; then
  output="../desktop-release/Surf-Preview-$version-macOS-$(uname -m).dmg"
elif [[ "$light_preview" == true ]]; then
  output="../desktop-release/Light-Preview-$version-macOS-$(uname -m).dmg"
elif [[ "$wake_preview" == true ]]; then
  output="../desktop-release/Wake-Preview-$version-macOS-$(uname -m).dmg"
elif [[ "$sea_preview" == true ]]; then
  output="../desktop-release/Sea-Preview-$version-macOS-$(uname -m).dmg"
fi

mkdir -p ../desktop-release
ditto node_modules/electron/dist/Electron.app "$bundle"
resources="$bundle/Contents/Resources/app"
mkdir -p "$resources"
cp desktop/departure-test.js "$resources/departure-test.js"
cp desktop/main.cjs "$resources/main.cjs"
cat > "$resources/package.json" <<JSON
{"name":"$package_name","productName":"$app_name","version":"$version","main":"main.cjs","redwingPreview":$preview,"fleetPreview":$fleet_preview,"seaPreview":$sea_preview}
JSON
ditto dist "$resources/dist"

plist="$bundle/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $version" -c "Set :CFBundleVersion $version" -c "Set :CFBundleName $app_name" -c "Set :CFBundleDisplayName $app_name" -c "Set :CFBundleIdentifier $bundle_id" "$plist"
/usr/libexec/PlistBuddy -c "Set :NSSupportsAutomaticGraphicsSwitching false" "$plist" 2>/dev/null || /usr/libexec/PlistBuddy -c "Add :NSSupportsAutomaticGraphicsSwitching bool false" "$plist"
codesign --force --deep --sign - "$bundle"
codesign --verify --deep --strict "$bundle"
ln -s /Applications "$stage/Applications"
hdiutil create -ov -volname "$app_name" -srcfolder "$stage" -format UDZO "$output"
hdiutil verify "$output"
