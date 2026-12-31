import { describe, expect, test } from "bun:test";
import { generateKeyPairSync } from "node:crypto";

import sodium from "../dist/modules-esm/libsodium-wrappers.mjs";

await sodium.ready;

const encoder = new TextEncoder();

function fromHex(hex: string): Uint8Array {
	return new Uint8Array(Buffer.from(hex, "hex"));
}

function x25519Keypair(): { publicKey: Uint8Array; privateKey: Uint8Array } {
	const jwk = generateKeyPairSync("x25519").privateKey.export({ format: "jwk" });
	return {
		publicKey: new Uint8Array(Buffer.from(jwk.x!, "base64url")),
		privateKey: new Uint8Array(Buffer.from(jwk.d!, "base64url")),
	};
}

const alice = x25519Keypair();
const message = encoder.encode(
	"Science, math, technology, engineering, and compassion for others.",
);

// Intent: keep upstream's own tests for the functions that remain.
// Upstream makes the key pair with crypto_box_keypair(), which is removed, so node:crypto makes it here.
describe("upstream's tests of the sealed box", () => {
	test("crypto_box_seal", () => {
		const boxed = sodium.crypto_box_seal(message, alice.publicKey);
		const unboxed = sodium.crypto_box_seal_open(
			boxed,
			alice.publicKey,
			alice.privateKey,
		);
		expect(unboxed).toEqual(message);
	});
});

// Intent: the cut-down build must stay compatible with upstream 0.8.4 and refuse what upstream refuses.
describe("compatibility with upstream 0.8.4", () => {
	// Sealed by the npm release libsodium-wrappers@0.8.4 to a key pair used nowhere else.
	const upstream = {
		publicKey: fromHex(
			"cf01e50f36c8fda8094fa5f79ce6ae0311f6eaf15f9518e7f690c09ff6616d68",
		),
		privateKey: fromHex(
			"28a5d0fb58aa4dfa8b9f04d4f44b54c5e7afcb604250a55ee084b2b935703c02",
		),
		sealed: fromHex(
			"27102671a4e9f452237da4a25a513c9c6270b1eb4f31db4f2088589ae2f9b12dc50ec16ffa0a13d47877157c9039c1349f7bae6b3fe39529f1993586e2d87f066f9546462efc9a4a1427c83b08f4e891d30bb0b6597e57060537bc3b6401eb615ad3a51df4152eed6c87429c739eba6c1f08b3e261ff640f29508f8dd7e91afb5239",
		),
		message: "Bring the blue folder to the meeting on Thursday; the room is on the second floor.",
	};

	test("opens a box sealed by upstream", () => {
		const opened = sodium.crypto_box_seal_open(
			upstream.sealed,
			upstream.publicKey,
			upstream.privateKey,
		);
		expect(new TextDecoder().decode(opened)).toBe(upstream.message);
	});

	test("seals an empty message and one larger than the initial 4 MB of memory", () => {
		for (const length of [0, 5 * 1024 * 1024]) {
			const plaintext = new Uint8Array(length).fill(0xa5);
			const sealed = sodium.crypto_box_seal(plaintext, alice.publicKey);
			expect(sealed.length).toBe(length + 48);
			const opened = sodium.crypto_box_seal_open(
				sealed,
				alice.publicKey,
				alice.privateKey,
			);
			expect(Buffer.compare(opened, plaintext)).toBe(0);
		}
	});

	test("uses a fresh sender key for every box", () => {
		const first = sodium.crypto_box_seal(message, alice.publicKey);
		const second = sodium.crypto_box_seal(message, alice.publicKey);
		expect(first.slice(0, 32)).not.toEqual(second.slice(0, 32));
	});

	test("refuses a changed box and the wrong key pair", () => {
		const refused = "incorrect key pair for the given ciphertext";
		// The sender's public key, the authentication tag and the encrypted message.
		for (const position of [0, 32, 48]) {
			const changed = upstream.sealed.slice();
			changed[position] ^= 1;
			expect(() =>
				sodium.crypto_box_seal_open(
					changed,
					upstream.publicKey,
					upstream.privateKey,
				),
			).toThrow(refused);
		}
		expect(() =>
			sodium.crypto_box_seal_open(
				upstream.sealed,
				alice.publicKey,
				alice.privateKey,
			),
		).toThrow(refused);
	});

	test("refuses an all-zero public key, which would make the shared secret public", () => {
		expect(() =>
			sodium.crypto_box_seal(message, new Uint8Array(32)),
		).toThrow("invalid usage");
		const zeroSender = upstream.sealed.slice().fill(0, 0, 32);
		expect(() =>
			sodium.crypto_box_seal_open(
				zeroSender,
				upstream.publicKey,
				upstream.privateKey,
			),
		).toThrow("incorrect key pair for the given ciphertext");
	});

	test("refuses missing inputs, strings and wrong lengths", () => {
		const open = sodium.crypto_box_seal_open as (...inputs: unknown[]) => unknown;
		const seal = sodium.crypto_box_seal as (...inputs: unknown[]) => unknown;
		const sealed = upstream.sealed;
		const { publicKey, privateKey } = alice;
		expect(() => seal(null, publicKey)).toThrow(
			"message cannot be null or undefined",
		);
		expect(() => seal("text", publicKey)).toThrow(
			"unsupported input type for message",
		);
		expect(() => seal(message, publicKey.slice(1))).toThrow(
			"invalid publicKey length",
		);
		expect(() => open(sealed.slice(0, 47), publicKey, privateKey)).toThrow(
			"ciphertext is too short",
		);
		expect(() => open(sealed, publicKey, new Uint8Array(33))).toThrow(
			"invalid privateKey length",
		);
	});
});
