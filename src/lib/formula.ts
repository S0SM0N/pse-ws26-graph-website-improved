/**
 * Formula language for custom table columns, e.g. `2*m / (n*(n-1))` or `log(n) / diam`.
 *
 *   expr    := term   (('+' | '-') term)*
 *   term    := unary  (('*' | '/') unary)*
 *   unary   := ('-' | '+') unary | power
 *   power   := primary ('^' unary)?          right associative: 2^3^2 = 2^(3^2)
 *   primary := number | symbol | func '(' expr ')' | '(' expr ')'
 */

export type BinaryOperator = '+' | '-' | '*' | '/' | '^';

export type Formula =
  | { kind: 'const'; value: number }
  | { kind: 'ref'; symbol: string }
  | { kind: 'neg'; operand: Formula }
  | { kind: 'call'; fn: FunctionName; arg: Formula }
  | { kind: 'binary'; operator: BinaryOperator; left: Formula; right: Formula };

export const FUNCTIONS = {
  log: Math.log10,
  ln: Math.log,
  log2: Math.log2,
  sqrt: Math.sqrt,
  abs: Math.abs,
  exp: Math.exp,
} as const;
export type FunctionName = keyof typeof FUNCTIONS;

export const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E };

export type ParseResult =
  | { ok: true; formula: Formula; symbols: string[] }
  | { ok: false; error: string; position: number };

type Token =
  | { type: 'num'; value: number; pos: number }
  | { type: 'id'; name: string; pos: number }
  | { type: 'op'; operator: BinaryOperator; pos: number }
  | { type: 'lparen'; pos: number }
  | { type: 'rparen'; pos: number }
  | { type: 'end'; pos: number };

class ParseError extends Error {
  constructor(message: string, readonly position: number) {
    super(message);
  }
}

const OPERATORS: readonly string[] = ['+', '-', '*', '/', '^'];

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const c = input[i];
    const rest = input.slice(i);
    if (/\s/.test(c)) {
      i++;
    } else if (/[0-9.]/.test(c)) {
      const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(rest);
      if (!m) throw new ParseError('Invalid number', i);
      tokens.push({ type: 'num', value: Number(m[0]), pos: i });
      i += m[0].length;
    } else if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(rest)!;
      tokens.push({ type: 'id', name: m[0], pos: i });
      i += m[0].length;
    } else if (OPERATORS.includes(c)) {
      tokens.push({ type: 'op', operator: c as BinaryOperator, pos: i });
      i++;
    } else if (c === '(') {
      tokens.push({ type: 'lparen', pos: i++ });
    } else if (c === ')') {
      tokens.push({ type: 'rparen', pos: i++ });
    } else if (c === ',') {
      throw new ParseError('Use a dot as decimal separator', i);
    } else {
      throw new ParseError(`Unexpected character '${c}'`, i);
    }
  }
  tokens.push({ type: 'end', pos: input.length });
  return tokens;
}

function describe(t: Token): string {
  switch (t.type) {
    case 'num': return `Unexpected number ${t.value} (missing operator?)`;
    case 'id': return `Unexpected name '${t.name}' (missing operator?)`;
    case 'op': return `Unexpected operator '${t.operator}'`;
    case 'lparen': return "Unexpected '(' (missing operator?)";
    case 'rparen': return "Unexpected ')'";
    case 'end': return 'Expression ends unexpectedly';
  }
}

class Parser {
  private p = 0;
  readonly symbols = new Set<string>();
  constructor(private tokens: Token[], private known: ReadonlySet<string>) {}

  parse(): Formula {
    const f = this.expr();
    const t = this.tokens[this.p];
    if (t.type !== 'end') throw new ParseError(describe(t), t.pos);
    return f;
  }

  private match(...ops: BinaryOperator[]): BinaryOperator | null {
    const t = this.tokens[this.p];
    if (t.type === 'op' && ops.includes(t.operator)) {
      this.p++;
      return t.operator;
    }
    return null;
  }

  private expr(): Formula {
    let left = this.term();
    for (let op = this.match('+', '-'); op; op = this.match('+', '-')) left = { kind: 'binary', operator: op, left, right: this.term() };
    return left;
  }

  private term(): Formula {
    let left = this.unary();
    for (let op = this.match('*', '/'); op; op = this.match('*', '/')) left = { kind: 'binary', operator: op, left, right: this.unary() };
    return left;
  }

  private unary(): Formula {
    if (this.match('-')) return { kind: 'neg', operand: this.unary() };
    if (this.match('+')) return this.unary();
    return this.power();
  }

  private power(): Formula {
    const base = this.primary();
    if (this.match('^')) return { kind: 'binary', operator: '^', left: base, right: this.unary() };
    return base;
  }

  private parenthesised(): Formula {
    const inner = this.expr();
    const close = this.tokens[this.p++];
    if (close.type !== 'rparen') throw new ParseError("Missing closing ')'", close.pos);
    return inner;
  }

  private primary(): Formula {
    const t = this.tokens[this.p++];
    switch (t.type) {
      case 'num':
        return { kind: 'const', value: t.value };
      case 'id': {
        if (this.tokens[this.p].type === 'lparen') {
          if (!(t.name in FUNCTIONS)) throw new ParseError(`Unknown function '${t.name}'`, t.pos);
          this.p++;
          return { kind: 'call', fn: t.name as FunctionName, arg: this.parenthesised() };
        }
        if (this.known.has(t.name)) {
          this.symbols.add(t.name);
          return { kind: 'ref', symbol: t.name };
        }
        if (t.name in CONSTANTS) return { kind: 'const', value: CONSTANTS[t.name] };
        throw new ParseError(`Unknown symbol '${t.name}'`, t.pos);
      }
      case 'lparen':
        return this.parenthesised();
      default:
        throw new ParseError(describe(t), t.pos);
    }
  }
}

/** Parses `input`; every identifier must be one of `knownSymbols`, a constant or a function. */
export function parseFormula(input: string, knownSymbols: Iterable<string>): ParseResult {
  if (input.trim() === '') return { ok: false, error: 'Formula is empty', position: 0 };
  try {
    const parser = new Parser(tokenize(input), new Set(knownSymbols));
    const formula = parser.parse();
    return { ok: true, formula, symbols: [...parser.symbols] };
  } catch (e) {
    if (e instanceof ParseError) return { ok: false, error: e.message, position: e.position };
    throw e;
  }
}

/** Evaluates a formula. Unknown / non-numeric symbols evaluate to NaN. */
export function evaluate(f: Formula, lookup: (symbol: string) => number | undefined): number {
  switch (f.kind) {
    case 'const': return f.value;
    case 'ref': return lookup(f.symbol) ?? NaN;
    case 'neg': return -evaluate(f.operand, lookup);
    case 'call': return FUNCTIONS[f.fn](evaluate(f.arg, lookup));
    case 'binary': {
      const a = evaluate(f.left, lookup);
      const b = evaluate(f.right, lookup);
      switch (f.operator) {
        case '+': return a + b;
        case '-': return a - b;
        case '*': return a * b;
        case '/': return a / b;
        case '^': return a ** b;
      }
    }
  }
}
