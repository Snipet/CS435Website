import type { Question } from '$lib/components/exam/types';

export const questions: Question[] = [
	{
		id: 'semantic-phase-of-error',
		kind: 'select',
		topic: 'semantic',
		prompt:
			'By the slides, lexical analysis detects inputs with illegal tokens, parsing detects inputs with ill-formed parse trees, and semantic analysis, the last front-end phase, catches the remaining errors. Select every input whose error is caught by **semantic analysis** and by neither earlier phase.',
		options: [
			{
				text: '`int main# 3.14.15`',
				correct: false,
				why: 'The slides give this input as one with illegal tokens: lexical analysis detects it.'
			},
			{
				text: '`int k; float k;` with both declarations in one scope',
				correct: true,
				why: 'A multiple declaration: each declaration is well formed, and a variable may be declared only once in a scope.'
			},
			{
				text: '`int x 3 ;`',
				correct: false,
				why: 'Every token is legal, but the parse tree is ill-formed: parsing detects it.'
			},
			{
				text: '`j = i + q;` where `i` and `j` are declared `int` and `q` has no declaration',
				correct: true,
				why: 'An undeclared variable: the statement is well formed, and the missing declaration shows only when the use is processed.'
			},
			{
				text: '`int main { ; }`',
				correct: false,
				why: 'The slides give this input as one with an ill-formed parse tree: parsing detects it.'
			},
			{
				text: '`foo (1, 2, 3);` where `foo` is declared with two parameters',
				correct: true,
				why: 'Wrong arguments: a call needs the right number and types of arguments, which is checked against the declaration.'
			},
			{
				text: '`break;` in a function body, outside every loop and switch',
				correct: true,
				why: 'The statement is well formed; that it is valid only within a loop or switch body is a contextual constraint checked by the semantic analyzer.'
			}
		],
		cite: { deck: '17', slide: [3, 40] },
		explanation:
			'Lexical analysis detects illegal tokens (`int main# 3.14.15`) and parsing detects ill-formed parse trees (`int x 3 ;`, `int main { ; }`). The typical semantic errors are multiple declarations, undeclared variables, type mismatches and wrong arguments; and among the contextual constraints of type checking, control transfer statements such as `break` are valid only within loop or switch bodies.'
	},
	{
		id: 'semantic-two-phase-work',
		kind: 'select',
		topic: 'semantic',
		group: 'semantic-two-phases',
		prompt:
			'The simple semantic analyzer of the slides works in two phases, each traversing the AST. Select everything that is part of **phase 1**.',
		options: [
			{
				text: 'Adding new entries to the symbol table for the declarations of each scope.',
				correct: true,
				why: 'Phase 1 processes the declarations of each scope and adds new entries to the symbol table.'
			},
			{
				text: 'Determining the type of each expression.',
				correct: false,
				why: 'Phase 2 does this, with the decl links that phase 1 left on the use nodes.'
			},
			{
				text: 'Reporting variables that are multiply declared.',
				correct: true,
				why: 'It is part of processing the declarations of a scope in phase 1.'
			},
			{
				text: 'Processing the statements of each scope, not only its declarations.',
				correct: true,
				why: 'Phase 1 processes the declarations and then the statements of each scope; phase 2 processes all statements again.'
			},
			{
				text: 'Finding uses of undeclared variables.',
				correct: true,
				why: 'It is part of processing the statements of a scope in phase 1.'
			},
			{
				text: 'Finding type errors, for example a call whose argument count is not the number of formal parameters.',
				correct: false,
				why: 'Type errors are found in phase 2, which checks the call against the declaration its use node points to.'
			},
			{
				text: 'Updating the "ID" use nodes of the AST to point to the appropriate "decl" nodes.',
				correct: true,
				why: 'Phase 1 binds each use to its declaration in this way while it processes the statements.'
			}
		],
		cite: { deck: '17', slide: [6, 7] },
		explanation:
			'Phase 1, for each scope, processes the declarations (new symbol-table entries, multiply declared variables) and then the statements (undeclared variables, use nodes updated to point to their decl nodes). Phase 2 processes all statements again and uses the decl links to determine the type of each expression and to find type errors.'
	},
	{
		id: 'semantic-phase-two-needs',
		kind: 'select',
		topic: 'semantic',
		group: 'semantic-two-phases',
		prompt:
			'Phase 1 of the slides’ semantic analyzer has processed every declaration and every use of a program. Phase 2 now has to determine the type of a use of a variable `x` inside an expression. By the slides, select everything phase 2 needs for that.',
		options: [
			{
				text: 'The symbol table, to look up `x` in the current scope.',
				correct: false,
				why: 'Once every use is linked to its decl node, the symbol table itself is no longer needed.'
			},
			{
				text: 'The link from the use node of `x` to its decl node.',
				correct: true,
				why: 'Phase 2 uses the decl links to determine the type of each expression.'
			},
			{
				text: 'The symbol table, to look up `x` in the current and enclosing scopes.',
				correct: false,
				why: 'That lookup was made once, in phase 1; its result is the link on the use node.'
			},
			{
				text: 'The current level number, to choose among the declarations of `x`.',
				correct: false,
				why: 'The choice among the declarations of `x` was made in phase 1, when the use was linked.'
			}
		],
		cite: { deck: '17', slide: 7 },
		explanation:
			'After phase 1 has processed the statements, each use node points to its decl node and the symbol table is no longer needed. Phase 2 uses the decl links to determine the type of each expression and to find type errors.'
	},
	{
		id: 'semantic-table-unneeded',
		kind: 'open',
		topic: 'semantic',
		group: 'semantic-two-phases',
		prompt:
			'The slides state that once phase 1 is done, the symbol table itself is no longer needed. Explain why phase 2 can determine the type of every expression and find the type errors without it.',
		answer:
			'Phase 1 processes every use in the program: it looks the name up in the symbol table to find the declaration to which the use corresponds, and it records the answer in the AST by linking the use node, a "var" or "call" node, to the decl node. The decl node holds the type of the declared name, which is what phase 2 needs to type the use and to check it. Phase 2 follows the link from each use to its decl node, so it never looks a name up, and looking names up is all the symbol table is needed for.',
		rubric: [
			'Phase 1 processes every use in the program and links its use node (a "var" or "call" node) to the decl node of the declaration to which it corresponds.',
			'The decl node holds the type of the declared name, which is what phase 2 needs to type a use and to check it.',
			'Phase 2 reaches the declaration of every name through that link, so it never has to look a name up in the symbol table.'
		],
		cite: { deck: '17', slide: [7, 22] },
		explanation:
			'The symbol table is only needed to answer two questions, about a declaration and about a use. Once all declarations have been processed and every "var" or "call" node is linked with its decl node, phase 2 uses the decl links to determine the type of each expression and to find type errors.'
	},
	{
		id: 'semantic-decl-use-classes',
		kind: 'fill',
		topic: 'semantic',
		group: 'semantic-decl-use-nodes',
		prompt:
			'The slides’ semantic analyzer processes declaration nodes and updates use nodes to point to them. Give the class names the slides write for these AST nodes, separated by commas. Each name is a short word for what is declared or used, followed by `Decl` for a declaration node or by `Expr` for a use node.\n\nThe three types of declaration node (in any order): [[1]]\n\nThe two types of use node the slides give as examples (in any order): [[2]]',
		blanks: [
			{
				label: 'Declaration node types',
				answer: 'VarDecl, FunDecl, ParamDecl',
				match: 'set',
				wide: true
			},
			{
				label: 'Use node types',
				answer: 'VarExpr, CallExpr',
				match: 'set',
				wide: true
			}
		],
		cite: { deck: '17', slide: [6, 7] },
		explanation:
			'Processing the declarations means processing the VarDecl, FunDecl and ParamDecl nodes. The "ID" use nodes that are updated to point to the appropriate decl nodes are, for example, VarExpr and CallExpr nodes.'
	},
	{
		id: 'semantic-use-nodes-fragment',
		kind: 'select',
		topic: 'semantic',
		group: 'semantic-decl-use-nodes',
		prompt:
			'The slides’ semantic analyzer adds a symbol-table entry for each declaration node and updates each use node to point to its declaration node. A use node, in this sense, is a node whose name the analyzer looks up in the symbol table to find the declaration the name corresponds to. In the program below, select every item that is a **use** node.',
		code: `int sq (int n) { return n * n; }
int main () {
  int a;
  a = sq (3);
  return a;
}`,
		options: [
			{
				text: '`int n` in the header of `sq`',
				correct: false,
				why: 'A ParamDecl: a declaration node, entered in the symbol table.'
			},
			{
				text: 'The `n` to the left of `*` in `return n * n;`',
				correct: true,
				why: 'A VarExpr: it is updated to point to the ParamDecl of `n`.'
			},
			{
				text: '`int a;`',
				correct: false,
				why: 'A VarDecl: a declaration node, entered in the symbol table.'
			},
			{
				text: 'The `a` to the left of `=` in `a = sq (3);`',
				correct: true,
				why: 'A VarExpr: the name of an assignment target is looked up like any other (the slides’ example of a use before the declaration is `x = 1;`), and it is linked to the VarDecl of `a`.'
			},
			{
				text: 'The literal `3`',
				correct: false,
				why: 'A literal is not a name: it has no declaration to point to.'
			},
			{
				text: '`sq (3)` in `a = sq (3);`',
				correct: true,
				why: 'A CallExpr: it is updated to point to the FunDecl of `sq`.'
			},
			{
				text: '`int main () { ... }` as a whole',
				correct: false,
				why: 'A FunDecl: a declaration node; `main` is entered in the symbol table.'
			}
		],
		cite: { deck: '17', slide: [6, 7] },
		tool: 'symbol-table',
		explanation:
			'The declaration nodes are VarDecl, FunDecl and ParamDecl; the use nodes are VarExpr and CallExpr. Every occurrence of a variable name in a statement is looked up and linked to its declaration, on either side of an assignment, and so is the function name of a call; a literal is neither a declaration nor a use.'
	},
	{
		id: 'semantic-kinds-test-class',
		kind: 'select',
		topic: 'semantic',
		prompt:
			'The Java class below is the slides’ scoping example. With `int Test = 2;` left as a comment, as shown, it is legal Java. Select every statement that is true by the slides.',
		code: `class Test {
  int Test = 0;

  void Test () {
    double Test = 1;
    {
      //int Test = 2;
    }
  }
}`,
		options: [
			{
				text: 'The field and the method are both declared in the scope of the class; both can be named `Test` because their declarations involve different kinds of names.',
				correct: true,
				why: 'In most languages the same name can be declared several times if its declarations involve different kinds of names, even in one scope.'
			},
			{
				text: 'The field `int Test` and the local variable `double Test` are declared in the same scope.',
				correct: false,
				why: 'The field is declared in the scope of the class, the local variable in the scope of the method body.'
			},
			{
				text: 'With the comment marks removed, `int Test = 2;` is illegal in Java: its block is an inner scope of the method body, which already defines the variable `double Test`.',
				correct: true,
				why: 'In Java, inner scopes cannot define variables defined in outer scopes.'
			},
			{
				text: 'In most languages, the same name can be declared more than once only if all of its declarations occur in different scopes.',
				correct: false,
				why: 'The slides give two conditions joined by "and/or": different scopes, or different kinds of names. The field and the method here share a scope.'
			},
			{
				text: 'Under the rule the slides assume for C-, one declaration of a name per scope even for different kinds of names, the field and the method could not both be named `Test`.',
				correct: true,
				why: 'Both are declared in the scope of the class, so the second would be a multiple declaration.'
			},
			{
				text: 'Java and C++ allow two functions of the same name in one scope when their signatures differ, as `int add (int a, int b)` and `void add (int a)` do.',
				correct: true,
				why: 'Java and C++ allow overloading: signatures must be unique, and the number of parameters is part of the signature.'
			},
			{
				text: 'Where the slides introduce the symbol table, the kind of name is among the attributes an entry associates with a name, next to the type, the nest level and the memory location.',
				correct: true,
				why: 'An entry associates a name with various attributes, like the kind of name, the type, the nest level and the memory location; only the simplified entries of the two implementations leave the kind out.'
			}
		],
		cite: { deck: '17', slide: [8, 12] },
		tool: 'symbol-table',
		explanation:
			'The same name can be declared multiple times if its declarations occur in different scopes and/or involve different kinds of names: here the field and the method share the scope of the class and differ in kind, and the local variable is in another scope. In Java, inner scopes cannot define variables defined in outer scopes, which is why the declaration in the inner block of the method is commented out. C- is assumed to allow one declaration of a name per scope, even for different kinds of names.'
	},
	{
		id: 'semantic-kinds-of-names',
		kind: 'select',
		topic: 'semantic',
		prompt:
			'The slides quote a list of what an identifier (name) can denote in C++: an object or variable name; a class, structure, or union name; an enumerated type name; a member of a class, structure, union, or enumeration; a function or class-member function; a typedef/using name; a label name; a macro name; a macro parameter. Select every statement that gives the kind of the name in the C++ fragment below correctly.',
		code: `#define SQ(v) ((v) * (v))
typedef double Real;
enum Color { RED, GREEN };
struct Point { Real x; Real y; Color c; };

Real norm (Point p) {
  Real s = SQ (p.x) + SQ (p.y);
again:
  if (s > 100) { s = s / 2; goto again; }
  return s;
}`,
		options: [
			{
				text: '`SQ` is a macro name.',
				correct: true,
				why: '`#define SQ(v)` defines the macro `SQ`.'
			},
			{
				text: '`v` is a macro name.',
				correct: false,
				why: '`v` is the parameter of the macro `SQ`: a macro parameter, which the list keeps apart from a macro name.'
			},
			{
				text: '`Real` is a typedef/using name.',
				correct: true,
				why: '`typedef double Real;` declares `Real` as another name for the type `double`.'
			},
			{
				text: '`Color` is a class, structure, or union name.',
				correct: false,
				why: '`enum Color` declares an enumeration: `Color` is an enumerated type name.'
			},
			{
				text: '`GREEN` is a member of a class, structure, union, or enumeration.',
				correct: true,
				why: '`GREEN` is a member of the enumeration `Color`.'
			},
			{
				text: '`Point` is a class, structure, or union name.',
				correct: true,
				why: '`struct Point` declares a structure.'
			},
			{
				text: '`x` is a member of a class, structure, union, or enumeration.',
				correct: true,
				why: '`x` is declared inside `struct Point`: a member of a structure.'
			},
			{
				text: '`norm` is an object or variable name.',
				correct: false,
				why: '`norm` is declared with a parameter list and a body: a function.'
			},
			{
				text: '`s` is an object or variable name.',
				correct: true,
				why: '`Real s = ...;` declares a local variable.'
			},
			{
				text: '`again` is a label name.',
				correct: true,
				why: '`again:` labels a statement, and `goto again;` jumps to it.'
			}
		],
		cite: { deck: '17', slide: 9 },
		explanation:
			'By the list: `SQ` is a macro name and `v` its macro parameter; `Real` a typedef/using name; `Color` an enumerated type name and `RED`, `GREEN` members of an enumeration; `Point` a structure name and `x`, `y`, `c` its members; `norm` a function; `p` and `s` object or variable names; `again` a label name. In most languages the same name can be declared several times if its declarations involve different kinds of names.'
	},
	{
		id: 'semantic-cminus-redeclarations',
		kind: 'select',
		topic: 'semantic',
		group: 'semantic-function-name-table',
		prompt:
			'Assume the rules the slides assume for C-: a name may not be declared more than once in the same scope, even for different kinds of names; the same name may be declared in nested scopes; a function’s parameters and the local variables declared at the beginning of its body share one scope; and a function’s name belongs to the scope around the function. The body of a while loop is a scope of its own. Select every declaration that is reported as **multiply declared**.',
		code: ` 1  int total;
 2  void total () { ... }
 3  int f (int n, int m) {
 4    int n;
 5    int f;
 6    while (...) {
 7      int m;
 8      double total;
 9    }
10  }`,
		options: [
			{
				text: 'The function `total` on line 2',
				correct: true,
				why: 'The outermost scope already holds the variable `total` of line 1, and a different kind of name does not make a second declaration legal in C-.'
			},
			{
				text: 'The parameter `m` on line 3',
				correct: false,
				why: 'It is the first declaration of `m` in the scope of the parameters and locals of `f`.'
			},
			{
				text: '`int n` on line 4',
				correct: true,
				why: 'The parameter `n` is in the same scope: parameters and the locals at the beginning of the body share one scope.'
			},
			{
				text: '`int f` on line 5',
				correct: false,
				why: 'The function name `f` is in the outermost scope; this is the first `f` in the scope of the parameters and locals, which is nested in it.'
			},
			{
				text: '`int m` on line 7',
				correct: false,
				why: 'The body of the while loop is a new scope nested in the scope of the parameter `m`, and a nested scope may declare the name again.'
			},
			{
				text: '`double total` on line 8',
				correct: false,
				why: 'It is the only declaration of `total` in the scope of the while body; the `total` of line 1 is in an enclosing scope.'
			}
		],
		cite: { deck: '17', slide: 20 },
		tool: 'symbol-table',
		explanation:
			'A declaration is multiply declared only if the same name is already declared in the current scope. That holds for the function `total` (the outermost scope holds the variable `total`; the kind of name does not matter in C-) and for `int n` (same scope as the parameter `n`). `int f`, `int m` and `double total` are first declarations in their own scopes.'
	},
	{
		id: 'semantic-scope-levels-k',
		kind: 'select',
		topic: 'semantic',
		prompt:
			'The slides ask which declarations of this function are legal in C++ and in Java. Assume that the parameters and the function body share one scope (as the slides do for C-), that the body of the while loop is a scope of its own, and that nesting levels are numbered as in the slides’ symbol-table examples. Select every statement that is true.',
		code: `void f (int k) {
  int k = 2;
  while (k != 0) {
    int k = 1;
  }
}`,
		options: [
			{
				text: '`int k = 2` is a legal declaration in C++.',
				correct: false,
				why: 'It declares `k` a second time in the scope that already holds the parameter `k`.'
			},
			{
				text: '`int k = 1` is a legal declaration in Java.',
				correct: false,
				why: 'In Java, inner scopes cannot define variables defined in outer scopes, and `k` is defined in the enclosing scope of `f`.'
			},
			{
				text: '`int k = 1` is a legal declaration in C++.',
				correct: true,
				why: 'It is the first `k` in the scope of the while body; with the most closely nested rule, a nested scope may declare the name again.'
			},
			{
				text: '`int k = 2` is a legal declaration in Java.',
				correct: false,
				why: 'As in C++, it is a second declaration of `k` in one scope.'
			},
			{
				text: 'The parameter `k` and the `k` declared in the while body have the same nesting level.',
				correct: false,
				why: 'The parameter is at level 1; the `k` of the while body is at level 2.'
			},
			{
				text: 'In C++, the `k` in the condition `k != 0` matches the declaration `int k = 1`.',
				correct: false,
				why: 'A use matches a declaration that precedes it in an enclosing scope; `int k = 1` comes after the condition, inside the loop body.'
			}
		],
		cite: { deck: '17', slide: [12, 14] },
		tool: 'symbol-table',
		explanation:
			'With one scope for the parameters and the body, `int k = 2` is a second declaration of `k` in that scope (level 1) and is illegal in both languages. `int k = 1` is in the nested scope of the while body (level 2): C++, with its most closely nested rule, allows it; Java does not, because inner scopes cannot define variables defined in outer scopes.'
	},
	{
		id: 'semantic-nest-levels-program',
		kind: 'fill',
		topic: 'semantic',
		group: 'semantic-function-name-table',
		prompt:
			'The slides’ semantic analyzer processes the program below under the scope rules assumed for C-: a function’s parameters and the local variables at the beginning of its body share one scope, and the body of a while loop is a scope of its own. Nesting levels are numbered as in the slides’ symbol-table examples, with the outermost scope at level 0. Give the nesting level (a number) stored in the symbol-table entry of each of these declarations.',
		code: `int limit;
void scan (int n) {
  int i;
  while (...) {
    double n;
    while (...) { int j; ... }
  }
  while (...) { int k; ... }
}
void report () { int n; ... }`,
		blanks: [
			{ label: 'The function name report', answer: '0', match: 'number' },
			{ label: 'The variable j', answer: '3', match: 'number' },
			{ label: 'The variable k', answer: '2', match: 'number' },
			{ label: 'The n declared double', answer: '2', match: 'number' },
			{ label: 'The n declared in report', answer: '1', match: 'number' }
		],
		cite: { deck: '17', slide: [26, 29] },
		tool: 'symbol-table',
		explanation:
			'A function’s name is in the outermost scope, level 0, like `f: (int, int) → void, 0` on the slides. The parameters and the locals at the beginning of a body are at level 1 (the `n` of `report`), the body of a loop directly in a function is level 2 (`n: double, 2`, and `k: int, 2` after the level number went back to 1 on exit from the first loop), and the body of the loop nested in a loop is level 3 (`j: int, 3`).'
	},
	{
		id: 'semantic-static-dynamic-statements',
		kind: 'select',
		topic: 'semantic',
		prompt: 'Select every statement about scoping that is true by the slides.',
		options: [
			{
				text: 'With static scoping, the mapping from uses to declarations is made at compile time.',
				correct: true,
				why: 'The slides say so of C++ and Java, which use static scoping.'
			},
			{
				text: 'With dynamic scoping, when a function declares `x` and is called by a function that declares `x` too, a use of `x` in the called function corresponds to the declaration in the caller.',
				correct: false,
				why: 'The rule of the most-recently-called still active function is for a use that has no corresponding declaration in the same function; this use has one, in its own function.'
			},
			{
				text: 'bash uses dynamic scoping; C++ and Java use static scoping.',
				correct: true,
				why: 'The slides list Lisp (historical), APL, SNOBOL and bash for dynamic scoping, and C++ and Java for static scoping.'
			},
			{
				text: 'With dynamic scoping, a use that has no declaration in its own function corresponds to the declaration in the function called most recently, whether or not that function is still active.',
				correct: false,
				why: 'The function must be still active: a function that has returned no longer supplies the declaration.'
			},
			{
				text: 'With dynamic scoping, a single use of a variable can correspond to many different declarations, with different types.',
				correct: true,
				why: 'This is the reason the slides give for calling dynamic scoping generally a bad idea.'
			},
			{
				text: 'With the most closely nested rule of C++, a use of `x` matches the declaration in the most closely enclosing scope, whether that declaration precedes or follows the use.',
				correct: false,
				why: 'The rule is: the most closely enclosing scope such that the declaration precedes the use.'
			},
			{
				text: 'In Java, a method or field name can be used before its definition appears, and so can a variable.',
				correct: false,
				why: 'A method or field name can be used before its definition appears; that is not true for a variable.'
			},
			{
				text: 'With static scoping, the declaration to which a use corresponds can change with the function that called the function containing the use.',
				correct: false,
				why: 'That describes dynamic scoping; with static scoping the mapping is fixed at compile time.'
			}
		],
		cite: { deck: '17', slide: [12, 18] },
		explanation:
			'Static scoping (C++, Java, and C- as assumed) maps uses to declarations at compile time; in C++ a use matches the declaration in the most closely enclosing scope such that the declaration precedes the use. With dynamic scoping (Lisp historically, APL, SNOBOL, bash) a use with no corresponding declaration in the same function corresponds to the declaration in the most-recently-called still active function, so one use can correspond to many declarations with different types.'
	},
	{
		id: 'semantic-dynamic-slide-output',
		kind: 'choice',
		topic: 'semantic',
		group: 'semantic-dynamic-output',
		prompt:
			'The slides’ program below is run from `main` under **dynamic** scoping. What does it print?',
		code: `void main() { f1(); f2(); }

void f1() { int x = 10; g(); }

void f2() { String x = "hello"; f3(); g(); }

void f3() { double x = 30.5; }

void g() { print(x); }`,
		options: [
			{
				text: '`10`, then `hello`',
				correct: true,
				why: 'When `f1` calls `g`, the most-recently-called still active function that declares `x` is `f1`; when `f2` calls `g`, it is `f2`, because `f3` has returned.'
			},
			{
				text: '`10`, then `30.5`',
				correct: false,
				why: '`f3` was called more recently than `f2`, but it has returned and is no longer active when `g` runs.'
			},
			{
				text: '`10`, then `10`',
				correct: false,
				why: '`f1` has returned by the time `f2` calls `g`, so its `x` is no longer active.'
			},
			{
				text: 'Nothing: the use of `x` in `g` has no declaration, so the program is rejected before it runs.',
				correct: false,
				why: 'That is the result of static scoping, where no scope enclosing `g` declares `x`; dynamic scoping finds a declaration in an active caller at run time.'
			}
		],
		cite: { deck: '17', slide: [15, 16] },
		tool: 'symbol-table',
		explanation:
			'With dynamic scoping, a use that has no corresponding declaration in the same function corresponds to the declaration in the most-recently-called still active function. `g` is called from `f1`, whose `x` is 10, and then from `f2`, whose `x` is "hello"; `f3` has returned before that call, so its `x` is not active.'
	},
	{
		id: 'semantic-dynamic-fresh-output',
		kind: 'fill',
		topic: 'semantic',
		group: 'semantic-dynamic-output',
		prompt:
			'The program below is run from `main`, and `print` writes the value of its argument. For each scoping rule of the slides, give the values printed, in order and separated by commas.\n\nWith static scoping (the most closely nested rule): [[1]]\n\nWith dynamic scoping: [[2]]',
		code: `int x = 1;
void show () { print (x); }
void a () { int x = 2; show (); }
void c () { int x = 4; }
void b () { int x = 3; a (); c (); show (); }
void main () { int x = 5; b (); show (); }`,
		blanks: [
			{ label: 'Output with static scoping', answer: '1, 1, 1', match: 'sequence' },
			{ label: 'Output with dynamic scoping', answer: '2, 3, 5', match: 'sequence' }
		],
		cite: { deck: '17', slide: [12, 15] },
		tool: 'symbol-table',
		explanation:
			'Static: the `x` in `show` matches the declaration in the most closely enclosing scope that precedes it, the global `int x = 1`, at every call: 1, 1, 1. Dynamic: `show` declares no `x`, so each use corresponds to the declaration in the most-recently-called still active function: `a` (2) when `a` calls `show`; `b` (3) when `b` calls `show`, since `a` and `c` have returned; `main` (5) at the last call.'
	},
	{
		id: 'semantic-two-lookups',
		kind: 'open',
		topic: 'semantic',
		prompt:
			'The symbol table of the slides offers two lookups: of a name in the current scope **only**, and of a name in the current and enclosing scopes. Which lookup is used to process a declaration and which to process a use, and what would go wrong in C- if each were used for the other task?',
		answer:
			'A declaration uses the lookup in the current scope only: the question is whether the same name is already declared in the current scope, which is the one case of a multiple declaration. A use needs the lookup in the current and enclosing scopes: it corresponds to the declaration in the most closely enclosing scope, which can be any scope around the use. If a declaration were checked against the enclosing scopes as well, a legal declaration in a nested scope, such as an `int x` in a loop body of a function that declares a `double x`, would be reported as multiply declared. If a use were looked up in the current scope only, a use of a parameter, a global variable or a function from inside a nested scope would be reported as undeclared.',
		rubric: [
			'A declaration is processed with the lookup in the current scope only: a name is multiply declared only if the current scope already declares it.',
			'A use is processed with the lookup in the current and enclosing scopes, and corresponds to the declaration in the most closely enclosing scope.',
			'With the wider lookup for a declaration, a legal declaration of a name that an enclosing scope also declares would be reported as multiply declared.',
			'With the narrower lookup for a use, a use of a name declared in an enclosing scope would be reported as undeclared.'
		],
		cite: { deck: '17', slide: [21, 23] },
		explanation:
			'The two lookups answer the two questions of the symbol table: for a declaration, whether the name is already declared in the current scope; for a use, to which declaration it corresponds. C- allows the same name in nested scopes, so only the current scope counts for a declaration, while a use may be bound to a declaration in any enclosing scope.'
	},
	{
		id: 'semantic-method1-operations',
		kind: 'select',
		topic: 'semantic',
		group: 'semantic-method1-lookup',
		prompt:
			'Select every statement that is true of **Method 1**, the list of hash tables, as the slides describe it.',
		options: [
			{
				text: 'There is one hash table for each currently visible scope.',
				correct: true,
				why: 'The symbol table is a std::vector (or std::list) of hash tables, one for each currently visible scope.'
			},
			{
				text: 'To process a declaration of `x`, `x` is looked up in every table of the list, and finding it in any of them is a "multiply declared variable" error.',
				correct: false,
				why: 'Only the last table is looked in: a declaration of the same name in an enclosing scope is legal.'
			},
			{
				text: 'On scope entry, the current level number is incremented and a new empty hash table is added to the back of the list.',
				correct: true,
				why: 'These are the two steps the slides give for scope entry.'
			},
			{
				text: 'To process a declaration of `x`, `x` is looked up in the last table only; if it is there, a "multiply declared variable" error is issued, otherwise `x` is added to the last table.',
				correct: true,
				why: 'The last table holds the declarations made in the current scope, the only ones a new declaration can clash with.'
			},
			{
				text: 'While the body of a function is being processed, the table at the front of the list holds the declarations made in that body.',
				correct: false,
				why: 'The table at the back holds them; the tables toward the front hold the declarations made in the enclosing scopes.'
			},
			{
				text: 'To process a use of `x`, the lookup starts in the last table and goes on to the prior tables if `x` is not there; if no table has it, an "undeclared variable" error is issued.',
				correct: true,
				why: 'This order finds the declaration in the most closely enclosing scope first.'
			},
			{
				text: 'On scope exit, every table is scanned for entries whose level number equals the current level number, and those entries are removed.',
				correct: false,
				why: 'A scan by level number is what Method 2 does; Method 1 removes the whole last table.'
			},
			{
				text: 'On scope exit, the last table is removed from the list and the current level number is decremented.',
				correct: true,
				why: 'These are the two steps the slides give for scope exit.'
			}
		],
		cite: { deck: '17', slide: [25, 28] },
		tool: 'symbol-table',
		explanation:
			'Method 1 keeps one hash table per currently visible scope, the current scope at the back. Scope entry increments the level number and adds an empty table at the back; a declaration is looked up in the last table only; a use is looked up from the last table through the prior tables; scope exit removes the last table and decrements the level number.'
	},
	{
		id: 'semantic-method1-snapshot',
		kind: 'fill',
		topic: 'semantic',
		group: 'semantic-function-name-table',
		prompt:
			'The slides’ semantic analyzer processes the program below with Method 1, the list of hash tables, under the scope rules assumed for C-. Describe the symbol table at the moment just after the declarations inside the while loop have been processed.',
		code: `int g;
void p (int a) {
  double g;
  while (...) { int a, b; ... }
}
void q () { p (g); }`,
		blanks: [
			{ label: 'Number of hash tables in the list', answer: '3', match: 'number' },
			{
				label: 'Names in the table at the back of the list (in any order)',
				answer: 'a, b',
				match: 'set'
			},
			{
				label: 'Names in the table at the front of the list (in any order)',
				answer: 'g, p',
				match: 'set'
			},
			{ label: 'Current level number', answer: '2', match: 'number' }
		],
		cite: { deck: '17', slide: [25, 27] },
		tool: 'symbol-table',
		explanation:
			'There is one table per currently visible scope: [a: int, 2; b: int, 2] at the back, then [a: int, 1; g: double, 1], then [g: int, 0; p: int → void, 0] at the front, and the current level number is 2. `q` is not in the front table yet: its declaration is processed only after the scopes of the loop and of `p` have been exited.'
	},
	{
		id: 'semantic-method1-probes',
		kind: 'fill',
		topic: 'semantic',
		group: 'semantic-method1-lookup',
		prompt:
			'The slides’ semantic analyzer processes the program below with Method 1, the list of hash tables, under the scope rules assumed for C-. To process a use, the name is looked up starting in the last table and then in each prior table, until a table has it. For the uses in the statement `w = x + y + z;`, give the number of tables looked in (count the table in which the name is found), and the nesting level of the declaration to which the use of `y` is linked.',
		code: `int x;
int y;
void f (int y) {
  int z;
  while (...) {
    int w;
    w = x + y + z;
  }
}`,
		blanks: [
			{ label: 'Tables looked in for the use of w', answer: '1', match: 'number' },
			{ label: 'Tables looked in for the use of x', answer: '3', match: 'number' },
			{ label: 'Tables looked in for the use of y', answer: '2', match: 'number' },
			{
				label: 'Nesting level of the declaration linked to the use of y',
				answer: '1',
				match: 'number'
			}
		],
		cite: { deck: '17', slide: 28 },
		tool: 'symbol-table',
		explanation:
			'When the statement is processed the list is [w: int, 2] at the back, then [y: int, 1; z: int, 1], then [x: int, 0; y: int, 0; f: int → void, 0]. `w` is in the last table (1 table). `y` is not in the last table and is found in the next one (2 tables), so the use is linked to the parameter at level 1, not to the global `y`. `x` is found only in the table at the front (3 tables), the worst case of O(depth of nesting).'
	},
	{
		id: 'semantic-function-name-outermost',
		kind: 'open',
		topic: 'semantic',
		group: 'semantic-function-name-table',
		prompt:
			'In the slides’ example for Method 1, the list of hash tables, the name `f` is entered in the hash table of the outermost scope and not in the table that holds its parameters `a` and `b` and its variable `x`. Explain why, using what happens when the call `f ()` in `g` is processed.',
		code: `void f (int a, int b) {
  double x;
  while (...) { int x, y; ... }
}
void g () { f (); }`,
		answer:
			'The table that holds `a`, `b` and `x` belongs to the scope of the parameters and body of `f`; it is removed from the list when that scope is exited, before `g` is processed. The use of `f` in `g` is looked up in the last table, which is the table of the scope of `g`, and then in each prior table, that is, in the tables of the scopes that enclose `g`. The outermost scope is the only scope that encloses `g`, so `f` has to be in its table to be found. Had `f` been entered with `a`, `b` and `x`, the lookup of `f` in `g` would find no declaration, and the use of `f` would be reported as a use of an undeclared name.',
		rubric: [
			'The table with the parameters and local variables of `f` is removed from the list on exit from the scope of `f`, before `g` is processed.',
			'A use is looked up in the table of the current scope and then in the tables of the enclosing scopes only.',
			'The outermost scope encloses `g`, so `f` is found in its table when the call in `g` is processed.',
			'If `f` were in the table of its own parameters, the use of `f` in `g` would get an "undeclared" error.'
		],
		cite: { deck: '17', slide: [25, 29] },
		tool: 'symbol-table',
		explanation:
			'The list holds one hash table for each currently visible scope: on scope exit the last table is removed, and a use is looked up in the last table and then in each prior table, with an "undeclared variable" error if no table has it. Function names therefore belong in the hash table for the outermost scope, not in the same table as the function’s variables: `f` is not in the same scope as `a`, `b` and `x`, so that when the use of `f` in `g` is processed, `f` is found in an enclosing scope’s table.'
	},
	{
		id: 'semantic-method2-operations',
		kind: 'select',
		topic: 'semantic',
		group: 'semantic-method2-levels',
		prompt:
			'Select every statement that is true of **Method 2**, the hash table of lists, as the slides describe it while a scope S is being processed.',
		options: [
			{
				text: 'There is one hash table; it has an entry for each name that has some declaration in S or in a scope that encloses S.',
				correct: true,
				why: 'This is the slides’ definition of the one big hash table.'
			},
			{
				text: 'On scope entry, a new empty hash table is added for the scope.',
				correct: false,
				why: 'That is Method 1. In Method 2, scope entry only increments the current level number.'
			},
			{
				text: 'The first item on a name’s list corresponds to the most closely enclosing declaration.',
				correct: true,
				why: 'The other list items correspond to declarations in enclosing scopes.'
			},
			{
				text: 'When a declaration of `x` is legal and `x` already has a list, the new item is added to the end of that list.',
				correct: false,
				why: 'The new item is added to the front of the list, where the most closely enclosing declaration belongs.'
			},
			{
				text: 'To process a declaration of `x` that is found in the table, the level number of the first item on its list is compared with the current level; if they are equal, a "multiply declared variable" error is issued.',
				correct: true,
				why: 'A first item at the current level means that the current scope already declares `x`.'
			},
			{
				text: 'On scope exit, only the lists of the names declared in the exited scope are visited.',
				correct: false,
				why: 'All lists in the table are scanned, looking at the first item on each list.'
			},
			{
				text: 'On scope exit, the first item of a list is removed if its level number equals the current level number, and then the current level number is decremented.',
				correct: true,
				why: 'An item at the current level is a declaration of the scope that is being exited.'
			}
		],
		cite: { deck: '17', slide: [32, 36] },
		tool: 'symbol-table',
		explanation:
			'Method 2 is one hash table in which each name maps to a list of entries, the most closely enclosing declaration first. Scope entry only increments the level number; a declaration compares the level number of the first list item with the current level and otherwise adds an item at the front; scope exit scans all lists, removes each first item whose level number is the current one, and decrements the level number.'
	},
	{
		id: 'semantic-method2-lists',
		kind: 'fill',
		topic: 'semantic',
		prompt:
			'The slides’ semantic analyzer processes the program below with Method 2, the hash table of lists, under the scope rules assumed for C-. The first three blanks describe the table at the moment just after the declarations inside the inner while loop have been processed; the last blank is about the exit from the scope of that inner loop. In the first two blanks, write the level numbers with commas between them.',
		code: `int v;
void f (int a) {
  double v;
  while (...) {
    int a;
    while (...) { int v, t; ... }
  }
}`,
		blanks: [
			{
				label: 'Level numbers of the items on the list of v, first item first',
				answer: '3, 1, 0',
				match: 'sequence'
			},
			{
				label: 'Level numbers of the items on the list of a, first item first',
				answer: '2, 1',
				match: 'sequence'
			},
			{
				label: 'Number of names that have an entry in the hash table',
				answer: '4',
				match: 'number'
			},
			{
				label: 'Number of list items removed on exit from the scope of the inner loop',
				answer: '2',
				match: 'number'
			}
		],
		cite: { deck: '17', slide: [33, 36] },
		tool: 'symbol-table',
		explanation:
			'The table holds v: int, 3 → double, 1 → int, 0; f: int → void, 0; a: int, 2 → int, 1; t: int, 3. That is four names, and each new item was added at the front of its list. On exit from the inner loop (current level 3) all lists are scanned and the first items at level 3 are removed: the `int, 3` of `v` and the `int, 3` of `t`.'
	},
	{
		id: 'semantic-level-number-uses',
		kind: 'select',
		topic: 'semantic',
		group: 'semantic-method2-levels',
		prompt:
			'Each symbol-table entry of the slides holds the nesting level of its declaration. Select every statement about level numbers that is true by the slides.',
		options: [
			{
				text: 'In Method 2, the hash table of lists, the level number is used for detecting multiple declarations.',
				correct: true,
				why: 'A declaration of `x` is multiply declared when the level number of the first item on the list of `x` is the current level.'
			},
			{
				text: 'In Method 1, the list of hash tables, no current level number is kept: only Method 2 increments and decrements one.',
				correct: false,
				why: 'Method 1 increments the current level number on scope entry and decrements it on scope exit, as Method 2 does.'
			},
			{
				text: 'In Method 2, the level number is used for removing declarations when a scope is exited.',
				correct: true,
				why: 'On scope exit, the first item of a list is removed if its level number is the current level number.'
			},
			{
				text: 'In Method 2, a use of `x` is linked to the item on the list of `x` whose level number equals the current level number.',
				correct: false,
				why: 'A use takes what the lookup of `x` finds, the first list item: the most closely enclosing declaration, which can have a smaller level number than the current one.'
			},
			{
				text: 'The level number is used for code generation.',
				correct: true,
				why: 'The slides list code generation as the third use of the level-number attribute.'
			},
			{
				text: 'In Method 1, the entries to remove on scope exit are picked by their level number.',
				correct: false,
				why: 'Method 1 removes the last table from the list, whole; no level number is compared.'
			}
		],
		cite: { deck: '17', slide: [27, 36] },
		tool: 'symbol-table',
		explanation:
			'The level-number attribute is used for detecting multiple declarations, for removing declarations when a scope is exited, and for code generation. Method 2 compares the level number of the first list item with the current level for a declaration and on scope exit; a use only looks the name up. Method 1 keeps the current level number too, but finds a multiple declaration in the last table and removes that table on scope exit.'
	},
	{
		id: 'semantic-method2-exit-first-item',
		kind: 'open',
		topic: 'semantic',
		group: 'semantic-method2-levels',
		prompt:
			'On scope exit, Method 2 of the slides (the hash table of lists) removes an item from a list only if it is the first item on the list and its level number is the current level number; it never looks further down a list. Explain why, in C- as the slides assume it, no item further down a list can be a declaration of the scope that is exited.',
		answer:
			'When a declaration is processed, its item is added to the front of the list of its name, so the first item of a list corresponds to the most closely enclosing declaration and the other items correspond to declarations in enclosing scopes, whose level numbers are smaller than the current one. C- allows a name to be declared only once per scope: a second declaration in the current scope finds a first item with the current level number, is reported as multiply declared, and adds no item. So a list has at most one item with the current level number, and that item is the first one; removing it removes everything the exited scope added to the list.',
		rubric: [
			'A new item is added to the front of the list of its name, so the first item is the declaration in the most closely enclosing scope.',
			'The other items of a list are declarations in enclosing scopes, with level numbers smaller than the current one.',
			'A name can be declared only once per scope (a second declaration at the current level is an error and adds no item), so a list has at most one item with the current level number.',
			'So a declaration of the exited scope, if the list has one, is the first item, and removing that one item is enough.'
		],
		cite: { deck: '17', slide: [20, 36] },
		tool: 'symbol-table',
		explanation:
			'The first list item corresponds to the most closely enclosing declaration and the other items to declarations in enclosing scopes, because a legal declaration adds its item to the front of the list. C- does not allow multiple declarations of a name in the same scope, and a second declaration whose first list item has the current level number is reported as multiply declared and adds no item; so only the first item can have the current level number.'
	},
	{
		id: 'semantic-constant-time-operations',
		kind: 'select',
		topic: 'semantic',
		group: 'semantic-method1-lookup',
		prompt:
			'For each of the two symbol-table implementations (Method 1: the list of hash tables; Method 2: the hash table of lists) the slides give the running time of four operations. Select every operation whose time the slides give as O(1): as O(1), as expected O(1), or as O(1) if memory deallocation is ignored.',
		options: [
			{
				text: 'Method 1: scope entry',
				correct: false,
				why: 'It takes the time to initialize a new, empty hash table, probably proportional to the capacity of the hash table.'
			},
			{
				text: 'Method 1: processing a declaration',
				correct: true,
				why: 'Expected O(1) time: the name is looked up in the last table only.'
			},
			{
				text: 'Method 1: processing a use',
				correct: false,
				why: 'Worst-case time is O(depth of nesting): the name may be found only after every prior table has been looked in.'
			},
			{
				text: 'Method 1: scope exit',
				correct: true,
				why: 'The time to remove a table from the list, which is O(1) if memory deallocation is ignored.'
			},
			{
				text: 'Method 2: scope entry',
				correct: true,
				why: 'Only the level number is incremented: O(1).'
			},
			{
				text: 'Method 2: processing a declaration',
				correct: true,
				why: 'Expected O(1) time: one lookup, and a new item at the front of the list.'
			},
			{
				text: 'Method 2: processing a use',
				correct: true,
				why: 'Expected O(1) time: one lookup in the one hash table.'
			},
			{
				text: 'Method 2: scope exit',
				correct: false,
				why: 'Time proportional to the number of names in the symbol table, because all lists are scanned.'
			}
		],
		cite: { deck: '17', slide: [30, 37] },
		explanation:
			'Method 1: scope entry takes the time to initialize a new, empty hash table; a declaration is expected O(1); a use is worst-case O(depth of nesting); scope exit is O(1) if memory deallocation is ignored. Method 2: scope entry is O(1); a declaration and a use are expected O(1); scope exit takes time proportional to the number of names in the symbol table.'
	},
	{
		id: 'semantic-call-agreement',
		kind: 'select',
		topic: 'semantic',
		prompt:
			'For a call, the type checker compares the actual arguments with the formal parameters: the number of arguments must be the number of formals, and each actual must convert to the formal in the same position. Assume that, among `int`, `double` and `bool`, the only conversion is from `int` to `double`, that an integer literal has type `int`, and that `i > 0` has type `bool`. With the declarations below, select every call that is reported as an **error**.',
		code: `int mix (int n, double d, bool b) { ... }

int i;
double x;
bool t;`,
		options: [
			{
				text: '`mix (i, x, t)`',
				correct: false,
				why: 'Three arguments of the types of the three formals, in their order.'
			},
			{
				text: '`mix (i, i, t)`',
				correct: false,
				why: 'The second actual is an `int`, which converts to the formal `double d`.'
			},
			{
				text: '`mix (x, i, t)`',
				correct: true,
				why: 'The types are right but in the wrong order: the `double` actual `x` cannot convert to the formal `int n`.'
			},
			{
				text: '`mix (i, x)`',
				correct: true,
				why: 'An arity mismatch: two arguments for three formal parameters.'
			},
			{
				text: '`mix (2, 3, t)`',
				correct: false,
				why: 'Both literals are `int`: the first matches `int n`, the second converts to `double d`.'
			},
			{
				text: '`mix (t, x, i)`',
				correct: true,
				why: 'A `bool` cannot convert to the formal `int n`, nor an `int` to the formal `bool b`.'
			},
			{
				text: '`mix (i, x, i > 0)`',
				correct: false,
				why: 'The third actual has type `bool`, the type of the formal `b`.'
			},
			{
				text: '`mix (i, x, t, i)`',
				correct: true,
				why: 'An arity mismatch: four arguments for three formal parameters.'
			}
		],
		cite: { deck: '17', slide: 40 },
		tool: 'symbol-table',
		explanation:
			'The slides list two errors of a call to a function: an arity mismatch (incorrect argument count against the formal parameters) and an argument type mismatch (an actual argument cannot convert to its formal parameter). Actuals and formals are compared position by position, so the right types in the wrong order are an error as well.'
	},
	{
		id: 'semantic-type-propagation',
		kind: 'fill',
		topic: 'semantic',
		prompt:
			'The type checker determines the type of each expression from the types of its operands and annotates the AST with it. Assume these type rules: an arithmetic operator (`+`, `/`) applied to two `int` operands gives an `int`; applied to an `int` and a `double` it gives a `double`; `<` applied to two numbers gives a `bool`; a call has the return type of the called function. With the declarations `int sq (int n)`, `int i` and `double d`, give the type (`int`, `double` or `bool`) of each of these nodes of the expression `i / 2 + d < sq (i)`.',
		blanks: [
			{ label: 'Type of i / 2', answer: 'int', accept: ['integer'] },
			{ label: 'Type of i / 2 + d', answer: 'double' },
			{ label: 'Type of sq (i)', answer: 'int', accept: ['integer'] },
			{ label: 'Type of i / 2 + d < sq (i)', answer: 'bool', accept: ['boolean'] }
		],
		cite: { deck: '17', slide: [38, 39] },
		tool: 'symbol-table',
		explanation:
			'Types go up the tree from the operands: `i / 2` divides two `int` operands and is an `int`; adding the `double` `d` to it gives a `double`, as for the addition of an int and a double on the slides; `sq (i)` has the return type `int`; the comparison of the two numbers is a `bool`.'
	},
	{
		id: 'semantic-context-checks',
		kind: 'select',
		topic: 'semantic',
		prompt:
			'The slides list what the type checker reports: violated contextual constraints, function and invocation errors, and expression and operator errors. In the program below, every use of a name has been linked to its declaration without an error. Select every statement in the body of `run` for which the type checker reports one of those errors.',
		code: `int f (int a) { ... }

void run () {
  int n;
  bool ok;
  n ();
  3 = n;
  n.size = 1;
  n = f (n);
  n = "two" * n;
  if (ok) { n = n + 1; }
  while (ok) { break; }
  continue;
  return n;
}`,
		options: [
			{
				text: '`n ();`',
				correct: true,
				why: 'Invoking a non-callable entity: the type of `n` is `int`, not a function.'
			},
			{
				text: '`3 = n;`',
				correct: true,
				why: 'An invalid l-value: the assignment target `3` is not a variable.'
			},
			{
				text: '`n.size = 1;`',
				correct: true,
				why: 'Member access on a non-record: `n` is an `int`.'
			},
			{
				text: '`n = f (n);`',
				correct: false,
				why: 'One `int` argument for the one `int` formal, and the `int` result is assigned to an `int`.'
			},
			{
				text: '`n = "two" * n;`',
				correct: true,
				why: 'An operand type mismatch for the binary operator `*`: a string is not a number.'
			},
			{
				text: '`if (ok) { n = n + 1; }`',
				correct: false,
				why: 'The condition is a `bool`, and `n + 1` adds two `int` operands.'
			},
			{
				text: '`while (ok) { break; }`',
				correct: false,
				why: 'The condition is a `bool`, and the `break` is within the body of a loop.'
			},
			{
				text: '`continue;`',
				correct: true,
				why: 'It stands after the loop, directly in the function body; a control transfer statement is valid only within a loop or switch body.'
			},
			{
				text: '`return n;`',
				correct: true,
				why: '`run` is declared `void`: a return statement must match the declared return type of the enclosing function.'
			}
		],
		cite: { deck: '17', slide: [40, 41] },
		tool: 'symbol-table',
		explanation:
			'Contextual constraints: a condition must evaluate to bool, `break` and `continue` are valid only within loop or switch bodies, and a return statement must match the enclosing function’s declared return type. Invocation errors: invoking a non-callable entity, arity and argument type mismatches. Expression and operator errors: operand type mismatch, an invalid l-value as assignment target, member access on a non-record.'
	}
];
