import { describe, expect, it } from 'vitest';
import type { FunDecl, Node, VarDeclList } from './ast';
import { nodeText } from './ast';
import * as deck from './deck';
import { MAX_NESTING, MAX_SYNTAX_ERRORS, childrenOf, parseProgram } from './parse';

/** Every node of a tree, preorder. */
function nodes(root: Node): Node[] {
	const out: Node[] = [];
	const visit = (n: Node) => {
		out.push(n);
		for (const c of childrenOf(n)) visit(c);
	};
	visit(root);
	return out;
}

describe('parseProgram', () => {
	it.each(Object.entries(deck))('reads %s, as the slide writes it, without errors', (_, src) => {
		const r = parseProgram(src);
		expect(r.diagnostics).toEqual([]);
		expect(r.program).not.toBeNull();
	});

	it('builds the declaration and use nodes of slides 6–7', () => {
		const { program } = parseProgram(deck.SEMANTIC_ERRORS);
		const all = nodes(program!);
		const count = (kind: string) => all.filter((n) => n.kind === kind).length;
		expect(count('FunDecl')).toBe(2);
		expect(count('ParamDecl')).toBe(2);
		// int f[3]; int i, j, k; char* p; float k;
		expect(count('VarDecl')).toBe(6);
		// foo (…), printf (…)
		expect(count('CallExpr')).toBe(2);
		// f, j, i, foo, j, i, k, p, q
		expect(count('VarExpr')).toBe(9);
		const bar = program!.decls[1] as FunDecl;
		const ijk = bar.body.stmts[1] as VarDeclList;
		expect(ijk.decls.map((d) => d.name)).toEqual(['i', 'j', 'k']);
		const f = (bar.body.stmts[0] as VarDeclList).decls[0];
		expect([f.array, f.size]).toEqual([true, 3]);
		const p = bar.body.stmts[2] as VarDeclList;
		expect(p.type).toMatchObject({ name: 'char', pointer: 1 });
	});

	it('numbers the nodes in source order', () => {
		const { program } = parseProgram(deck.LIST_OF_TABLES);
		const ids = nodes(program!)
			.slice(1)
			.map((n) => (n as { id: number }).id);
		expect(ids).toEqual(ids.map((_, i) => i));
		expect(program!.nodeCount).toBe(ids.length);
	});

	it('reads a function declared inside a block (slide 33)', () => {
		const { program } = parseProgram(deck.TABLE_OF_LISTS);
		const f = program!.decls[0] as FunDecl;
		expect(f.body.stmts.map((s) => s.kind)).toEqual(['VarDeclList', 'WhileStmt', 'FunDecl']);
	});

	it('reads ... as a condition and as a statement', () => {
		const src = 'void f () { while (...) { int x; ... } if (...) ...; else { ... } }';
		const { program, diagnostics } = parseProgram(src);
		expect(diagnostics).toEqual([]);
		const body = (program!.decls[0] as FunDecl).body.stmts;
		expect(body.map((s) => s.kind)).toEqual(['WhileStmt', 'IfStmt']);
		const w = body[0] as Extract<Node, { kind: 'WhileStmt' }>;
		expect(w.cond.kind).toBe('SkipExpr');
		expect(nodes(w.body).map((n) => n.kind)).toEqual([
			'Block',
			'VarDeclList',
			'VarDecl',
			'SkipStmt'
		]);
	});

	it('reads classes, labels, member access and precedence', () => {
		const src = `class P { int x; P* next; }
int main () {
  P p; P* q;
  a: p.x = q->next->x + 2 * 3 - -1;
  if (1 < 2 && 3 != 4 || !false) goto a; else return 0;
}`;
		const { program, diagnostics } = parseProgram(src);
		expect(diagnostics).toEqual([]);
		const main = program!.decls[1] as FunDecl;
		const labeled = main.body.stmts[2];
		expect(labeled.kind).toBe('LabeledStmt');
		const assign = nodes(labeled).find((n) => n.kind === 'AssignExpr')!;
		expect(nodeText(src, assign)).toBe('p.x = q->next->x + 2 * 3 - -1');
		const sum = (assign as Extract<Node, { kind: 'AssignExpr' }>).value;
		// (q->next->x + 2 * 3) - (-1)
		expect(sum).toMatchObject({ kind: 'BinaryExpr', op: '-', right: { kind: 'UnaryExpr' } });
		expect(nodeText(src, (sum as Extract<Node, { kind: 'BinaryExpr' }>).left)).toBe(
			'q->next->x + 2 * 3'
		);
		const cond = (main.body.stmts[3] as Extract<Node, { kind: 'IfStmt' }>).cond;
		expect(cond).toMatchObject({ kind: 'BinaryExpr', op: '||' });
	});

	it('reports syntax errors and recovers at the next statement', () => {
		const src = 'int f () {\n  int x = ;\n  x = 1\n  return x;\n}\nint g () { return 1 }';
		const r = parseProgram(src);
		expect(r.program).toBeNull();
		expect(r.diagnostics.map((d) => d.message)).toEqual([
			'Expected an expression but found ";".',
			'Expected ";" after the expression but found "return".',
			'Expected ";" after return but found "}".'
		]);
		// The tree as far as it was read.
		expect(r.partial.decls.map((d) => (d as FunDecl).name)).toEqual(['f', 'g']);
	});

	it('reports an unknown type and a stray token', () => {
		expect(parseProgram('Foo x;').diagnostics[0].message).toBe(
			'Foo is not a type: no class Foo is declared.'
		);
		expect(parseProgram('x = 1;').diagnostics[0].message).toMatch(/^Expected a declaration/);
		expect(parseProgram('int f () { else; }').diagnostics[0].message).toBe(
			'This else has no if before it.'
		);
		expect(parseProgram('int f () { f (1)(2); }').diagnostics[0].message).toMatch(
			/^Only a name can be called/
		);
	});

	it('stops after too many errors or too deep a nesting', () => {
		const many = Array.from({ length: 40 }, () => 'int x = ;').join('\n');
		const r = parseProgram(`int f () {\n${many}\n}`);
		expect(r.diagnostics.filter((d) => d.severity === 'error')).toHaveLength(MAX_SYNTAX_ERRORS);
		expect(r.diagnostics.at(-1)?.severity).toBe('info');
		const deep = `int f () { return ${'('.repeat(MAX_NESTING + 5)}1${')'.repeat(MAX_NESTING + 5)}; }`;
		expect(parseProgram(deep).diagnostics[0].message).toMatch(/nests more than/);
		const chain = `int f () { return ${Array.from({ length: MAX_NESTING + 5 }, () => '1').join(' + ')}; }`;
		expect(parseProgram(chain).diagnostics[0].message).toMatch(/nests more than/);
		const ok = `int f () { return ${Array.from({ length: 100 }, () => '1').join(' + ')}; }`;
		expect(parseProgram(ok).diagnostics).toEqual([]);
	});
});
