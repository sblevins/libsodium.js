# libsodium.js, sealed box only (stripped fork)

A fork of `libsodium-wrappers` that keeps only libsodium's sealed box: `crypto_box_seal` and `crypto_box_seal_open`.
A sealed box encrypts a message to someone's public key, so that only the holder of the private key can read it, and does not say who sent it.

It exists so that a Node.js program that only seals and opens messages does not have to install, ship and trust 156 other functions.
It only ever removes upstream code, or takes upstream's own later fixes; it adds no feature.

- Upstream package: `libsodium-wrappers` 0.8.4 (with `libsodium` 0.8.4) on npm.
- Upstream repository: https://github.com/jedisct1/libsodium.js (this repository is a GitHub fork of it, with its full history).
- Base: the upstream tag `0.8.4`, commit `2830fcf2ce8cefd3fdc7e1efc9fc1cee1d2d95b7`.
- C library: the `libsodium` submodule at `33cc75ab1565d9dcbe808354191bd572ad6b64d0`, unchanged from that tag.
- Branches: `sealed-box` holds this fork, and `master` is an untouched copy of upstream.

## Use

Each release is a commit that includes the built files, so installing it runs no build and no install script.
Tags read `<upstream version>-sblevins.<n>`, for example `0.8.4-sblevins.1`.
Pin the full commit hash, never the tag, because a tag can be moved:

```json
"libsodium-wrappers": "github:sblevins/libsodium.js#<full commit sha>"
```

```js
import sodium from "libsodium-wrappers";

await sodium.ready;
const sealed = sodium.crypto_box_seal(message, publicKey);
const opened = sodium.crypto_box_seal_open(sealed, publicKey, privateKey);
```

Every argument and result is a `Uint8Array`.
Keys are 32-byte X25519 keys, and a sealed box is 48 bytes longer than its message.
A changed box, a wrong key pair or an argument of the wrong type or length throws an error.
It needs an engine with `globalThis.crypto`, such as Node.js 19 or later.

## What is kept

- The two functions and `ready`, with upstream's names, arguments and error messages, as one ES module with TypeScript types in `dist/modules-esm`.
- Six functions exported from the WebAssembly: `crypto_box_seal`, `crypto_box_seal_open`, `malloc`, `free`, `sodium_init` and `randombytes_buf`.
  libsodium calls `randombytes_buf` itself to make each box's one-time key; the wrapper does not.
- Upstream's wrapper generator, cut to what these two functions use.
- Upstream's wrapper test for the sealed box, and libsodium's own C tests for the sealed box and every part it is built from.

## What was removed, and why

| Removed | Why |
| --- | --- |
| The other 156 functions, every constant, and the helpers for hex, base64, strings and padding | Unused code still has to be audited, and is a place to hide a change |
| The sumo build, and in C everything `--enable-minimal` leaves out | None of it is part of a sealed box |
| The CommonJS and browser builds, and the asm.js fallback | The one format needed is an ES module, in engines that all have WebAssembly |
| String inputs and the `outputFormat` argument | Bytes in and bytes out needs no conversion code |
| The generated API documents, benchmarks, browser tests and upstream's release scripts | They describe or test removed code |

Three things had to change because of the removals:

- The self-test that runs at load used a removed function. It now opens a fixed box that upstream 0.8.4 sealed.
- The key and box sizes are written in the wrapper instead of being asked from the WebAssembly, which saves three exports.
- The types declare the two functions only on the default export, which is where they are when the code runs.

## Size

| | Upstream 0.8.4 | This fork |
| --- | --- | --- |
| Exported WebAssembly functions | 297 | 6 |
| Compiled functions in the WebAssembly | 320 | 41 |
| WebAssembly | 221,811 bytes | 67,652 bytes |
| JavaScript files loaded | 434 KB | 97 KB |

## Build and check

The build needs Docker, make, git and bun 1.4.5 on Linux x64.
Emscripten runs inside a container image pinned by digest, without network access, and terser is pinned in `package.json` and `bun.lock`.
[docs/reference/dependencies.md](docs/reference/dependencies.md) records the audit of these tools.

```sh
git submodule update --init
make            # rebuild dist
make test       # the wrapper's tests, on the files in dist
make test-node  # the same files in Node.js
make test-core  # libsodium's own C tests
make verify     # build the commit twice, and compare both builds with each other and with dist
```

Commit the rebuilt `dist` with every source change.
The build workflow runs all of the checks, so a `dist` that is not what the source builds fails.

## Upstream fixes made after 0.8.4

Upstream's `master` was read up to commit `5253f70`, for changes that reach the code kept here.

Taken:

- `3a05071` and `2c90db7`: the wrapper zeroes the keys and messages it copied into the WebAssembly memory before freeing them, also after a failure.

Not taken, because each needs a newer libsodium or a wider build, and none fixes a known vulnerability in a sealed box:

- `e8f6411` and `1f54185`: wiping the stack as well, which needs one more exported function.
- `8d27ecb`: 64-bit lengths as `BigInt`, which changes how the WebAssembly is called.
- The C changes of libsodium 1.0.23. Those that reach a sealed box are extra barriers against compilers that undo constant-time code, wiping one more block after a refused box, and a corrected constant in `fe25519_reduce` (`0917257`).
  The constant gives a wrong result only for values within about 128 of a multiple of the field's prime, which has a chance of about 1 in 2^247 for each operation.

They come with the next move to a newer upstream version.

## Taking an upstream change

Watch the releases and advisories of `jedisct1/libsodium.js` and `jedisct1/libsodium`.

For one fix:

1. `git fetch https://github.com/jedisct1/libsodium.js master`, and read the fix with `git show <commit>`.
   For a fix in the C library, move the submodule to a libsodium commit that has it, and read `git diff <old> <new> -- src` inside `libsodium`, for the files a sealed box uses.
2. On a branch from `sealed-box`, apply only the parts that touch kept files, and name the upstream commit in the commit message.
3. Run `make`, then `make test test-node test-core`, commit the rebuilt `dist`, and run `make verify`.
4. Update the list above, merge, tag the merge result `0.8.4-sblevins.<n+1>`, and move every consumer to its full commit hash.

For a new upstream version:

1. Fetch its tag, and read `git diff 0.8.4 <version> -- wrapper test Makefile libsodium`.
2. Merge the tag into a branch from `sealed-box`. Resolve every conflict on a removed file by removing it again, and strip whatever is new and unused.
3. Continue from step 3 above, with the tag `<version>-sblevins.1` and the base at the top of this file updated.
   When the new version was built with another Emscripten, audit that image and record it first.

## License

ISC, as upstream ([LICENSE](LICENSE)).
