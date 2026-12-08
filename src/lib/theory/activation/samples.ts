/**
 * The programs of Run-time Environments, as the slides write them, and one
 * more whose activation tree branches.
 */

/** Slides 14 and 17–20: the activation tree Main ( g, f ( g ) ). */
export const EXAMPLE = `Class Main {
  g() : Int { 1 };
  f() : Int { g() };
  main(): Int { { g(); f(); } };
}`;

/** Slide 15: Example 2, without the markers. */
export const EXAMPLE_2 = `Class Main {
  g() : Int { 1 };
  f(x : Int): Int { if x = 0 then g()
                    else f(x - 1) fi };
  main(): Int { { f(3); } };
}`;

/** Slide 25: Example 2, revisited, with the return addresses (*) and (**). */
export const EXAMPLE_2_MARKED = `Class Main {
  g() : Int { 1 };
  f(x : Int) : Int { if x = 0 then g()
                     else f(x - 1)(**)fi };
  main(): Int { { f(3); (*) } };
}`;

/** Fibonacci numbers: every activation but the leaves makes two calls. */
export const FIBONACCI = `Class Main {
  fib(n : Int) : Int { if n < 2 then n
                       else fib(n - 1) + fib(n - 2) fi };
  main(): Int { fib(4) };
}`;
