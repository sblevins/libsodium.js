export interface SymbolInput {
	name: string;
	type: string;
	length?: string;
	min_length?: string;
	size?: string;
}

export interface SymbolOutput {
	name: string;
	type: string;
	length?: string;
	min_length?: string;
	size?: string;
}

export interface AssertRetval {
	condition: string;
	or_else_throw: string;
}

export interface FunctionSymbol {
	name: string;
	type: "function";
	inputs?: SymbolInput[];
	outputs?: SymbolOutput[];
	target?: string;
	return?: string;
	assert_retval?: AssertRetval[];
}

export function isFunctionSymbol(symbol: {
	type: string;
}): symbol is FunctionSymbol {
	return symbol.type === "function";
}
