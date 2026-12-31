# Dependencies

This file owns the audit of everything this fork needs to be built, and the decision on each whether to fork it.
The shipped module has no runtime dependency, so each entry here is a build-time dependency: it never runs for a consumer, but it can change what a consumer gets.

In plain words: nobody who installs this package gets any of these tools.
They still matter, because a tampered tool could write a tampered module.

Audited 2026-12-30.

## Overview

| Dependency | Pinned at | Pinned where | Decision |
| --- | --- | --- | --- |
| Emscripten 5.0.6 (container image `emscripten/emsdk`) | `sha256:e1b3e665245524ac6b62b180f9ccf9bd22308e6bb034f5fd9090df54fdbdfba6` | `Makefile` | Not forked |
| bun 1.4.5 | SHA-256 of `bun-linux-x64.zip`: `94559b3b528995a49452f9f2404cec74f2efd7d06e0a000a8cd214b02c3666eb` | `.github/workflows/build.yml`, version in `Makefile` | Not forked |
| terser 5.51.4 | exact version, with hashes for its whole tree | `package.json`, `bun.lock` | Not forked |
| `actions/checkout` 7.0.1 | commit `3d3c42e5aac5ba805825da76410c181273ba90b1` | `.github/workflows/build.yml` | Not forked |
| libsodium 1.0.22, one commit later | commit `33cc75ab1565d9dcbe808354191bd572ad6b64d0` | Git submodule | Shipped code; see below |

## What protects the result

- **The compiler reproduces upstream.**
  Upstream's own unchanged build script, run in this image on the pinned libsodium commit, gives the same 221,811 bytes of WebAssembly that upstream published in 0.8.4, with SHA-256 `36ee2d34e4b659a2dc41ffc6871b934974b1dc88626c42e3e020b593415d89e7`.
  Whoever tampers with this image would have had to tamper with upstream's compiler in the same way.
- **The build repeats.**
  `make verify` builds a commit twice in fresh copies and compares both results with each other and with the committed files.
  It shows that `dist` is what these sources and tools build; it cannot show that the tools are honest.
- **The compiler has no network.**
  The container runs without one, and sees the source read-only.
- **No install script runs.**
  terser is installed with `--ignore-scripts` from the frozen lockfile.

## Emscripten 5.0.6

- **Why this version:** it is the one that reproduces upstream's published 0.8.4 module. Newer versions exist, and each gives different bytes.
- **Advisories:** none, in the GitHub advisory database, in the published advisories of `emscripten-core/emscripten` and `emscripten-core/emsdk`, or in OSV for commit `6ea9c28c38cdd40c1032fa04400c9d16230ee180`, which `emcc --version` prints.
- **Install scripts:** none run; the image is used as it is.
- **Published image against its source:** no provenance attestation was checked. The byte-for-byte reproduction above is the evidence used instead.
- **Not audited:** the image's Ubuntu packages, LLVM, Binaryen and Node.js 22.16.0 were not checked one by one. They run without network, only on this repository's own source.

| Criterion | Score | Evidence |
| --- | --- | --- |
| Sub-dependencies | High | A 2.2 GB image holding LLVM, Binaryen, Node.js, Python and an Ubuntu system |
| Surface area | High | A whole compiler toolchain, used for one C library |
| Attack target value | High | It writes the code that handles private keys |
| Author credibility | High | An established open-source project with many maintainers and public, automated releases |

**Decision: not forked.**
The scores alone ask for a fork, but there is little to strip: a compiler needs its whole chain, and a compiler of our own would be harder to trust than the one upstream used.
The digest stops the image from changing, and the reproduction shows it builds what upstream shipped.

## bun 1.4.5

Runs the wrapper generator, terser and the tests.

- **Advisories for bun:** three, all fixed before 1.4.5 - GHSA-663w-cv8g-jj2p (1.4.4), GHSA-xp39-vp6q-phvj (1.3.5) and GHSA-v9mx-4pqq-h232 (1.1.30). A fourth, GHSA-4j66-8f4r-3pjx, was withdrawn.
- **Install scripts:** none; the workflow unpacks a zip file and checks its SHA-256 first.
- **Published file against its source:** the hash matches the one in the release's checksum file and the digest GitHub shows for the file.
  The binary was not rebuilt from source.

| Criterion | Score | Evidence |
| --- | --- | --- |
| Sub-dependencies | Low | One file |
| Surface area | High | A 107 MB program, used to run two short scripts, terser and the tests |
| Attack target value | High | It writes the wrapper that receives private keys |
| Author credibility | High | A company with a security policy and automated releases |

**Decision: not forked.**
Upstream already builds with bun, and it cannot be cut to the parts used here.
The wrapper it writes is short enough to read: 183 lines in `build/libsodium-wrappers.mjs` before terser shortens it.

## terser 5.51.4

Shortens the two JavaScript files.

- **Advisories for terser:** two, both fixed before 5.51.4 - GHSA-4wf5-vphf-c2xc (5.14.2) and GHSA-6jpm-p5cq-9q44 (5.51.3).
- **Advisories for the packages it pulls in:** none in OSV, for each exact version in `bun.lock`.
- **Install scripts:** none run at install. terser and acorn have a `prepare` script, which only runs in their own repositories.
- **Published package against its source:** all 11 packages have valid npm registry signatures; none has a provenance attestation.
  Every file of the terser package is identical to tag `v5.51.4` (commit `bd270d079070403e398df8a3b6652de0ed4dcc20`), apart from `dist/bundle.min.js`, which is built.
  That built file was checked by its result: terser run from the tagged source writes the same bytes for both of this fork's modules.
  Each of the 10 packages it pulls in was compared with its source at the release tag, as the table shows, and every file that can run matches.

| Package | Version | Compared with its tagged source |
| --- | --- | --- |
| `@jridgewell/gen-mapping` | 0.3.13 | Sources identical; built files rebuilt byte for byte with esbuild 0.25.5 |
| `@jridgewell/resolve-uri` | 3.1.3 | Built files rebuilt byte for byte from the project's own lockfile |
| `@jridgewell/source-map` | 0.3.11 | Sources identical; built files rebuilt byte for byte with esbuild 0.25.5 |
| `@jridgewell/sourcemap-codec` | 1.6.0 | Sources identical; built files rebuilt byte for byte with esbuild 0.25.5 |
| `@jridgewell/trace-mapping` | 0.3.31 | Sources identical; built files rebuilt byte for byte with esbuild 0.25.5 |
| `acorn` | 8.19.2 | Built files rebuilt byte for byte with rollup 4.60.1 and buble 0.20.0 |
| `buffer-from` | 1.1.2 | Every file identical |
| `commander` | 2.20.3 | Every file identical |
| `source-map` | 0.6.1 | Every file identical |
| `source-map-support` | 0.5.21 | Every file identical |

The type declarations of the four `@jridgewell` packages built with esbuild were not rebuilt; they never run.

| Criterion | Score | Evidence |
| --- | --- | --- |
| Sub-dependencies | Medium | 10 packages, none with an install script |
| Surface area | Medium | 534 KB of source, of which one command is used |
| Attack target value | High | It rewrites the files that ship, and about 110 million downloads a week make it a likely target |
| Author credibility | Medium | One npm account publishes it, without provenance; it has a security policy |

**Decision: not forked, with a condition.**
The scores ask for a fork.
Instead, the version and all hashes are fixed, the published file gives the same result as its source here, and it runs only in this build.
Any change of the terser version needs the same comparison again before it lands.
Dropping terser is the better way out if this stops being enough: the files work without it, only larger.

## actions/checkout 7.0.1

Fetches the source in the build workflow.
It is published by GitHub, which also runs the workflow, so a fork would protect against nobody new.
The workflow's token can only read the repository and is not kept after the checkout.

## libsodium

This is the code that ships, so it is upstream source rather than a tool: the same commit that upstream's 0.8.4 uses.

- **Advisories:** CVE-2025-69277, about accepting invalid Ed25519 points, is fixed in this commit, and a sealed box does not use that function. OSV lists none for the commit itself.
- **Later changes:** the README lists the C fixes made after this commit and why they wait.
