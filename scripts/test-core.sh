#! /bin/sh
# Runs libsodium's own C tests for the sealed box and every part it is built from:
# X25519, HSalsa20, XSalsa20, Poly1305, BLAKE2b, the constant-time comparisons and the random source.
# Runs inside the pinned Emscripten image; "make test-core" starts it.
# libsodium's "dist-build/emscripten.sh --tests" defines BENCHMARKS, which makes these programs skip
# comparing their output with the expected .exp files, so this script leaves it out.
set -eu

SOURCE_DIR="$1"

TESTS="box box2 box7 box8 box_easy box_easy2 box_seal box_seed
core1 core2 core3 core4 core5 core6
generichash generichash2 generichash3
onetimeauth onetimeauth2 onetimeauth7
randombytes
scalarmult scalarmult2 scalarmult5 scalarmult6 scalarmult7 scalarmult8
secretbox secretbox2 secretbox7 secretbox8 secretbox_easy secretbox_easy2
sodium_core sodium_utils
stream stream2 stream3 stream4
verify1"

# configure and make write into the source tree, so they get a copy.
WORK_DIR="$(mktemp -d)"
cp -R "$SOURCE_DIR" "$WORK_DIR/libsodium"
cd "$WORK_DIR/libsodium"

export CPPFLAGS="-DFAVOR_PERFORMANCE"
export LDFLAGS="-s ALLOW_MEMORY_GROWTH=1"
emconfigure ./configure --enable-minimal --disable-shared \
  --without-pthreads --disable-ssp --disable-asm --disable-pie
emmake make -j2

cd test/default
# Each program compares its output with /test-data/<name>.exp.
# With this Emscripten, libsodium's pre.js.inc runs too early to mount that folder, so the files are built in.
mkdir "$WORK_DIR/expected"
cp ./*.exp "$WORK_DIR/expected/"
programs=""
for name in $TESTS; do
  programs="$programs $name.js"
done
# shellcheck disable=SC2086
emmake make -j2 LDFLAGS="$LDFLAGS --embed-file $WORK_DIR/expected@/test-data" $programs

for name in $TESTS; do
  if ! node "$name.js"; then
    echo "FAIL: $name"
    exit 1
  fi
  echo "PASS: $name"
done
# shellcheck disable=SC2086
set -- $TESTS
echo "All $# of libsodium's own tests for the sealed box passed."
