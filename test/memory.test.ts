import { expect, test } from "bun:test";
import { generateKeyPairSync } from "node:crypto";

// The wrapper keeps the WebAssembly memory to itself, so it is caught while the module loads.
const originalInstantiate = WebAssembly.instantiate;
let memory: WebAssembly.Memory | undefined;
WebAssembly.instantiate = (async (
	bytes: BufferSource,
	imports: WebAssembly.Imports,
) => {
	const result = await originalInstantiate(bytes, imports);
	memory = Object.values(result.instance.exports).find(
		(exported) => exported instanceof WebAssembly.Memory,
	);
	return result;
}) as typeof WebAssembly.instantiate;
// The query makes this a second copy: the other test files load the module too, and bun shares it.
const { default: sodium } = await import(
	"../dist/modules-esm/libsodium-wrappers.mjs?memory-test"
);
await sodium.ready;
WebAssembly.instantiate = originalInstantiate;

const jwk = generateKeyPairSync("x25519").privateKey.export({ format: "jwk" });
const publicKey = new Uint8Array(Buffer.from(jwk.x!, "base64url"));
const privateKey = new Uint8Array(Buffer.from(jwk.d!, "base64url"));
const message = new TextEncoder().encode(
	"Bring the blue folder to the meeting on Thursday; the room is on the second floor.",
);

// The allocator writes its own links over the first 16 bytes of a freed block, so any later 16 bytes count.
function isInMemory(secret: Uint8Array): boolean {
	const heap = Buffer.from(memory!.buffer);
	for (let start = 0; start + 16 <= secret.length; start += 8) {
		if (heap.includes(secret.subarray(start, start + 16))) {
			return true;
		}
	}
	return false;
}

// Intent: upstream commits 3a05071 and 2c90db7, which wipe copied secrets before freeing them.
test("the private key and the message are gone from memory after sealing and opening", () => {
	const sealed = sodium.crypto_box_seal(message, publicKey);
	expect(isInMemory(message)).toBe(false);
	expect(sodium.crypto_box_seal_open(sealed, publicKey, privateKey)).toEqual(
		message,
	);
	expect(isInMemory(message)).toBe(false);
	expect(isInMemory(privateKey)).toBe(false);
});

test("the private key and the message are gone from memory after a refusal", () => {
	expect(() => sodium.crypto_box_seal(message, new Uint8Array(32))).toThrow(
		"invalid usage",
	);
	expect(isInMemory(message)).toBe(false);

	const changed = sodium.crypto_box_seal(message, publicKey);
	changed[40] ^= 1;
	expect(() =>
		sodium.crypto_box_seal_open(changed, publicKey, privateKey),
	).toThrow("incorrect key pair for the given ciphertext");
	expect(isInMemory(privateKey)).toBe(false);
});
