export const INPUT_TYPES = {
	buf: { ts: "Uint8Array" },
	unsized_buf: { ts: "Uint8Array" },
	minsized_buf: { ts: "Uint8Array" },
} as const;

export const OUTPUT_TYPES = {
	buf: { ts: "Uint8Array" },
} as const;

export function getTypeInfo<Types extends object>(
	types: Types,
	type: string,
): Types[keyof Types] {
	if (!(type in types)) {
		throw new Error(`Unsupported type ${type}`);
	}
	return types[type as keyof Types];
}

// From libsodium's crypto_box.h.
// Upstream's wrapper asks the WebAssembly for these, which would need three more exported functions.
export const SIZES: Readonly<Record<string, number>> = {
	crypto_box_PUBLICKEYBYTES: 32,
	crypto_box_SECRETKEYBYTES: 32,
	crypto_box_SEALBYTES: 48,
};
