#! /bin/sh
# Compiles libsodium to one ES module holding its WebAssembly.
# Runs inside the pinned Emscripten image; "make" starts it.
# The settings are those of libsodium's own dist-build/emscripten.sh for its standard ESM build,
# minus what only the removed functions, CommonJS files and asm.js fallback need.
set -eu

SOURCE_DIR="$1"
OUTPUT_FILE="$2"

EXPORTED_FUNCTIONS='_malloc,_free,_sodium_init,_randombytes_buf,_crypto_box_seal,_crypto_box_seal_open'

# configure and make write into the source tree, so they get a copy.
WORK_DIR="$(mktemp -d)"
cp -R "$SOURCE_DIR" "$WORK_DIR/libsodium"
cd "$WORK_DIR/libsodium"

export CPPFLAGS="-DFAVOR_PERFORMANCE"
emconfigure ./configure --enable-minimal --disable-shared --prefix="$WORK_DIR/install" \
  --without-pthreads --disable-ssp --disable-asm --disable-pie
emmake make -j2 install

# shellcheck disable=SC2086
emcc $CPPFLAGS -O3 \
  -s EXPORTED_FUNCTIONS="$EXPORTED_FUNCTIONS" \
  -s EXPORTED_RUNTIME_METHODS=HEAPU8 \
  -s ALLOW_MEMORY_GROWTH=1 \
  -s SINGLE_FILE=1 -s SINGLE_FILE_BINARY_ENCODE=0 \
  -s ASSERTIONS=0 \
  -s DISABLE_EXCEPTION_CATCHING=1 \
  -s NODEJS_CATCH_EXIT=0 \
  -s NODEJS_CATCH_REJECTION=0 \
  -s WASM_BIGINT=0 \
  -s WASM=1 -s EVAL_CTORS=2 -s INITIAL_MEMORY=4MB \
  -s MODULARIZE=1 -s EXPORT_ES6=1 -s EXPORT_NAME=createLibsodium \
  -s ENVIRONMENT=web,worker \
  "$WORK_DIR/install/lib/libsodium.a" -o "$WORK_DIR/libsodium.mjs"
cp "$WORK_DIR/libsodium.mjs" "$OUTPUT_FILE"
