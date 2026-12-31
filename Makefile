# The image is emscripten/emsdk:5.0.6 for linux/amd64. It rebuilds the WebAssembly upstream published
# in 0.8.4 byte for byte (docs/reference/dependencies.md).
EMSDK_IMAGE := emscripten/emsdk@sha256:e1b3e665245524ac6b62b180f9ccf9bd22308e6bb034f5fd9090df54fdbdfba6
EMSDK_RUN = docker run --rm --network none --platform linux/amd64 \
	--volume "$(CURDIR):/src:ro" --volume "$(abspath $(BUILD_DIR)):/out" $(EMSDK_IMAGE)

BUN_VERSION := 1.4.5
BUN := bun
TERSIFY_ESM = $(BUN) --bun node_modules/terser/bin/terser --mangle --compress drop_console=true,passes=3 --module --

BUILD_DIR := build
DIST_DIR := dist/modules-esm

all: core wrapper

# Compiles libsodium inside the image; the slow half of the build.
core: check-submodule check-bun node_modules
	mkdir -p $(BUILD_DIR) $(DIST_DIR)
	$(EMSDK_RUN) /src/scripts/build-core.sh /src/libsodium /out/libsodium.mjs
	$(TERSIFY_ESM) $(BUILD_DIR)/libsodium.mjs > $(BUILD_DIR)/libsodium.min.mjs
	cp $(BUILD_DIR)/libsodium.min.mjs $(DIST_DIR)/libsodium.mjs

wrapper: check-bun node_modules
	mkdir -p $(BUILD_DIR) $(DIST_DIR)
	$(BUN) wrapper/build-wrappers.ts ./libsodium.mjs $(BUILD_DIR)/libsodium-wrappers.mjs
	$(TERSIFY_ESM) $(BUILD_DIR)/libsodium-wrappers.mjs > $(BUILD_DIR)/libsodium-wrappers.min.mjs
	cp $(BUILD_DIR)/libsodium-wrappers.min.mjs $(DIST_DIR)/libsodium-wrappers.mjs
	$(BUN) wrapper/build-typescript-defs.ts $(DIST_DIR)/libsodium-wrappers.d.mts

test: check-bun
	$(BUN) test ./test

test-node:
	mkdir -p $(BUILD_DIR)
	$(EMSDK_RUN) node /src/test/node-import.mjs

test-core: check-submodule
	mkdir -p $(BUILD_DIR)
	$(EMSDK_RUN) /src/scripts/test-core.sh /src/libsodium

verify: check-bun check-submodule
	scripts/verify-build.sh

node_modules: package.json bun.lock
	$(BUN) install --frozen-lockfile --ignore-scripts
	touch node_modules

check-bun:
	@test "$$($(BUN) --version)" = "$(BUN_VERSION)" || \
		{ echo "This build needs bun $(BUN_VERSION), not $$($(BUN) --version)" >&2; exit 1; }

check-submodule:
	@test -f libsodium/configure || { echo "Run: git submodule update --init" >&2; exit 1; }
	@test -z "$$(git submodule status libsodium | grep '^[+U]')" || \
		{ echo "libsodium is not at the commit this repository pins" >&2; exit 1; }

.PHONY: all core wrapper test test-node test-core verify check-bun check-submodule
