import type { Question } from '$lib/components/exam/types';

/** The register interference graph of the slides' example (slide 15), one edge per pair. */
const EXAMPLE_EDGES = 'a-c  a-f  b-c  b-e  b-f  c-d  c-e  c-f  d-e  d-f  e-f';

/** The slides' example program (slides 13 and 20) as code; L4 is the exit. */
const EXAMPLE_PROGRAM = `L1:
  a := b + c
  d := -a
  e := d + f
  if … goto L2
  f := 2 * e
  goto L3
L2:
  b := d + e
  e := e - 1
  if … goto L4
L3:
  b := f + c
  if … goto L1
L4:`;

/** The loop of slide 51. */
const LOOP_J_OUTER = `for (j = 1; j < 10; j++)
   for (i = 1; i < 1000; i++)
      a[i] *= b[i]`;

export const questions: Question[] = [
	{
		id: 'regalloc-hierarchy-table',
		kind: 'select',
		topic: 'regalloc',
		prompt:
			'The slides give the memory hierarchy as a table of four levels (registers, cache L1 / L2 / L3, main memory, NVMe SSD storage), each with its latency on a 5 GHz CPU and its typical capacity. Select every statement that agrees with that table.',
		options: [
			{
				text: 'Registers have the lowest latency, about 1 cycle, and the smallest typical capacity, 1 KB – 4 KB.',
				correct: true,
				why: 'The first row of the table: ~1 cycle and 1 KB – 4 KB.'
			},
			{
				text: 'The caches are multi-level on-die SRAM with latencies of 4 – 50 cycles.',
				correct: true,
				why: 'The second row: Cache (L1 / L2 / L3), multi-level on-die SRAM, 4 – 50 cycles.'
			},
			{
				text: 'Main memory has a lower latency than the slowest cache level.',
				correct: false,
				why: 'Main memory takes 150 – 300 cycles; the caches take at most 50.'
			},
			{
				text: 'Reading down the table, the latency ranges do not overlap: each level below the registers is slower than the level listed directly above it.',
				correct: true,
				why: 'The ranges are ~1 cycle, 4 – 50, 150 – 300 and 50k – 200k cycles: each starts above the end of the one before.'
			},
			{
				text: 'NVMe SSD storage is the only level that the table describes as non-volatile.',
				correct: true,
				why: 'The table calls it non-volatile PCIe flash; the other three levels are SRAM or DRAM.'
			},
			{
				text: 'An access to SSD storage costs about ten times as many cycles as an access to main memory.',
				correct: false,
				why: '50k – 200k cycles against 150 – 300 cycles is a factor in the hundreds, not ten.'
			},
			{
				text: 'The typical capacity of the caches exceeds that of main memory.',
				correct: false,
				why: 'The caches hold 32 KB – 256 MB, main memory 16 GB – 128+ GB.'
			}
		],
		cite: { deck: '22', slide: 3 },
		explanation:
			'The table lists Registers (~1 cycle, 1 KB – 4 KB), Cache L1 / L2 / L3 (4 – 50 cycles, 32 KB – 256 MB), Main Memory (150 – 300 cycles, 16 GB – 128+ GB) and NVMe SSD Storage (50k – 200k cycles, 512 GB – 8+ TB): every step down the table is slower, and the capacities go from kilobytes to terabytes.'
	},
	{
		id: 'regalloc-who-moves-data',
		kind: 'fill',
		topic: 'regalloc',
		prompt:
			'The slides say that most programs are written as if there were only two kinds of memory, main memory and disk. Complete who is responsible for each movement of data (one word each).\n\nThe [[1]] moves data from disk to memory (e.g., file I/O). The [[2]] moves data between memory and caches. The [[3]] moves data between memory and registers.',
		blanks: [
			{ label: 'Disk to memory', answer: 'programmer', accept: ['programmers'] },
			{ label: 'Memory and caches', answer: 'hardware', accept: ['processor', 'CPU'] },
			{ label: 'Memory and registers', answer: 'compiler', accept: ['compilers'] }
		],
		cite: { deck: '22', slide: 5 },
		explanation:
			'The programmer is responsible for moving data from disk to memory (e.g., file I/O), the hardware for moving data between memory and caches, and the compiler for moving data between memory and registers, which is the task of register allocation.'
	},
	{
		id: 'regalloc-problem-statement',
		kind: 'select',
		topic: 'regalloc',
		prompt:
			'Select every statement that agrees with what the slides say about the register allocation problem and the method that solves it.',
		options: [
			{
				text: 'Intermediate code uses unlimited temporaries, which simplifies code generation and optimization.',
				correct: true,
				why: 'This is how the slides introduce the problem.'
			},
			{
				text: 'Unlimited temporaries complicate the final translation to assembly.',
				correct: true,
				why: 'The slides list this right after the simplification of code generation and optimization.'
			},
			{
				text: 'Typical intermediate code uses too many temporaries.',
				correct: true,
				why: 'The slides say so, and repeat it as the first reason why register allocation is a "must have".'
			},
			{
				text: 'The problem is to rewrite the intermediate code to use no more temporaries than there are machine registers.',
				correct: true,
				why: 'This is the statement of the problem on the slides, word for word.'
			},
			{
				text: 'The problem is to rewrite the intermediate code to use no more machine registers than there are temporaries.',
				correct: false,
				why: 'The bound is the other way round: the number of machine registers limits the number of temporaries.'
			},
			{
				text: 'The method assigns multiple registers to each temporary.',
				correct: false,
				why: 'It is the other way round: multiple temporaries are assigned to each register.'
			},
			{
				text: 'The method must not change program behavior.',
				correct: true,
				why: 'The slides: assign multiple temporaries to each register, but without changing program behavior.'
			}
		],
		cite: { deck: '22', slide: [8, 9] },
		explanation:
			'Intermediate code uses unlimited temporaries, which simplifies code generation and optimization but complicates the final translation to assembly, and typically there are too many of them. The problem is to rewrite the code to use no more temporaries than there are machine registers; the method assigns multiple temporaries to each register, without changing program behavior. The two false statements swap the roles of temporaries and registers.'
	},
	{
		id: 'regalloc-fewest-registers',
		kind: 'choice',
		topic: 'regalloc',
		group: 'regalloc-sharing',
		tool: 'register-allocation',
		prompt:
			"The code below is the whole program, and `f` is the only temporary live after its last instruction. By the slides' rule (two temporaries can share a register if at any point in the program at most one of them is live), what is the smallest number of registers that can hold the six temporaries `a` to `f` without spilling?",
		code: 'a := c + d\ne := a + b\nf := e - 1',
		options: [
			{
				text: '1',
				correct: false,
				why: '`b`, `c` and `d` are all live before the first instruction, so no two of them can share a register.'
			},
			{
				text: '2',
				correct: false,
				why: 'Three temporaries (`b`, `c`, `d`) are live at the same point, before `a := c + d`.'
			},
			{
				text: '3',
				correct: true,
				why: 'The live sets are {b,c,d}, {a,b}, {e} and {f}: `b`, `c`, `d` need three registers, and `a`, `e`, `f` can reuse the register of `c`.'
			},
			{
				text: '4',
				correct: false,
				why: 'The slides write this code with r1 to r4, but a fourth register is not needed: `c` is dead after the first instruction, so `a` can take its register.'
			},
			{
				text: '6',
				correct: false,
				why: 'Temporaries that are never live at the same point can share a register.'
			}
		],
		cite: { deck: '22', slide: [11, 12] },
		explanation:
			'Live before each instruction: {b,c,d}, {a,b}, {e}; after the last: {f}. `b`, `c` and `d` are live at the same time, so they need three registers. `a` is live only together with `b`, and `e` and `f` with nothing, so with `c`, `a`, `e`, `f` in r1, `d` in r2 and `b` in r3 the code becomes `r1 := r1 + r2`, `r1 := r1 + r3`, `r1 := r1 - 1`.'
	},
	{
		id: 'regalloc-share-with-q',
		kind: 'select',
		topic: 'regalloc',
		group: 'regalloc-sharing',
		tool: 'register-allocation',
		prompt:
			"In the code below, `u` is the only temporary live after the last instruction. By the slides' rule (two temporaries can share a register if at any point in the program at most one of them is live), select every temporary that can share a register with `q`.",
		code: 'p := q + r\ns := p * p\nu := s - q',
		options: [
			{
				text: '`p`',
				correct: false,
				why: '`p` and `q` are both live between the first and the second instruction: `p` is read by `s := p * p` and `q` by `u := s - q`.'
			},
			{
				text: '`r`',
				correct: false,
				why: '`q` and `r` are both live before the first instruction, which reads both.'
			},
			{
				text: '`s`',
				correct: false,
				why: '`q` and `s` are both live between the second and the third instruction, which reads both.'
			},
			{
				text: '`u`',
				correct: true,
				why: '`u := s - q` is the last instruction to read `q`, and `u` is live only after it, so at every point at most one of the two is live.'
			}
		],
		cite: { deck: '22', slide: [11, 12] },
		explanation:
			'Live sets from the end: {u} after the last instruction, {q,s} before it, {p,q} before `s := p * p`, {q,r} before `p := q + r`. `q` is live together with `r`, `p` and `s`, but never with `u`: the instruction that writes `u` is the last one that reads `q`, just as `f := e - 1` becomes `r1 := r1 - 1` on the slides.'
	},
	{
		id: 'regalloc-liveness-loop',
		kind: 'fill',
		topic: 'regalloc',
		tool: 'register-allocation',
		prompt:
			"In the code below, `if … goto L` is a branch whose condition is left out, as in the slides' flow graph: control goes to `L` or falls through. When the last branch falls through, the code ends, and only `c` is live there. Give the set of variables that are live at each of these points.\n\nImmediately before `a := b + c`: [[1]]\n\nBetween `d := a - e` and the branch that follows it: [[2]]\n\nImmediately before `e := d + 1`: [[3]]\n\nImmediately before `b := a * d`: [[4]]\n\nBetween `c := b + e` and the last branch: [[5]]",
		code: `L1:
  a := b + c
  d := a - e
  if … goto L2
  e := d + 1
  goto L3
L2:
  b := a * d
L3:
  c := b + e
  if … goto L1`,
		blanks: [
			{ label: 'Before a := b + c', answer: '{b,c,e}', match: 'set' },
			{ label: 'After d := a - e', answer: '{a,b,d,e}', match: 'set' },
			{ label: 'Before e := d + 1', answer: '{b,d}', match: 'set' },
			{ label: 'Before b := a * d', answer: '{a,d,e}', match: 'set' },
			{ label: 'After c := b + e', answer: '{b,c,e}', match: 'set' }
		],
		cite: { deck: '22', slide: 13 },
		explanation:
			'Work backwards and around the loop. Before `c := b + e` the set is {b,e}, so it is {b,d} before `e := d + 1` and {a,d,e} before `b := a * d`; the point in front of the branch takes the union of the two, {a,b,d,e}. That gives {a,b,e} before `d := a - e` and {b,c,e} before `a := b + c`. After `c := b + e` the set is {c} from the exit together with {b,c,e} from `L1`.'
	},
	{
		id: 'regalloc-four-live-at-once',
		kind: 'open',
		topic: 'regalloc',
		group: 'regalloc-slides-example',
		tool: 'register-allocation',
		prompt:
			"The slides' example program is written below as code (`if … goto L` is a branch whose condition is left out; `L4` is the end of the program, where only `b` is live). The slides state that its register interference graph has no coloring with less than 4 colors. Name a point of the program that forces this, and explain how that point rules out a coloring with 3 colors.",
		code: EXAMPLE_PROGRAM,
		answer:
			'Take the point between `e := d + f` and `b := d + e`: the live set there is {c,d,e,f}, because `d` and `e` are read by `b := d + e`, and `f` and `c` by `b := f + c`. (The point between `b := d + e` and `e := e - 1`, with {b,c,e,f}, serves as well.) Four temporaries are live simultaneously, so the graph has an edge between every two of them. A coloring gives nodes connected by an edge different colors, so these four nodes need four different colors, and 3 registers are not enough.',
		rubric: [
			'Names a point at which four temporaries are live: between `e := d + f` and `b := d + e`, where {c,d,e,f} is live, or between `b := d + e` and `e := e - 1`, where {b,c,e,f} is live.',
			'Says that temporaries live at the same point are joined by edges in the graph, that is, cannot share a register.',
			'Concludes that four nodes joined pairwise need four different colors, so no coloring with 3 colors exists.'
		],
		cite: { deck: '22', slide: [13, 19] },
		explanation:
			'The live sets {c,d,e,f} and {b,c,e,f} of the example each hold four temporaries. Temporaries live simultaneously at some point are joined by an edge, and a coloring gives joined nodes different colors, so four pairwise joined nodes need 4 colors.'
	},
	{
		id: 'regalloc-edge-meaning',
		kind: 'select',
		topic: 'regalloc',
		group: 'regalloc-rig-edge',
		prompt:
			'In a register interference graph built as the slides describe, there is an edge between the nodes `t1` and `t2`. Select every statement that **must** be true.',
		options: [
			{
				text: '`t1` and `t2` are live simultaneously at some point in the program.',
				correct: true,
				why: 'That is the condition under which the slides draw an edge.'
			},
			{
				text: '`t1` and `t2` are live simultaneously at every point in the program.',
				correct: false,
				why: 'One point at which both are live is enough for the edge.'
			},
			{
				text: '`t1` and `t2` cannot be assigned the same register.',
				correct: true,
				why: 'Two temporaries joined by an edge cannot share a register.'
			},
			{
				text: 'At least one of `t1` and `t2` has to be spilled.',
				correct: false,
				why: 'An edge only forbids sharing; with two registers free both stay in registers.'
			},
			{
				text: '`t1` and `t2` hold different values whenever both are live.',
				correct: false,
				why: 'Interference is about being live at the same time, not about the values held.'
			},
			{
				text: 'Every coloring of the graph gives `t1` and `t2` different colors.',
				correct: true,
				why: 'A coloring assigns different colors to nodes connected by an edge.'
			}
		],
		cite: { deck: '22', slide: 14 },
		explanation:
			'The graph has a node for each temporary and an edge between two temporaries when they are live simultaneously at some point in the program. Two temporaries can be allocated to the same register only if no edge connects them, and a coloring gives the two ends of every edge different colors.'
	},
	{
		id: 'regalloc-no-edge-meaning',
		kind: 'select',
		topic: 'regalloc',
		group: 'regalloc-rig-edge',
		prompt:
			'A register interference graph built as the slides describe has been colored with k registers. There is **no** edge between the nodes `t1` and `t2`. Select every statement that **must** be true.',
		options: [
			{
				text: 'At every point in the program, at most one of `t1` and `t2` is live.',
				correct: true,
				why: 'Had both been live at some point, the construction would have drawn an edge between them.'
			},
			{
				text: '`t1` and `t2` have been given the same register.',
				correct: false,
				why: 'Without an edge they can share a register, but a coloring is free to give them different ones.'
			},
			{
				text: '`t1` and `t2` have been given different registers.',
				correct: false,
				why: 'Only nodes connected by an edge must differ; on the slides `b` and `d` have no edge and both get r3.'
			},
			{
				text: '`t1` and `t2` have no neighbor in common.',
				correct: false,
				why: 'On the slides `b` and `d` have no edge between them, yet both are neighbors of `c`, `e` and `f`.'
			},
			{
				text: 'One of `t1` and `t2` is not live at any point of the program.',
				correct: false,
				why: 'Each of them can be live at points where the other is not.'
			}
		],
		cite: { deck: '22', slide: 14 },
		explanation:
			'An edge is drawn between two temporaries if they are live simultaneously at some point, so a missing edge means that at any point at most one of them is live. Such temporaries can be allocated to the same register, but nothing forces a coloring to do so.'
	},
	{
		id: 'regalloc-rig-diamond',
		kind: 'fill',
		topic: 'regalloc',
		tool: 'register-allocation',
		prompt:
			'In the code below, `if … goto L1` is a branch whose condition is left out, and `d` is the only temporary live at the end. Build the register interference graph as the slides define it, with a node for each of the six temporaries `a`, `b`, `c`, `d`, `p`, `q`.\n\nThe neighbors of `a` are [[1]] (a set of temporaries). The number of neighbors of `d` is [[2]]. The graph has [[3]] edges. The smallest k for which the graph is k-colorable is [[4]].',
		code: `  a := p + q
  b := a + p
  if … goto L1
  c := a * b
  goto L2
L1:
  c := b - q
L2:
  d := c + a`,
		blanks: [
			{ label: 'Neighbors of a', answer: '{b,c,p,q}', match: 'set' },
			{ label: 'Number of neighbors of d', answer: '0', match: 'number' },
			{ label: 'Number of edges', answer: '6', match: 'number' },
			{ label: 'Smallest k', answer: '3', match: 'number' }
		],
		cite: { deck: '22', slide: [13, 17] },
		explanation:
			'The live sets are {p,q} at the start, {a,p,q} after `a := p + q`, {a,b,q} after `b := a + p`, {a,b} before `c := a * b`, {a,c} after either assignment to `c`, and {d} at the end. They give the edges p-q, a-p, a-q, a-b, b-q and a-c; `d` is never live together with another temporary. `a`, `b` and `q` are joined pairwise, so 3 colors are needed, and a r1, q r2, b r3, p r3, c r2, d r1 is a coloring with 3.'
	},
	{
		id: 'regalloc-coloring-valid',
		kind: 'select',
		topic: 'regalloc',
		prompt:
			"A graph has the nodes `a`, `b`, `c`, `d`, `e` and the six edges below. By the slides' definition of a coloring of a graph, with the colors written as registers, select every assignment that is a coloring of this graph.",
		code: 'a-b   a-c   b-c   b-e   c-d   d-e',
		options: [
			{
				text: 'a r1, b r2, c r3, d r1, e r3',
				correct: true,
				why: 'Each of the six edges joins two different registers.'
			},
			{
				text: 'a r1, b r2, c r3, d r2, e r2',
				correct: false,
				why: '`b` and `e` are connected by an edge and both have r2 (and so do `d` and `e`).'
			},
			{
				text: 'a r1, b r2, c r3, d r4, e r5',
				correct: true,
				why: 'With five different registers no edge has the same register at both ends; a coloring need not use the fewest colors.'
			},
			{
				text: 'a r1, b r2, c r1, d r2, e r1',
				correct: false,
				why: '`a` and `c` are connected by an edge and both have r1.'
			},
			{
				text: 'a r2, b r3, c r1, d r2, e r1',
				correct: true,
				why: 'No edge has the same register at both ends.'
			},
			{
				text: 'a r3, b r1, c r2, d r2, e r3',
				correct: false,
				why: '`c` and `d` are connected by an edge and both have r2.'
			}
		],
		cite: { deck: '22', slide: 17 },
		explanation:
			'A coloring of a graph is an assignment of colors to nodes such that nodes connected by an edge have different colors; the definition does not limit the number of colors. Checking the edges a-b, a-c, b-c, b-e, c-d and d-e against each assignment leaves three colorings.'
	},
	{
		id: 'regalloc-coloring-facts',
		kind: 'select',
		topic: 'regalloc',
		group: 'regalloc-heuristic-rule',
		prompt:
			'Select every statement that is true of register allocation by graph coloring as the slides present it.',
		options: [
			{
				text: 'Computing a graph coloring is NP-hard; the slides answer this by using heuristics.',
				correct: true,
				why: 'The slides: this problem is very hard (NP-hard), solution: use heuristics.'
			},
			{
				text: 'For a given number of registers, a coloring of the RIG might not exist.',
				correct: true,
				why: 'This is the second difficulty the slides list; spilling is their answer to it.'
			},
			{
				text: 'If the RIG is k-colorable, there is a register assignment that uses no more than k registers.',
				correct: true,
				why: 'Colors are registers, so a coloring with k colors is such an assignment.'
			},
			{
				text: 'If every node of a RIG has k or more neighbors, the RIG is **not** k-colorable.',
				correct: false,
				why: 'A coloring may still exist: in a cycle of four nodes every node has 2 neighbors, and the cycle is 2-colorable. This is why the slides go on with optimistic coloring.'
			},
			{
				text: 'If a node with fewer than k neighbors is eliminated and the resulting graph is k-colorable, then so is the original graph.',
				correct: true,
				why: 'This is the observation the heuristic rests on: the neighbors use fewer than k colors, so one is left for the node.'
			},
			{
				text: 'The nodes of the graph stand for machine registers and the colors for temporaries.',
				correct: false,
				why: 'It is the other way round: colors are registers and nodes are temporaries.'
			},
			{
				text: 'After the RIG is constructed, the register allocation algorithm is architecture independent.',
				correct: true,
				why: 'One of the notes on register interference graphs on the slides.'
			},
			{
				text: 'k is the number of temporaries of the intermediate code.',
				correct: false,
				why: 'k is the number of machine registers.'
			},
			{
				text: 'A graph is called k-colorable exactly when each of its nodes has fewer than k neighbors.',
				correct: false,
				why: 'k-colorable means that the graph has a coloring with k colors; counting neighbors is only the test the heuristic uses to remove a node.'
			}
		],
		cite: { deck: '22', slide: [16, 23] },
		explanation:
			'With colors = registers, nodes = temporaries and k = the number of machine registers, a k-colorable RIG has a register assignment with no more than k registers. Computing a coloring is NP-hard, so heuristics are used, and a coloring might not exist for a given number of registers. That every node has k or more neighbors does not prove that no coloring exists; it only stops the heuristic.'
	},
	{
		id: 'regalloc-first-removal',
		kind: 'select',
		topic: 'regalloc',
		group: 'regalloc-heuristic-rule',
		tool: 'register-allocation',
		prompt:
			"The slides' graph coloring heuristic is started with k = 3 on the register interference graph below. Select every node that the heuristic may pick as the first node to remove.",
		code: 'Nodes: a b c d e f\nEdges: a-b  a-c  a-d  b-c  b-d  c-d  c-e  d-e  e-f',
		options: [
			{
				text: '`a`',
				correct: false,
				why: '`a` has 3 neighbors (`b`, `c`, `d`), which is not fewer than k = 3.'
			},
			{
				text: '`b`',
				correct: false,
				why: '`b` has 3 neighbors (`a`, `c`, `d`), which is not fewer than k = 3.'
			},
			{
				text: '`c`',
				correct: false,
				why: '`c` has 4 neighbors (`a`, `b`, `d`, `e`).'
			},
			{
				text: '`d`',
				correct: false,
				why: '`d` has 4 neighbors (`a`, `b`, `c`, `e`).'
			},
			{
				text: '`e`',
				correct: false,
				why: '`e` has 3 neighbors (`c`, `d`, `f`); it may be removed only once `f` is gone.'
			},
			{
				text: '`f`',
				correct: true,
				why: '`f` has 1 neighbor (`e`), which is fewer than k = 3.'
			}
		],
		cite: { deck: '22', slide: 24 },
		explanation:
			'The heuristic picks a node with fewer than k neighbors. The neighbor counts are a 3, b 3, c 4, d 4, e 3, f 1, so with k = 3 only `f` qualifies: a node with exactly k neighbors may not be removed.'
	},
	{
		id: 'regalloc-why-removal-safe',
		kind: 'open',
		topic: 'regalloc',
		group: 'regalloc-heuristic-rule',
		prompt:
			"The slides' coloring heuristic rests on an observation: pick a node `t` with fewer than k neighbors in the RIG and eliminate `t` and its edges; if the resulting graph is k-colorable, then so is the original graph. Explain why this holds. Then say which step of the argument is lost when `t` has exactly k neighbors.",
		answer:
			'Take a coloring of the reduced graph with k colors, and let c1, …, cn be the colors of the neighbors of `t` in it. Since n < k, at least one of the k colors is not among them; give that color to `t`. Every edge at `t` then joins two different colors and the rest of the coloring is unchanged, so the original graph is colored with k colors. With exactly k neighbors, the neighbors may hold all k colors, so a color for `t` is no longer guaranteed: one is left only if two of the neighbors happen to have the same color.',
		rubric: [
			'Starts from a coloring of the reduced graph (the graph without `t`) with k colors.',
			'The neighbors of `t` number fewer than k, so they hold fewer than k colors and at least one of the k colors is not used by any of them.',
			'Giving `t` such a color leaves every edge with different colors at its ends, so the original graph is k-colorable.',
			'With exactly k neighbors, the neighbors can hold all k colors, so a free color for `t` is not guaranteed.'
		],
		cite: { deck: '22', slide: 23 },
		explanation:
			'The slides: let c1, …, cn be the colors assigned to the neighbors of t in the reduced graph; since n < k we can pick some color for t that is different from those of its neighbors. With n = k the neighbors may use every color.'
	},
	{
		id: 'regalloc-why-stack-order',
		kind: 'open',
		topic: 'regalloc',
		group: 'regalloc-heuristic-rule',
		prompt:
			"In the slides' coloring heuristic each removed node is put on a stack, and colors are assigned starting with the last node added. Explain why popping in this order guarantees a free color for every node that had fewer than k neighbors when it was removed. Then say what can go wrong if the nodes are colored in the order in which they were removed instead.",
		answer:
			'When a node `t` was removed, it had fewer than k neighbors among the nodes still in the graph. Those neighbors are removed after `t`, so they lie above `t` on the stack and are colored before `t` is popped; every other neighbor of `t` was removed before `t`, lies below it on the stack and has no color yet. When `t` is popped, its colored neighbors are therefore exactly the fewer than k neighbors it had at its removal, and one of the k colors is free for it. In removal order, the neighbors colored before `t` are the ones removed before it; the count taken at removal does not bound them, so they can hold all k colors and leave none for `t`. For example, with k = 2 and a node x whose only edges go to a, b and c, the nodes can be removed in the order a, b, c, x; colored in that order, a and b may get r1 and r2, and nothing is left for x.',
		rubric: [
			'When `t` was removed it had fewer than k neighbors among the nodes still in the graph.',
			'Of the neighbors of `t`, only those still in the graph when `t` was removed (removed after `t`, above it on the stack) are colored before `t` when the stack is popped.',
			'So `t` has fewer than k colored neighbors and at least one of the k colors is free for it.',
			'In removal order the neighbors colored before `t` are the ones removed before it; their number is not bounded by k, so they can hold all k colors and leave `t` without one.'
		],
		cite: { deck: '22', slide: 24 },
		explanation:
			'Colors are assigned starting with the last node added, each time picking a color different from those of the already colored neighbors. Popping the stack restores the graph in the reverse order of removal, so each node meets exactly the neighbors it had when it was removed, fewer than k of them.'
	},
	{
		id: 'regalloc-coloring-trace',
		kind: 'fill',
		topic: 'regalloc',
		tool: 'register-allocation',
		prompt:
			"The slides' graph coloring heuristic is run with k = 3 on the register interference graph below. Whenever more than one node may be removed, the one that comes first in alphabetical order is removed. A node that is colored gets the lowest-numbered of the registers r1, r2, r3 that none of its already colored neighbors has.\n\nThe nodes are removed in the order [[1]] (all six, first removed first, separated by commas). The first node to receive a register is [[2]]. `d` receives [[3]] and `a` receives [[4]].",
		code: 'Nodes: a b c d e f\nEdges: a-b  a-c  a-d  b-c  c-d  d-e  d-f  e-f',
		blanks: [
			{
				label: 'Order of removal',
				answer: 'b, a, c, d, e, f',
				accept: ['b → a → c → d → e → f', 'b→a→c→d→e→f', 'bacdef'],
				match: 'sequence',
				wide: true
			},
			{ label: 'First node colored', answer: 'f' },
			{ label: 'Register of d', answer: 'r3', accept: ['3', 'register 3'] },
			{ label: 'Register of a', answer: 'r2', accept: ['2', 'register 2'] }
		],
		cite: { deck: '22', slide: 24 },
		explanation:
			'Neighbor counts at the start: a 3, b 2, c 3, d 4, e 2, f 2, so `b` is removed first; then `a` (2 neighbors left), `c` (1 left), `d` (2 left), `e` and `f`. Colors are assigned starting with the last node added to the stack: f r1, e r2, d r3 (its colored neighbors `e` and `f` hold r2 and r1), c r1, a r2 (`c` holds r1 and `d` r3), b r3.'
	},
	{
		id: 'regalloc-example-k4',
		kind: 'fill',
		topic: 'regalloc',
		group: 'regalloc-slides-example',
		tool: 'register-allocation',
		prompt:
			"The register interference graph of the slides' example has the nodes `a` to `f` and the eleven edges below. The slides color it with k = 4, removing the nodes in the order a, d, c, b, e, f. Each node that is popped gets the lowest-numbered of the registers r1 to r4 that none of its already colored neighbors has; this gives the registers the slides show.\n\nBefore anything is removed, the nodes that the heuristic may remove are [[1]] (a set). After `a` and `d` are removed, the nodes that it may remove are [[2]] (a set). When `c` is popped, the number of its neighbors that already have a register is [[3]]. When `a` is popped, the registers among r1 to r4 that none of its colored neighbors has are [[4]] (a set). With the final registers, the instruction `e := d + f` of the example program becomes [[5]].",
		code: EXAMPLE_EDGES,
		blanks: [
			{ label: 'Nodes that may be removed first', answer: '{a,b,d}', match: 'set' },
			{ label: 'Nodes that may be removed after a and d', answer: '{b,c,e,f}', match: 'set' },
			{ label: 'Colored neighbors of c', answer: '3', match: 'number' },
			{ label: 'Registers free for a', answer: '{r2,r3}', match: 'set', accept: ['{2,3}'] },
			{
				label: 'e := d + f with registers',
				answer: 'r2 := r3 + r1',
				accept: ['r2 = r3 + r1'],
				match: 'code',
				wide: true
			}
		],
		cite: { deck: '22', slide: [21, 37] },
		explanation:
			'With k = 4 a node may be removed while it has fewer than 4 neighbors: at the start a (2), b (3) and d (3). After `a` and `d` are gone, each of `b`, `c`, `e`, `f` has the other three as its neighbors, so all four may be removed. The stack is popped in the order f, e, b, c, d, a. When `c` is popped, `f`, `e` and `b` are colored (r1, r2, r3) and `d` and `a` are still on the stack, so `c` gets r4; `d` then gets r3. The neighbors of `a` are `c` (r4) and `f` (r1), which leaves r2 and r3, and `a` gets r2. With e in r2, d in r3 and f in r1, `e := d + f` becomes `r2 := r3 + r1`.'
	},
	{
		id: 'regalloc-optimistic-cycle',
		kind: 'select',
		topic: 'regalloc',
		tool: 'register-allocation',
		prompt:
			"The slides' graph coloring heuristic is run with k = 2 on the register interference graph below. Whenever more than one node may be removed, the alphabetically first of them is removed; whenever the heuristic is stuck, the alphabetically first remaining node is picked as the candidate for spilling and removed. A node that is colored gets the lowest-numbered register (r1 or r2) that none of its already colored neighbors has. Select every statement that is true of this run.",
		code: 'Nodes: a b c d e\nEdges: a-b  a-d  a-e  b-c  c-d',
		options: [
			{
				text: 'After `e` is removed, the heuristic is stuck.',
				correct: true,
				why: 'The remaining nodes `a`, `b`, `c`, `d` form a cycle: each has exactly 2 neighbors, and 2 is not fewer than k.'
			},
			{
				text: '`a` is picked as the candidate for spilling and therefore ends up in memory.',
				correct: false,
				why: 'A candidate is spilled only if no register is left for it when it is popped; here r2 is left.'
			},
			{
				text: 'When `a` is popped, its already colored neighbors hold only one register.',
				correct: true,
				why: '`b` and `d` both hold r1 (no edge joins them), and `e` is not colored yet.'
			},
			{
				text: '`a` receives r2.',
				correct: true,
				why: 'Its colored neighbors `b` and `d` hold r1, so r2 is the lowest-numbered register left.'
			},
			{
				text: '`e` is the last node to receive a register.',
				correct: true,
				why: '`e` was removed first, so it lies at the bottom of the stack.'
			},
			{
				text: 'Getting stuck shows that this graph is not 2-colorable.',
				correct: false,
				why: 'The run ends with the 2-coloring a r2, b r1, c r2, d r1, e r1.'
			},
			{
				text: '`a` and `c` receive different registers.',
				correct: false,
				why: 'Both receive r2; no edge joins them.'
			}
		],
		cite: { deck: '22', slide: [38, 41] },
		explanation:
			'`e` (1 neighbor) is removed; then `a`, `b`, `c`, `d` have 2 neighbors each and the heuristic is stuck. `a` is the candidate: it is removed and pushed, and `b`, `c`, `d` follow. Popping the stack {d, c, b, a, e} gives d r1, c r2, b r1, then a r2, because its colored neighbors `b` and `d` share r1, and e r1. Optimistic coloring succeeds, so nothing is spilled.'
	},
	{
		id: 'regalloc-example-k3',
		kind: 'select',
		topic: 'regalloc',
		group: 'regalloc-slides-example',
		tool: 'register-allocation',
		prompt:
			"The slides try to find a 3-coloring of their example's register interference graph (edges below). They remove `a`, get stuck, pick `f` as the candidate for spilling, remove it, and then remove `b`, `d`, `e`, `c`. Popping the stack gives c r1, e r2, d r3, b r3, and then `f` is popped. Select every statement that is true of this run.",
		code: EXAMPLE_EDGES,
		options: [
			{
				text: 'When `f` is popped, four of its five neighbors in the graph already have a register.',
				correct: true,
				why: '`b`, `c`, `d` and `e` are colored; `a` is still on the stack, below `f`.'
			},
			{
				text: 'When `f` is popped, its colored neighbors hold all three registers.',
				correct: true,
				why: '`c` holds r1, `e` r2, and `b` and `d` r3.'
			},
			{
				text: '`f` receives r1, because its neighbor `a` is not colored yet.',
				correct: false,
				why: 'r1 is held by its neighbor `c`; no register is free for `f`.'
			},
			{
				text: 'Optimistic coloring fails for `f`, so `f` is spilled.',
				correct: true,
				why: 'The slides: if optimistic coloring fails, we spill f.'
			},
			{
				text: '`f` was spilled at the moment it was picked as the candidate, before any node was colored.',
				correct: false,
				why: 'Picking a candidate only removes it and pushes it on the stack; whether it is spilled is decided when it is popped.'
			},
			{
				text: '`f` would have received a register if its colored neighbors had held fewer than 3 different registers.',
				correct: true,
				why: 'That is the hope the slides call optimistic coloring.'
			},
			{
				text: '`b` and `d` hold the same register, which is allowed because no edge joins them.',
				correct: true,
				why: 'Both hold r3, and the graph has no edge b-d.'
			}
		],
		cite: { deck: '22', slide: [38, 42] },
		explanation:
			'After `a` is removed, every remaining node has 3 or more neighbors, so `f` is removed as a candidate for spilling and pushed. When it is popped, its neighbors `b`, `c`, `d`, `e` hold r3, r1, r3, r2: the hope that they use less than 3 colors fails, and `f` is spilled (it gets a memory location, a load before each read and a store after each write).'
	},
	{
		id: 'regalloc-spill-code',
		kind: 'fill',
		topic: 'regalloc',
		tool: 'register-allocation',
		prompt:
			"Temporary `f` is spilled to the memory location `fa`. Load and store instructions are inserted exactly by the slides' rule, at every instruction of the code below that the rule applies to, and nothing is cleaned up afterwards.\n\nThe number of load instructions inserted is [[1]], and the number of store instructions inserted is [[2]]. Written as on the slides, the instruction placed immediately before `f := f - c` is [[3]], and the instruction placed immediately after it is [[4]].",
		code: 'f := a + b\nc := f + a\nf := f - c\nd := c + 1\ne := f * d',
		blanks: [
			{ label: 'Loads inserted', answer: '3', match: 'number' },
			{ label: 'Stores inserted', answer: '2', match: 'number' },
			{
				label: 'Instruction before f := f - c',
				answer: 'f := load fa',
				accept: ['f = load fa'],
				match: 'code',
				wide: true
			},
			{
				label: 'Instruction after f := f - c',
				answer: 'store f, fa',
				accept: ['store f fa'],
				match: 'code',
				wide: true
			}
		],
		cite: { deck: '22', slide: 42 },
		explanation:
			'Before each operation that reads `f` the slides insert `f := load fa`: here `c := f + a`, `f := f - c` and `e := f * d`, 3 loads. After each operation that writes `f` they insert `store f, fa`: here `f := a + b` and `f := f - c`, 2 stores. `f := f - c` both reads and writes `f`, so it gets the load before it and the store after it.'
	},
	{
		id: 'regalloc-interchange-loops',
		kind: 'select',
		topic: 'regalloc',
		group: 'regalloc-loop-interchange',
		tool: 'register-allocation',
		prompt:
			'The slides compare the two loops below. Select every statement that agrees with the loops and with what the slides say about them.',
		code: `Loop 1:
   for (j = 1; j < 10; j++)
      for (i = 1; i < 1000; i++)
         a[i] *= b[i]

Loop 2:
   for (i = 1; i < 1000; i++)
      for (j = 1; j < 10; j++)
         a[i] *= b[i]`,
		options: [
			{
				text: 'Each loop executes the statement `a[i] *= b[i]` 8,991 times.',
				correct: true,
				why: 'In both loops `j` takes the 9 values 1 … 9 and `i` the 999 values 1 … 999: 9 × 999 = 8,991.'
			},
			{
				text: 'Loop 2 executes the statement 10 times for each value of `i`.',
				correct: false,
				why: '`j` starts at 1 and runs while `j < 10`, which is 9 times.'
			},
			{
				text: 'In Loop 1, between two consecutive executions of the statement with `i = 5`, the statement is executed once for each of the other 998 values of `i`.',
				correct: true,
				why: 'The inner loop finishes its pass with i = 6 … 999, and the next pass does i = 1 … 4 before it reaches 5 again.'
			},
			{
				text: 'In Loop 2, all executions of the statement with `i = 5` follow one another with no other value of `i` in between.',
				correct: true,
				why: 'The inner loop over `j` repeats the statement for one `i` before the outer loop moves on.'
			},
			{
				text: 'Loop 1 has the better cache behavior of the two.',
				correct: false,
				why: 'The slides say that Loop 1 has terrible cache performance and Loop 2 much better cache behavior.'
			},
			{
				text: 'Loop 2 computes the same thing as Loop 1.',
				correct: true,
				why: 'Both multiply each `a[i]` by `b[i]` 9 times; only the order of the executions differs.'
			},
			{
				text: 'Turning Loop 1 into Loop 2 is called loop interchange, and a compiler can perform it.',
				correct: true,
				why: 'The slides: a compiler can perform this optimization (loop interchange).'
			},
			{
				text: 'The slides say that compilers manage caches about as well as they manage registers.',
				correct: false,
				why: 'They say compilers are very good at managing registers and less good at managing caches.'
			},
			{
				text: 'The slides say that Loop 2 might be more than 10x faster.',
				correct: true,
				why: 'The slides: might actually be more than 10x faster.'
			}
		],
		cite: { deck: '22', slide: [50, 52] },
		explanation:
			'Both loops run the statement for the same 9 × 999 pairs of `i` and `j`, so they compute the same thing. Loop 1 sweeps over all of `a` and `b` on each of its 9 passes; Loop 2 finishes the 9 uses of `a[i]` and `b[i]` before it moves to the next `i`, which gives much better cache behavior. This is loop interchange, one of the cache optimizations a compiler can perform, although compilers are less good at managing caches than at managing registers.'
	},
	{
		id: 'regalloc-interchange-why',
		kind: 'open',
		topic: 'regalloc',
		group: 'regalloc-loop-interchange',
		tool: 'register-allocation',
		prompt:
			'Consider the loop below from the slides, and assume that the arrays `a` and `b` together are too large for the cache. Explain why this loop has terrible cache performance, and how loop interchange reorders the accesses so that the same computation behaves much better.',
		code: LOOP_J_OUTER,
		answer:
			'The outer loop makes 9 passes, and on each pass the inner loop walks over all of `a` and `b`. Between two uses of the same `a[i]` and `b[i]` every other element is accessed, so, with arrays that do not fit in the cache, the element has been pushed out by then and has to be brought into the cache again on every pass. Loop interchange makes `i` the outer loop and `j` the inner loop: `for (i = 1; i < 1000; i++) for (j = 1; j < 10; j++) a[i] *= b[i]`. Now the 9 uses of `a[i]` and `b[i]` follow one another while both are in the cache, so each element is brought in once, and the result is the same.',
		rubric: [
			'The loop makes 9 passes over the whole of `a` and `b`, using each element once per pass.',
			'Between two uses of the same element the rest of the arrays is accessed, so the element is no longer in the cache and is fetched again: cache misses on every pass.',
			'Loop interchange swaps the two loops: `i` becomes the outer loop and `j` the inner loop.',
			'After the interchange all uses of `a[i]` and `b[i]` are consecutive, while the elements are in the cache.'
		],
		cite: { deck: '22', slide: [51, 52] },
		explanation:
			'The loop of the slides touches all of `a` and `b` once for each `j`, so an element is used again only after everything else has gone through the cache. With `i` outside and `j` inside, the uses of one element are consecutive: the loop computes the same thing with much better cache behavior and might be more than 10x faster.'
	}
];
