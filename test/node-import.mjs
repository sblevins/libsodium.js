// Intent: the shipped module has to work in Node.js, where its first user runs it; the other tests run in bun.
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";

import sodium from "../dist/modules-esm/libsodium-wrappers.mjs";

await sodium.ready;

const jwk = generateKeyPairSync("x25519").privateKey.export({ format: "jwk" });
const publicKey = new Uint8Array(Buffer.from(jwk.x, "base64url"));
const privateKey = new Uint8Array(Buffer.from(jwk.d, "base64url"));
const message = new TextEncoder().encode("Sealed and opened in Node.js.");

const sealed = sodium.crypto_box_seal(message, publicKey);
assert.equal(sealed.length, message.length + 48);
assert.deepEqual(sodium.crypto_box_seal_open(sealed, publicKey, privateKey), message);
console.log(`Sealed and opened a message in Node.js ${process.version}.`);
