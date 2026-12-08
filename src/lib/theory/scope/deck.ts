/**
 * The programs of Semantic Analysis and Symbol Tables, as the slides write
 * them (the presets open them, the specs reproduce the slides' tables and
 * answers on them).
 */

/** Slide 4: "What are the semantic errors (at least 8)?" */
export const SEMANTIC_ERRORS = `void foo (int a, char* s) { ... }

int bar () {
  int f[3];
  int i, j, k;
  char* p;
  float k;
  foo (f[6], 10, j);
  break;
  i->val = foo;
  j = i + k;
  printf ("%s,%s.\\n", p, q);
  goto town;
}
`;

/** Slide 10: one name, four kinds of names (Java). */
export const SCOPING_EXAMPLE = `class Test {
  int Test = 0;

  void Test () {
    double Test = 1;
    {
      //int Test = 2;
    }
  }
}
`;

/** Slide 14: "How many scopes? Which are legal declarations in C++ and Java?" */
export const SCOPE_LEVELS = `void f (int k) {
  int k = 2;
  while (k != 0) {
    int k = 1;
  }
}
`;

/** Slide 16: "What's the output of the following code?" (under dynamic scoping). */
export const DYNAMIC_SCOPING = `void main() { f1(); f2(); }

void f1() { int x = 10; g(); }

void f2() { String x = "hello"; f3(); g(); }

void f3() { double x = 30.5; }

void g() { print(x); }
`;

/** Slide 19: "Use before declared?" in a class (For C++? For Java?). */
export const USE_BEFORE_DECLARED = `class Test {
  void f() {
    val_ = 0;
    g();
    x = 1;
    int x;
  }

  void g() {}

  int val_;
}
`;

/** Slide 26: the example of Method 1, a list of hash tables. */
export const LIST_OF_TABLES = `void f (int a, int b) {
  double x;
  while (...) { int x, y; ... }
}
void g () { f (); }
`;

/** Slide 33: the example of Method 2, a hash table of lists (g is declared inside f). */
export const TABLE_OF_LISTS = `void f (int a) {
  double x;
  while (...) { int x, y; ... }
  void g () { f (); }
}
`;
