import { expect, test } from "bun:test";
import fs from "node:fs";

import createLibsodium from "../dist/modules-esm/libsodium.mjs";
import * as wrapper from "../dist/modules-esm/libsodium-wrappers.mjs";

// Intent: this fork exists to offer the sealed box and nothing else.
test("the wrapper offers only ready, crypto_box_seal and crypto_box_seal_open", async () => {
	await wrapper.ready;
	expect(Object.keys(wrapper).sort()).toEqual(["default", "ready"]);
	expect(Object.keys(wrapper.default).sort()).toEqual([
		"crypto_box_seal",
		"crypto_box_seal_open",
		"ready",
	]);
});

test("the WebAssembly exports only the functions the wrapper needs", async () => {
	const originalInstantiate = WebAssembly.instantiate;
	let compiled: WebAssembly.Module | undefined;
	// Emscripten shortens the export names inside the WebAssembly, so they are counted there
	// and named on the object its loader returns.
	WebAssembly.instantiate = (async (
		bytes: BufferSource,
		imports: WebAssembly.Imports,
	) => {
		const result = await originalInstantiate(bytes, imports);
		compiled = result.module;
		return result;
	}) as typeof WebAssembly.instantiate;
	let loaded: Record<string, unknown>;
	try {
		loaded = await createLibsodium({ getRandomValue: () => 1 });
	} finally {
		WebAssembly.instantiate = originalInstantiate;
	}

	const named = Object.keys(loaded).filter((name) => name.startsWith("_"));
	expect(named.sort()).toEqual([
		"_crypto_box_seal",
		"_crypto_box_seal_open",
		"_free",
		"_malloc",
		"_randombytes_buf",
		"_sodium_init",
	]);
	const kinds = WebAssembly.Module.exports(compiled!).map(({ kind }) => kind);
	expect(kinds.sort()).toEqual([
		...Array(named.length).fill("function"),
		"memory",
	]);
});
