#!/usr/bin/env bash
#
# What the iPhone's Info.plist says about this build, 24.12.2026. Used by both
# ways an iPhone app is built: .github/workflows/build-ios.yml and
# scripts/ios-device-build.sh.
#
#   bash scripts/ios-plist.sh stamp                 # right after `expo prebuild`
#   bash scripts/ios-plist.sh check <path to .app>  # on what was built
#
# - The build number was "1" in every build, so nobody could be told that theirs
#   is an old one. Now: 1000 + the number of commits. Not the number of the CI's
#   run, as on Android: the builds that reach an iPhone are made on a Mac, where
#   there is no run, and two ways of counting could not be compared.
# - The developer tool's texts ("Expo Dev Launcher uses the local network…") are
#   taken out: its code is in no Release build, only its words were.
# - No permission is asked in the library's own English, and playing in the
#   background is not declared: the app does not do it, and Apple refuses an app
#   that says it does.
set -euo pipefail
cd "$(dirname "$0")/.."

PB=/usr/libexec/PlistBuddy
fail() { echo "::error::$*"; exit 1; }

BUILD=$((1000 + $(git rev-list --count HEAD)))
# There were 471 commits when this was written. Fewer means that git has only the
# last of them here (actions/checkout without fetch-depth: 0).
[ "$BUILD" -ge 1400 ] || fail "The iPhone build number came out $BUILD: git does not have the whole history here."

check() {
  local plist="$1" got all modes
  got=$("$PB" -c 'Print :CFBundleVersion' "$plist")
  [ "$got" = "$BUILD" ] || fail "The build number is $got and not $BUILD ($plist)."
  for key in NSLocalNetworkUsageDescription NSBonjourServices; do
    if "$PB" -c "Print :$key" "$plist" >/dev/null 2>&1; then fail "$key, of the developer tool, is in $plist."; fi
  done
  all=$("$PB" -c Print "$plist")
  if grep -E '= Allow ' <<<"$all"; then fail "A permission is asked in a library's own English ($plist): write it in app.json, and in locales/."; fi
  modes=$("$PB" -c 'Print :UIBackgroundModes' "$plist" 2>/dev/null || true)
  if grep -qx ' *audio' <<<"$modes"; then fail "UIBackgroundModes has 'audio' ($plist): the app plays nothing in the background."; fi
  echo "OK: iPhone build number $BUILD, no developer tool, no text that is not the app's ($plist)"
}

case "${1:-}" in
  stamp)
    PLIST=ios/AMClean/Info.plist
    "$PB" -c "Set :CFBundleVersion $BUILD" "$PLIST"
    # Not there: nothing to take out. `check` looks after it either way.
    for key in NSLocalNetworkUsageDescription NSBonjourServices; do "$PB" -c "Delete :$key" "$PLIST" 2>/dev/null || true; done
    check "$PLIST"
    ;;
  check)
    [ -n "${2:-}" ] || fail "Which .app?"
    check "$2/Info.plist"
    ;;
  *) echo "usage: ios-plist.sh stamp | check <path to .app>"; exit 2 ;;
esac
