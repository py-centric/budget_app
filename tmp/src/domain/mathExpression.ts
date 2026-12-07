/**
 * Safe recursive-descent arithmetic expression evaluator for inline amount fields.
 * Supports +, -, *, /, unary +/-, parentheses, and decimal numbers.
 * Never uses eval() or Function().
 */

export interface MathEvalResult {
  valid: boolean;
  value: number | null;
  error?: string;
}

type Token =
  | { type: 'num'; value: number }
  | { type: 'op'; value: '+' | '-' | '*' | '/' }
  | { type: 'lparen' }
  | { type: 'rparen' };

function tokenize(input: string): Token[] | null {
  const tokens: Token[] = [];
  let i = 0;
  const cleaned = input.replace(/,/g, '').trim();
  if (!cleaned) return null;

  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let numStr = '';
      let dotCount = 0;
      while (i < cleaned.length && ((cleaned[i] >= '0' && cleaned[i] <= '9') || cleaned[i] === '.')) {
        if (cleaned[i] === '.') dotCount++;
        if (dotCount > 1) return null;
        numStr += cleaned[i];
        i++;
      }
      const parsed = Number(numStr);
      if (!Number.isFinite(parsed)) return null;
      tokens.push({ type: 'num', value: parsed });
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }
    return null;
  }

  return tokens;
}

export function evaluateMathExpression(input: string): MathEvalResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { valid: false, value: null, error: 'Amount is required' };
  }

  const tokens = tokenize(trimmed);
  if (!tokens || tokens.length === 0) {
    return { valid: false, value: null, error: 'Invalid mathematical expression' };
  }

  let pos = 0;

  function peek(): Token | undefined {
    return tokens![pos];
  }

  function consume(): Token {
    return tokens![pos++];
  }

  function parseExpression(): number {
    let left = parseTerm();
    while (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value.match(/^[+-]$/)) {
      const op = (consume() as { type: 'op'; value: '+' | '-' }).value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parseUnary();
    while (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value.match(/^[*/]$/)) {
      const op = (consume() as { type: 'op'; value: '*' | '/' }).value;
      const right = parseUnary();
      if (op === '/') {
        if (right === 0) {
          throw new Error('Division by zero');
        }
        left = left / right;
      } else {
        left = left * right;
      }
    }
    return left;
  }

  function parseUnary(): number {
    const t = peek();
    if (t?.type === 'op' && (t.value === '+' || t.value === '-')) {
      consume();
      const val = parseUnary();
      return t.value === '-' ? -val : val;
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    const t = peek();
    if (!t) {
      throw new Error('Unexpected end of expression');
    }
    if (t.type === 'num') {
      consume();
      return t.value;
    }
    if (t.type === 'lparen') {
      consume();
      const val = parseExpression();
      const close = peek();
      if (close?.type !== 'rparen') {
        throw new Error('Missing closing parenthesis');
      }
      consume();
      return val;
    }
    throw new Error('Unexpected token');
  }

  try {
    const result = parseExpression();
    if (pos !== tokens.length) {
      return { valid: false, value: null, error: 'Unexpected trailing characters' };
    }
    if (!Number.isFinite(result)) {
      return { valid: false, value: null, error: 'Result is not finite' };
    }
    const rounded = Math.round(result * 100) / 100;
    return { valid: true, value: rounded };
  } catch (err) {
    return {
      valid: false,
      value: null,
      error: err instanceof Error ? err.message : 'Invalid expression',
    };
  }
}
