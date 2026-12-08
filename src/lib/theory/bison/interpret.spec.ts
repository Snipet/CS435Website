import { describe, expect, it } from 'vitest';
import { readAction } from './code';
import {
	DEFAULT_NODE_LIMIT,
	DEFAULT_OUTPUT_LIMIT,
	formatNode,
	formatReal,
	formatValue,
	printf,
	runAction,
	type ActionContext
} from './interpret';
import { UNSET, type Value } from './types';

const int = (value: number): Value => ({ kind: 'int', value });
const str = (value: string): Value => ({ kind: 'string', value });

/** Runs `code` with `$1` … `$n` = `values`; `$$` starts as `$1`. */
function run(
	code: string,
	values: Value[] = [],
	extra: Partial<Pick<ActionContext, 'params' | 'symbols' | 'budget'>> = {}
) {
	const read = readAction(code, 0, new Set(extra.params?.keys() ?? []));
	if (!read.statements) throw new Error(read.unread ?? 'unread');
	const ctx: ActionContext = {
		dollar: (n) => values[n - 1],
		describe: (n) => `$${n}`,
		result: values[0] ?? UNSET,
		params: extra.params ?? new Map(),
		symbols: extra.symbols ?? new Map(),
		nodeIds: { next: 1 },
		budget: extra.budget ?? { nodes: DEFAULT_NODE_LIMIT, output: DEFAULT_OUTPUT_LIMIT }
	};
	const r = runAction(read.statements, ctx);
	return {
		...r,
		value: formatValue(r.result),
		messages: r.diagnostics.map((d) => `${d.severity}: ${d.message}`),
		output: r.effects.flatMap((e) => (e.kind === 'output' ? [`${e.stream}: ${e.text}`] : [])),
		ctx
	};
}

describe('formatValue', () => {
	it('writes each kind of value', () => {
		expect(formatValue(int(-7))).toBe('-7');
		expect(formatValue({ kind: 'real', value: 2.5 })).toBe('2.5');
		expect(formatValue({ kind: 'real', value: 3 })).toBe('3.0');
		expect(formatValue({ kind: 'char', value: '+' })).toBe("'+'");
		expect(formatValue({ kind: 'char', value: '\n' })).toBe("'\\n'");
		expect(formatValue(str('x"y'))).toBe('"x\\"y"');
		expect(formatValue({ kind: 'node', id: 3, name: 'TreeNode', args: [] })).toBe('TreeNode #3');
		expect(formatValue({ kind: 'symbolic', text: 'StmtK', prec: 15 })).toBe('StmtK');
		expect(formatValue(UNSET)).toBe('—');
	});

	it('writes doubles as C writes them', () => {
		expect(formatReal(1 / 0)).toBe('inf');
		expect(formatReal(0 / 0)).toBe('nan');
		expect(formatReal(0.1 + 0.2)).toBe('0.30000000000000004');
	});

	it('writes a node as the new that made it', () => {
		const node: Value = {
			kind: 'node',
			id: 4,
			name: 'TreeNode',
			args: [
				{ kind: 'symbolic', text: 'StmtK', prec: 15 },
				int(1),
				{ kind: 'node', id: 2, name: 'X', args: [] }
			]
		};
		expect(formatNode(node as Extract<Value, { kind: 'node' }>)).toBe(
			'new TreeNode (StmtK, 1, X #2)'
		);
	});
});

describe('runAction: the actions of Calculator.yy (slide 10)', () => {
	it('computes $$ = $1 + $3', () => {
		expect(run('$$ = $1 + $3;', [int(4), { kind: 'char', value: '+' }, int(3)]).value).toBe('7');
	});

	it('looks a name up in the symbol table: $$ = symTable.lookup ($1)', () => {
		const r = run('$$ = symTable.lookup ($1);', [str('x')], { symbols: new Map([['x', int(3)]]) });
		expect(r.value).toBe('3');
		expect(r.effects.map((e) => e.kind)).toEqual(['lookup']);
	});

	it('gives a symbolic value for a name not in the table, with a note', () => {
		const r = run('$$ = symTable.lookup ($1) + 1;', [str('y')]);
		expect(r.value).toBe('symTable.lookup ("y") + 1');
		expect(r.messages).toEqual([
			'info: y is not in the symbol table: symTable.lookup gives a symbolic value.'
		]);
	});

	it('keeps $$ = $1 when the action does not set it', () => {
		expect(run('f ($1);', [int(5)]).value).toBe('5');
	});
});

describe('runAction: C arithmetic', () => {
	it('divides ints with truncation, and takes the remainder', () => {
		expect(run('$$ = $1 / 2;', [int(-7)]).value).toBe('-3');
		expect(run('$$ = $1 % 4;', [int(-7)]).value).toBe('-3');
	});

	it('wraps an int overflow, and says so', () => {
		const r = run('$$ = $1 * 2;', [int(2147483647)]);
		expect(r.value).toBe('-2');
		expect(r.messages).toEqual(['warning: 2147483647 * 2 overflows int: it wraps to -2.']);
	});

	it('mixes ints and doubles as C does', () => {
		expect(run('$$ = $1 / 2.0;', [int(7)]).value).toBe('3.5');
		expect(run('$$ = 1 / 0.0;').messages).toEqual([
			'warning: Division by zero gives inf (or nan) for a double.'
		]);
	});

	it('stops at an int division by zero, keeping $$', () => {
		const r = run('$$ = $1 / 0;', [int(7)]);
		expect(r.failed).toBe(true);
		expect(r.value).toBe('7');
		expect(r.messages).toEqual(['error: Division by zero: 7 / 0.']);
	});

	it('computes comparisons, ! , && , || and ?: as 0 or 1', () => {
		expect(run('$$ = ($1 < 3) + ($1 == 2) + !$1;', [int(2)]).value).toBe('2');
		expect(run('$$ = $1 && 0 || 1;', [int(2)]).value).toBe('1');
		expect(run('$$ = $1 > 1 ? 10 : 20;', [int(2)]).value).toBe('10');
	});

	it('takes a character as its code', () => {
		expect(run("$$ = $1 - '0';", [{ kind: 'char', value: '7' }]).value).toBe('7');
	});

	it('rejects arithmetic on a string or a node', () => {
		expect(run('$$ = $1 + 1;', [str('x')]).messages).toEqual([
			'error: The left operand of + is a string, not a number.'
		]);
		expect(run('$$ = $1 == "x";', [str('x')]).messages).toEqual([
			'error: == on strings compares pointers; compare their text with strcmp.'
		]);
	});

	it('warns of a value that is not set', () => {
		expect(run('$$ = $1;', [UNSET]).messages).toEqual(['warning: $1 has no value.']);
	});
});

describe('runAction: values it does not compute', () => {
	it('keeps enum constants and unknown calls as code', () => {
		expect(run('$$ = StmtK;').value).toBe('StmtK');
		const r = run('$$ = f ($1, "a") * 2;', [int(2)]);
		expect(r.value).toBe('f (2, "a") * 2');
		expect(r.effects.map((e) => e.kind)).toEqual(['call']);
	});

	it('adds parentheses where C needs them', () => {
		expect(run('$$ = (f () + 1) * 2;').value).toBe('(f () + 1) * 2');
		expect(run('$$ = 1 - (f () - 2);').value).toBe('1 - (f () - 2)');
		expect(run('$$ = -(f () + 1);').value).toBe('-(f () + 1)');
	});
});

describe('runAction: nodes (slide 9)', () => {
	it('makes a node with new, its arguments in order', () => {
		const a: Value = { kind: 'node', id: 7, name: 'Decls', args: [] };
		const b: Value = { kind: 'node', id: 8, name: 'Stmts', args: [] };
		const r = run('$$ = new TreeNode (StmtK, CmpdK, $2, $3);', [
			{ kind: 'char', value: '{' },
			a,
			b
		]);
		expect(r.result).toEqual({
			kind: 'node',
			id: 1,
			name: 'TreeNode',
			args: [
				{ kind: 'symbolic', text: 'StmtK', prec: 15 },
				{ kind: 'symbolic', text: 'CmpdK', prec: 15 },
				a,
				b
			]
		});
		expect(r.ctx.nodeIds.next).toBe(2);
	});

	it('stops when the nodes run out', () => {
		const r = run('$$ = new X ();', [], { budget: { nodes: 0, output: 10 } });
		expect(r.messages).toEqual([
			`error: Stopped: the actions make more than ${DEFAULT_NODE_LIMIT} nodes.`
		]);
	});

	it('sets a %parse-param variable (slide 7)', () => {
		const params = new Map<string, Value>([['syntaxTree', UNSET]]);
		const r = run('syntaxTree = $1;', [int(4)], { params });
		expect(params.get('syntaxTree')).toEqual(int(4));
		expect(r.effects.map((e) => e.kind)).toEqual(['param']);
	});
});

describe('runAction: output', () => {
	it('writes with printf, puts, putchar and cout', () => {
		const r = run(
			'printf ("%d + %s = %5.2f\\n", $1, "b", 2.5); puts ("x"); putchar (\'!\'); cout << $1 << endl;',
			[int(3)]
		);
		expect(r.output).toEqual(['stdout: 3 + b =  2.50\nx\n!3\n']);
	});

	it('writes yyerror and cerr to the error stream', () => {
		expect(run('yyerror ("bad");').output).toEqual(['stderr: bad\n']);
		expect(
			run('yyerror (syntaxTree, "bad");', [], { params: new Map([['syntaxTree', UNSET]]) }).output
		).toEqual(['stderr: bad\n']);
		expect(run('std::cerr << "no" << std::endl;').output).toEqual(['stderr: no\n']);
	});

	it('stops when the output runs out', () => {
		const r = run('puts ("hello");', [], { budget: { nodes: 1, output: 3 } });
		expect(r.failed).toBe(true);
	});

	it('inserts into the symbol table', () => {
		const symbols = new Map<string, Value>();
		run('insert ($1, $3);', [str('x'), { kind: 'char', value: '=' }, int(4)], { symbols });
		expect([...symbols]).toEqual([['x', int(4)]]);
	});
});

describe('printf', () => {
	const fmt = (format: string, ...args: Value[]) => {
		const warnings: string[] = [];
		return { out: printf(format, args, (m) => warnings.push(m)), warnings };
	};

	it('formats C conversions', () => {
		expect(
			fmt('%d|%5d|%-3d|%x|%c|%%', int(42), int(7), int(1), int(255), { kind: 'char', value: 'z' })
				.out
		).toBe('42|    7|1  |ff|z|%');
		expect(
			fmt('%.3f %e', { kind: 'real', value: Math.PI }, { kind: 'real', value: 1234.5 }).out
		).toBe('3.142 1.234500e+03');
	});

	it('warns of a mismatch between the format and the arguments', () => {
		expect(fmt('%d %d', int(1)).warnings).toEqual([
			'printf has more conversions than arguments (%d)'
		]);
		expect(fmt('%d', int(1), int(2)).warnings).toEqual([
			'printf has more arguments than conversions'
		]);
		expect(fmt('%s', int(1)).warnings).toEqual(['%s is given an int']);
	});
});
