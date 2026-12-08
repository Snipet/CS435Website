import { describe, expect, it } from 'vitest';
import { readAction } from './code';
import type { Expr } from './types';

/** An expression in prefix form, for comparing shapes. */
function show(e: Expr): string {
	switch (e.kind) {
		case 'number':
			return String(e.value);
		case 'string':
			return JSON.stringify(e.value);
		case 'char':
			return `'${e.value}'`;
		case 'dollar':
			return `$${e.tag ? `<${e.tag}>` : ''}${e.n ?? '$'}`;
		case 'name':
			return e.name;
		case 'member':
			return `${show(e.object)}${e.arrow ? '->' : '.'}${e.name}`;
		case 'call':
			return `call(${[show(e.callee), ...e.args.map(show)].join(' ')})`;
		case 'new':
			return `new(${[e.name, ...e.args.map(show)].join(' ')})`;
		case 'unary':
			return `(${e.op} ${show(e.operand)})`;
		case 'binary':
			return `(${e.op} ${show(e.left)} ${show(e.right)})`;
		case 'ternary':
			return `(? ${show(e.test)} ${show(e.then)} ${show(e.else)})`;
		case 'assign':
			return `(= ${show(e.target)} ${show(e.value)})`;
	}
}

const statements = (code: string, params?: string[]) => {
	const read = readAction(code, 0, new Set(params));
	if (!read.statements) throw new Error(read.unread ?? 'unread');
	return read.statements.map((s) => show(s.expr));
};

describe('readAction: the actions of the slides', () => {
	it('reads $$ = $1 + $3; (slide 10)', () => {
		expect(statements(' $$ = $1 + $3; ')).toEqual(['(= $$ (+ $1 $3))']);
	});

	it('reads a member call: $$ = symTable.lookup ($1); (slide 10)', () => {
		expect(statements(' $$ = symTable.lookup ($1); ')).toEqual(['(= $$ call(symTable.lookup $1))']);
	});

	it('reads new: $$ = new TreeNode (StmtK, CmpdK, $2, $3); (slide 9)', () => {
		expect(statements('$$ = new TreeNode (StmtK, CmpdK, $2, $3);')).toEqual([
			'(= $$ new(TreeNode StmtK CmpdK $2 $3))'
		]);
	});

	it('reads an assignment to a %parse-param variable (slide 7)', () => {
		expect(statements('syntaxTree = $1;', ['syntaxTree'])).toEqual(['(= syntaxTree $1)']);
	});

	it('reads several statements, printf and cout', () => {
		expect(statements('printf ("%d\\n", $1); cout << $1 << endl; $$ = $1;')).toEqual([
			'call(printf "%d\\n" $1)',
			'(<< (<< cout $1) endl)',
			'(= $$ $1)'
		]);
	});
});

describe('readAction: expressions', () => {
	it('follows C precedence and associativity', () => {
		expect(statements('$$ = 1 + 2 * 3 - 4;')).toEqual(['(= $$ (- (+ 1 (* 2 3)) 4))']);
		expect(statements('$$ = -$1 * ($2 + 3) % 5;')).toEqual(['(= $$ (% (* (- $1) (+ $2 3)) 5))']);
		expect(statements('$$ = $1 < $2 && $2 <= $3 || !$1;')).toEqual([
			'(= $$ (|| (&& (< $1 $2) (<= $2 $3)) (! $1)))'
		]);
		expect(statements('$$ = $1 == 0 ? $2 : $3;')).toEqual(['(= $$ (? (== $1 0) $2 $3))']);
	});

	it('reads constants: numbers, characters and strings', () => {
		expect(statements("$$ = 0x1F + 010 + 2.5 + 'a';")).toEqual(["(= $$ (+ (+ (+ 31 8) 2.5) 'a'))"]);
		expect(statements('$$ = "ab" "cd";')).toEqual(['(= $$ "abcd")']);
		expect(statements("$$ = '\\n';")).toEqual(["(= $$ '\n')"]);
	});

	it('reads $<type>n, qualified names and arrows', () => {
		expect(statements('$<value>$ = $<value>2;')).toEqual(['(= $<value>$ $<value>2)']);
		expect(statements('std::cout << $1->name;')).toEqual(['(<< std::cout $1->name)']);
	});

	it('lists every $ reference, in order', () => {
		const read = readAction(' $$ = $1 + $3; ', 10);
		expect(read.refs.map((r) => [r.n, r.span.start, r.span.end])).toEqual([
			[null, 11, 13],
			[1, 16, 18],
			[3, 21, 23]
		]);
		expect(read.setsResult).toBe(true);
		expect(readAction('f ($1);', 0).setsResult).toBe(false);
	});

	it('reads an empty action', () => {
		expect(statements('')).toEqual([]);
		expect(statements(' ; ')).toEqual([]);
	});

	it('skips comments', () => {
		expect(statements('/* sum */ $$ = $1; // done')).toEqual(['(= $$ $1)']);
	});
});

describe('readAction: code that is not run', () => {
	const unread = (code: string) => readAction(code, 0).unread;

	it('leaves statements other than expressions unread, with the reason', () => {
		expect(unread('if ($1) $$ = 2;')).toBe(
			'The action is not run: the interpreter does not read if.'
		);
		expect(unread('int x = $1; $$ = x;')).toBe(
			'The action is not run: the interpreter does not read int.'
		);
		expect(unread('$$ = $1++;')).toBe('The action is not run: the interpreter does not read ++.');
		expect(unread('#define X 1\n$$ = X;')).toBe(
			'The action is not run: it has a preprocessor line.'
		);
		expect(unread('$$ = @1;')).toBe('The action is not run: it has a location (@1).');
		expect(unread('$$ = a[1];')).toBe(
			'The action is not run: the interpreter does not read [ ] (indexing).'
		);
	});

	it('takes only assignments to $$ and to %parse-param variables', () => {
		expect(unread('$1 = 2;')).toBe(
			'The action is not run: the interpreter does not read an assignment to $1.'
		);
		expect(unread('x = 2;')).toBe(
			'The action is not run: the interpreter does not read an assignment to x, which is not $$ or a %parse-param variable.'
		);
	});

	it('still lists the $ references of unread code', () => {
		const read = readAction('if ($1) $$ = $2;', 0);
		expect(read.statements).toBeNull();
		expect(read.refs.map((r) => r.n)).toEqual([1, null, 2]);
		expect(read.setsResult).toBe(true);
	});

	it("warns when the last statement has no ';', as bison does", () => {
		const read = readAction(' $$ = $1 ', 5);
		expect(read.statements).toHaveLength(1);
		expect(read.diagnostics.map((d) => [d.severity, d.message])).toEqual([
			['warning', "a ';' might be needed at the end of action code"]
		]);
	});
});
