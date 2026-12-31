#! /bin/sh
# Builds the committed tree twice, in two fresh copies, and compares every shipped file byte for byte:
# the two builds with each other, and with the files committed in dist.
# "make verify" starts it.
set -eu

SOURCE_DIR="$(git rev-parse --show-toplevel)"
mkdir -p "$SOURCE_DIR/build"
COPIES_DIR="$(mktemp -d "$SOURCE_DIR/build/verify.XXXXXX")"

for copy in first second; do
  git clone --quiet --no-hardlinks "$SOURCE_DIR" "$COPIES_DIR/$copy"
  git -C "$COPIES_DIR/$copy" config submodule.libsodium.url "$SOURCE_DIR/libsodium"
  # Git refuses submodules from a local path unless told otherwise.
  git -C "$COPIES_DIR/$copy" -c protocol.file.allow=always submodule --quiet update --init
  # A new folder, so a build that writes nothing cannot pass on the committed files.
  "${MAKE:-make}" -C "$COPIES_DIR/$copy" DIST_DIR=rebuilt
done

diff -r "$COPIES_DIR/first/rebuilt" "$COPIES_DIR/second/rebuilt"
echo "The two builds are identical."
diff -r "$COPIES_DIR/first/rebuilt" "$COPIES_DIR/first/dist/modules-esm"
echo "The committed files are what this commit builds:"
cd "$COPIES_DIR/first/dist/modules-esm"
sha256sum -- *
