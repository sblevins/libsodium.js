#!/usr/bin/env bun

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type {
	FunctionSymbol,
	SymbolInput,
	SymbolOutput,
} from "./types.ts";
import { SIZES } from "./shared-types.ts";
import { isFunctionSymbol } from "./types.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class WrapperBuilder {
	private macros: Map<string, string>;
	private templateCode: string;
	private functionsCode: string[] = [];
	private exportsCode: string[] = [];

	constructor(
		private libsodiumModuleName: string,
		private wrappersPath: string,
	) {
		this.macros = this.loadMacros();
		this.templateCode = this.loadTemplate("wrap-esm-template.js");
	}

	private loadMacros(): Map<string, string> {
		const macros = new Map<string, string>();
		const files = fs.readdirSync(path.join(__dirname, "macros"));

		for (const file of files) {
			const name = file.replace(".js", "");
			if (!/^[a-z0-9_]+$/.test(name)) continue;

			const code = fs.readFileSync(
				path.join(__dirname, "macros", file),
				"utf8",
			);
			macros.set(name, code);
		}

		return macros;
	}

	private loadTemplate(filename: string): string {
		return fs.readFileSync(path.join(__dirname, filename), "utf8");
	}

	build(symbols: FunctionSymbol[]): void {
		for (const [name, size] of Object.entries(SIZES)) {
			this.functionsCode.push(`const ${name} = ${size};`);
		}
		for (const symbol of symbols) {
			this.buildSymbolFunction(symbol);
		}

		this.buildFunctionExports(symbols);
		this.writeOutputFiles();
	}

	private buildSymbolFunction(symbol: FunctionSymbol): void {
		const inputs = symbol.inputs ?? [];
		const outputs = symbol.outputs ?? [];
		const params = inputs.map((p) => p.name);

		const lines: string[] = [];
		lines.push(`function ${symbol.name}(${params.join(", ")}) {`);
		lines.push("  var address_pool = [];");
		lines.push("");

		const bodyLines = this.buildFunctionBody(symbol, inputs, outputs);
		lines.push(...this.indent(bodyLines, 1));

		lines.push("}");
		lines.push("");

		this.functionsCode.push(lines.join("\n"));
	}

	private buildFunctionBody(
		symbol: FunctionSymbol,
		inputs: SymbolInput[],
		outputs: SymbolOutput[],
	): string[] {
		const lines: string[] = [];

		for (const input of inputs) {
			lines.push(...this.applyInputMacro(input));
		}

		for (const output of outputs) {
			lines.push(...this.applyOutputMacro(output));
		}

		lines.push(...this.buildReturnLogic(symbol));

		return lines;
	}

	private applyInputMacro(input: SymbolInput): string[] {
		const macroCode = this.macros.get(`input_${input.type}`);
		if (!macroCode) {
			console.error(`Unsupported input type ${input.type}?`);
			process.exit(1);
		}
		return this.substituteMacro(macroCode, input).split("\n");
	}

	private applyOutputMacro(output: SymbolOutput): string[] {
		const macroCode = this.macros.get(`output_${output.type}`);
		if (!macroCode) {
			console.error(`What is the output type ${output.type}?`);
			process.exit(1);
		}
		return this.substituteMacro(macroCode, output).split("\n");
	}

	private substituteMacro(
		code: string,
		variable: SymbolInput | SymbolOutput,
	): string {
		let result = code;
		result = result.split("{var_name}").join(variable.name);
		if (variable.length !== undefined) {
			result = result.split("{var_length}").join(variable.length);
		}
		if (variable.min_length !== undefined) {
			result = result.split("{var_min_length}").join(variable.min_length);
		}
		return result;
	}

	private buildReturnLogic(symbol: FunctionSymbol): string[] {
		const lines: string[] = [];

		if (symbol.assert_retval !== undefined) {
			let target = symbol.target!;
			if (symbol.assert_retval.length > 1) {
				lines.push(`var _ret = ${target};`);
				target = "_ret";
			}

			if (symbol.return !== undefined) {
				for (const assert of symbol.assert_retval) {
					lines.push(`if ((${target}) ${assert.condition}) {`);
					lines.push(...this.indent(this.returnAndFreePool(symbol.return), 1));
					lines.push("}");
					lines.push(
						`_free_and_throw_error(address_pool, "${assert.or_else_throw}");`,
					);
				}
			} else {
				for (const assert of symbol.assert_retval) {
					lines.push(`if (!((${target}) ${assert.condition})) {`);
					lines.push(
						`\t_free_and_throw_error(address_pool, "${assert.or_else_throw}");`,
					);
					lines.push("}");
					lines.push("_free_pool(address_pool);");
				}
			}
		} else if (symbol.return !== undefined) {
			lines.push(this.ensureSemicolon(symbol.target!));
			lines.push(...this.returnAndFreePool(symbol.return));
		} else {
			lines.push(this.ensureSemicolon(symbol.target!));
		}

		return lines;
	}

	private buildFunctionExports(symbols: FunctionSymbol[]): void {
		const sortedNames = symbols.map((s) => s.name).sort();
		const keys = sortedNames.map((name) => `"${name}"`);
		const functions = sortedNames;

		this.exportsCode.push(`var exported_functions = [${keys.join(", ")}];`);
		this.exportsCode.push(`var functions = [${functions.join(", ")}];`);
		this.exportsCode.push("for (var i = 0; i < functions.length; i++) {");
		this.exportsCode.push(
			'  if (typeof libsodium["_" + exported_functions[i]] === "function") {',
		);
		this.exportsCode.push("    exports[exported_functions[i]] = functions[i];");
		this.exportsCode.push("  }");
		this.exportsCode.push("}");
	}

	private writeOutputFiles(): void {
		const functionsText = this.functionsCode.join("\n");
		const exportsText = this.exportsCode.join("\n");

		const output = this.applyTemplate(this.templateCode, {
			wraps: functionsText,
			exports: this.indent(exportsText.split("\n"), 2).join("\n"),
			libsodium: this.libsodiumModuleName,
		});
		fs.writeFileSync(this.wrappersPath, output);
	}

	private applyTemplate(
		template: string,
		values: { wraps: string; exports: string; libsodium: string },
	): string {
		return template
			.split("/*{{wraps_here}}*/")
			.join(values.wraps)
			.split("/*{{exports_here}}*/")
			.join(values.exports)
			.split("/*{{libsodium}}*/")
			.join(values.libsodium);
	}

	// Copying the result out can throw, and the pool still has to be wiped then.
	private returnAndFreePool(expression: string): string[] {
		return [
			"try {",
			`  return (${expression});`,
			"} finally {",
			"  _free_pool(address_pool);",
			"}",
		];
	}

	private indent(lines: string[], count: number): string[] {
		const prefix = "  ".repeat(count);
		return lines.map((line) => (line === "" ? "" : prefix + line));
	}

	private ensureSemicolon(s: string): string {
		return s.endsWith(";") ? s : `${s};`;
	}
}

function loadSymbols(): FunctionSymbol[] {
	const symbolsDir = path.join(__dirname, "symbols");
	const files = fs.readdirSync(symbolsDir).sort();
	const symbols: FunctionSymbol[] = [];

	for (const file of files) {
		if (!file.endsWith(".json")) continue;

		const text = fs.readFileSync(path.join(symbolsDir, file), "utf8");
		let symbol: unknown;
		try {
			symbol = JSON.parse(text);
		} catch {
			console.error(`Invalid symbol file for ${file}`);
			process.exit(1);
		}

		if (isFunctionSymbol(symbol as FunctionSymbol)) {
			symbols.push(symbol as FunctionSymbol);
		} else {
			console.error(`Unknown symbol type in ${file}`);
			process.exit(1);
		}
	}

	return symbols;
}

function main(): void {
	const argv = process.argv;
	if (argv.length !== 4) {
		console.error(
			"Usage: build-wrappers.ts <libsodium module name> <wrappers path>",
		);
		process.exit(1);
	}

	const libsodiumModuleName = argv[2];
	const wrappersPath = argv[3];

	const builder = new WrapperBuilder(libsodiumModuleName, wrappersPath);
	builder.build(loadSymbols());
}

main();
