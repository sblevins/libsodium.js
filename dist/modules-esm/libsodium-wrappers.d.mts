// TypeScript definitions for libsodium-wrappers
// Auto-generated - do not edit manually

/**
 * Promise that resolves when the library is ready to use.
 * All crypto operations must wait for this promise to resolve.
 */
export const ready: Promise<void>;

declare const sodium: {
  readonly ready: Promise<void>;
  /**
   * @param message
   * @param publicKey (32 bytes)
   * @returns ciphertext
   * @throws Error "invalid usage"
   */
  crypto_box_seal(message: Uint8Array, publicKey: Uint8Array): Uint8Array;
  /**
   * @param ciphertext
   * @param publicKey (32 bytes)
   * @param privateKey (32 bytes)
   * @returns plaintext
   * @throws Error "incorrect key pair for the given ciphertext"
   */
  crypto_box_seal_open(ciphertext: Uint8Array, publicKey: Uint8Array, privateKey: Uint8Array): Uint8Array;
};

export default sodium;
