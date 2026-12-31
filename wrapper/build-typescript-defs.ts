#!/usr/bin/env bun

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	getTypeInfo,
	INPUT_TYPES,
	OUTPUT_TYPES,
	SIZES,
} from "./shared-types.ts";
import type { FunctionSymbol } from "./types.ts";
import { isFunctionSymbol } from "./types.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

class TypeScriptDefBuilder {
	private lines: string[] = [];

	build(symbols: FunctionSymbol[]): string {
		this.lines = [];
		this.addHeader();
		this.addReadyPromise();
		this.addDefaultExport(symbols);
		return `${this.lines.join("\n")}\n`;
	}

	private addHeader(): void {
		this.lines.push("// TypeScript definitions for libsodium-wrappers");
		this.lines.push("// Auto-generated - do not edit manually");
		this.lines.push("");
	}

	private addReadyPromise(): void {
		this.lines.push("/**");
		this.lines.push(
			" * Promise that resolves when the library is ready to use.",
		);
		this.lines.push(
			" * All crypto operations must wait for this promise to resolve.",
		);
		this.lines.push(" */");
		this.lines.push("export const ready: Promise<void>;");
		this.lines.push("");
	}

	private buildJsDoc(symbol: FunctionSymbol): string[] {
		const lines: string[] = [];

		lines.push("/**");
		for (const input of symbol.inputs ?? []) {
			const size = SIZES[input.length ?? ""];
			const sizeNote = size === undefined ? "" : ` (${size} bytes)`;
			lines.push(` * @param ${input.name}${sizeNote}`);
		}
		for (const output of symbol.outputs ?? []) {
			lines.push(` * @returns ${output.name}`);
		}
		for (const assert of symbol.assert_retval ?? []) {
			lines.push(` * @throws Error "${assert.or_else_throw}"`);
		}
		lines.push(" */");
		return lines;
	}

	private buildMethodDeclaration(symbol: FunctionSymbol): string[] {
		const params = (symbol.inputs ?? []).map(
			(input) => `${input.name}: ${getTypeInfo(INPUT_TYPES, input.type).ts}`,
		);
		const outputs = symbol.outputs ?? [];
		if (outputs.length !== 1) {
			throw new Error(`${symbol.name} must have exactly one output`);
		}
		const returnType = getTypeInfo(OUTPUT_TYPES, outputs[0].type).ts;
		return [
			...this.buildJsDoc(symbol),
			`${symbol.name}(${params.join(", ")}): ${returnType};`,
		];
	}

	// The functions exist only on the default export, as in upstream's module,
	// so unlike upstream's file this one does not declare them as named exports.
	private addDefaultExport(symbols: FunctionSymbol[]): void {
		this.lines.push("declare const sodium: {");
		this.lines.push("  readonly ready: Promise<void>;");
		for (const symbol of symbols) {
			for (const line of this.buildMethodDeclaration(symbol)) {
				this.lines.push(`  ${line}`);
			}
		}
		this.lines.push("};");
		this.lines.push("");
		this.lines.push("export default sodium;");
	}
}

function loadSymbols(symbolsDir: string): FunctionSymbol[] {
	const files = fs.readdirSync(symbolsDir).filter((f) => f.endsWith(".json"));
	const symbols: FunctionSymbol[] = [];

	for (const file of files.sort()) {
		const content = fs.readFileSync(path.join(symbolsDir, file), "utf8");
		const symbol = JSON.parse(content);
		if (isFunctionSymbol(symbol)) {
			symbols.push(symbol);
		}
	}

	return symbols;
}

function main(): void {
	const argv = process.argv;
	if (argv.length !== 3) {
		console.error("Usage: build-typescript-defs.ts <definitions path>");
		process.exit(1);
	}

	const symbols = loadSymbols(path.join(__dirname, "symbols"));
	fs.writeFileSync(argv[2], new TypeScriptDefBuilder().build(symbols));
}

main();
