#!/bin/sh
# Adds output templates (drivers JSON, stations config JSON) to grafikon-templates jar.
# Usage: ./apply_patch.sh /path/to/grafikon-x.y.z
set -e
HOME_DIR="${1:?usage: $0 /path/to/grafikon-x.y.z}"
HERE="$(cd "$(dirname "$0")" && pwd)"
IDS="5d2f0c7e-8a41-4b6e-9c3a-1f7e2b9d4a60 8b3e6a14-2c5d-4f70-a1e9-6d4c0b7f9e25 c4a7d9e2-6b13-4e58-8f0a-3d2b1e5f7a96"
# The jar's version suffix may differ from the Grafikon release (e.g. Grafikon 5.3.1 may
# still ship grafikon-templates-5.3.0.jar), so match by prefix instead of a fixed version.
JAR="$(ls "$HOME_DIR"/lib/grafikon-templates-*.jar 2>/dev/null | head -n1)"
[ -n "$JAR" ] && [ -f "$JAR" ] || { echo "missing $HOME_DIR/lib/grafikon-templates-*.jar"; exit 1; }
[ -f "$JAR.orig" ] || cp "$JAR" "$JAR.orig"
TMP="$(mktemp -d)"
mkdir -p "$TMP/outputs/default/output_templates"
unzip -p "$JAR" outputs/default/files > "$TMP/outputs/default/files"
for ID in $IDS; do
    cp "$HERE/$ID.xml" "$TMP/outputs/default/output_templates/"
    grep -q "$ID" "$TMP/outputs/default/files" || echo "output_templates/$ID.xml" >> "$TMP/outputs/default/files"
    # remove any bundled copy first so the template is always overwritten
    zip -q -d "$JAR" "outputs/default/output_templates/$ID.xml" >/dev/null 2>&1 || true
    (cd "$TMP" && zip -q "$JAR" "outputs/default/output_templates/$ID.xml")
done
(cd "$TMP" && zip -q "$JAR" outputs/default/files)
rm -rf "$TMP"
echo "Patched $JAR (backup: $JAR.orig)"
