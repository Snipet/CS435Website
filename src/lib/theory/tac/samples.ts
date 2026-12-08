/**
 * The three-address code of the decks' examples, written so that the code's
 * control-flow graph is the graph the slides draw. Where a slide shows a
 * block ending in a condition (`B > 0`), the code branches on it; where it
 * shows a fork with no condition, the code uses `if … goto`. Labels after the
 * last instruction stand for the exit.
 */

/** Local Optimizations, slide 4. */
export const BASIC_BLOCK = `L:
  t := 2 * x
  w := t + x
  if w > 0 goto L’
L’:`;

/** Local Optimizations, slide 6. */
export const CFG_LOOP = `  x := 1
  i := 1
L:
  x := x * x
  i := i + 1
  if i < 10 goto L`;

/** Local Optimizations, slide 20: the code of the worked example (slides 20–32); g is the result. */
export const LOCAL_EXAMPLE = `a := x ** 2
b := 3
c := x
d := c * c
e := b * 2
f := a + d
g := e * f`;

/** Local Optimizations, slide 14 (static single assignment). */
export const SSA_EXAMPLE = `x := a + y
a := x
x := a * x
b := x + a`;

/** Local Optimizations, slide 16 (copy propagation). */
export const COPY_EXAMPLE = `b := z + y
a := b
x := 2 * a`;

/** Local Optimizations, slide 17 (copy propagation and constant folding). */
export const FOLD_EXAMPLE = `a := 5
x := 2 * a
y := x + 6
t := x * y`;

/** Global Optimizations, slides 4–6 and 9 (Example 1). */
export const GLOBAL_EXAMPLE_1 = `  X := 3
  if B > 0 goto L1
  Y := Z + W
  goto L2
L1:
  Y := 0
L2:
  A := 2 * X`;

/** Global Optimizations, slides 7, 10 and 16 (Example 2). */
export const GLOBAL_EXAMPLE_2 = `  X := 3
  if B > 0 goto L1
  Y := Z + W
  X := 4
  goto L2
L1:
  Y := 0
L2:
  A := 2 * X`;

/** Global Optimizations, slides 31–37 (the value ⊥: a loop). */
export const GLOBAL_LOOP = `  X := 3
  if B > 0 goto L1
  Y := Z + W
  goto L2
L1:
  Y := 0
L2:
  A := 2 * X
  if A < B goto L1`;

/** Global Optimizations, slide 43 (live and dead). */
export const LIVE_AND_DEAD = `X := 3
X := 4
Y := X`;

/** Register Allocation, slide 11: a and e dead after use. */
export const SHARE_ONE_REGISTER = `a := c + d
e := a + b
f := e - 1`;

/** Register Allocation, slides 13, 20 and 21: the example program; b is live at the exit. */
export const ALLOCATION_EXAMPLE = `L1:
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
