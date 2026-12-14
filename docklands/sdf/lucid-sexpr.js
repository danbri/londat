// Vendored, unchanged below this header, from danbri/glitchcan-minigam lucidleangoose/src/engine/lucid-sexpr.js
// (Lucid Goose version 28, 2026-12-14): https://github.com/danbri/glitchcan-minigam/blob/master/lucidleangoose/src/engine/lucid-sexpr.js
// The Lucid S-expression reader and writer. No imports; it never evaluates code. Skill: docklands-3d-page, "SDF characters".
// Lucid text interchange. Ordinary fields use Lucid's keyword syntax, vectors,
// $references and prefix expressions. (map :key value ...) represents records
// such as body constraints and phase followers without losing their structure.
const limit = 2 ** 21
const maxDepth = 96
const forbidden = new Set(['__proto__', 'prototype', 'constructor'])
const symbol = /^[a-zA-Z_][\w.-]*$/
const numeric = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/
const literal = new Map([
  ['true', true],
  ['false', false],
  ['nil', null],
])
const transformKeys = new Set(['translate', 'rotate', 'rotate-q', 'rotate-axis', 'mat4', 'scale'])
const branches = new Set([
  'union',
  'intersect',
  'subtract',
  'smoothUnion',
  'smoothSubtract',
  'smoothIntersect',
  'group',
])
const modifiers = new Set([
  'transform',
  'material',
  'repeat',
  'mirror',
  'radial',
  'round',
  'shell',
  'displace',
])
const direct = new Set([
  'comment',
  'notes',
  'id',
  'material',
  'physics',
  'exposeId',
  'glsl',
  'axis',
  'k',
  'count',
  'period',
  'thickness',
  'octaves',
  'noiseType',
  'animate',
  'amount',
  'cond',
])
const record = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)
const isNode = (x) => record(x) && typeof x.type === 'string' && x.type.length > 0
const bare = (k) => symbol.test(k) && !literal.has(k)
const name = (k) => (bare(k) ? k : JSON.stringify(k))
const indent = (i) => '  '.repeat(i)
const item = (k, v) => ':' + name(k) + ' ' + v

function check(doc) {
  let left = doc?.fieldVersion === 1 ? 240000 : 60000
  function visit(v, depth) {
    if (depth > maxDepth || --left < 0) throw Error('Lucid S-expression complexity limit exceeded')
    if (v === null || typeof v === 'string' || typeof v === 'boolean' || Number.isFinite(v)) return
    if (!Array.isArray(v) && !(record(v) && [Object.prototype, null].includes(Object.getPrototypeOf(v))))
      throw Error('Expected a finite JSON value')
    for (const [k, x] of Object.entries(v)) {
      if (forbidden.has(k)) throw Error('Invalid Lucid key ' + k)
      visit(x, depth + 1)
    }
  }
  visit(doc, 0)
  if (!isNode(doc?.root)) throw Error('Expected a Lucid scene with a root node')
}

// Generate short single-line forms where possible. Larger records, including
// arrays of bodies, are indented so adjusting one value produces a small diff.
function form(head, args, i, open = '(', close = ')') {
  if (!args.length) return open + head + close
  const prefix = open + head
  const line = prefix + (head ? ' ' : '') + args.join(' ') + close
  if (line.length + i * 2 <= 110 && !line.includes('\n')) return line
  const gap = '\n' + indent(i + 1)
  return prefix + gap + args.join(gap) + close
}

function fields(obj, i, param = false) {
  return Object.entries(obj).map(([k, x]) => {
    const v = param && k === 'type' && typeof x === 'string' && bare(x) ? x : value(x, i + 1)
    return item(param && k === 'description' ? 'desc' : k, v)
  })
}

function value(x, i) {
  if (x === null) return 'nil'
  if (Object.is(x, -0)) return '-0'
  if (typeof x !== 'object') return JSON.stringify(x)
  if (Array.isArray(x))
    return form(
      '',
      x.map((v) => value(v, i + 1)),
      i,
      '[',
      ']',
    )
  const n = Object.keys(x).length
  if (n === 1 && typeof x.var === 'string' && symbol.test(x.var)) return '$' + x.var
  if (n === 2 && typeof x.expr === 'string' && x.expr !== 'map' && bare(x.expr) && Array.isArray(x.args))
    return form(
      x.expr,
      x.args.map((v) => value(v, i + 1)),
      i,
    )
  return form('map', fields(x, i), i)
}

// Keywords whose meaning depends on the containing form. Keep explicit
// :params / :transform records for empty groups and conflicting field names.
function nodeKey(type, k) {
  if (k === 'params' || k === 'transform') return [null, k]
  if (k.startsWith('node.')) return [null, k.slice(5)]
  if (type === 'round' && k === 'radius') return [null, 'r']
  if (type === 'displace' && k === 'freq') return [null, 'scale']
  if (type === 'displace' && k === 'strength') return [null, 'amount']
  if (transformKeys.has(k))
    return ['transform', k === 'rotate-q' ? 'rotateQ' : k === 'rotate-axis' ? 'rotateAxis' : k]
  if (direct.has(k)) return [null, k]
  return ['params', k]
}

function transformPairs(tr, i) {
  const pairs = []
  for (let [k, v] of Object.entries(tr)) {
    if (k === 'rotateAxis') {
      if (!record(v) || Object.keys(v).length !== 2 || !('axis' in v) || !('angle' in v)) return null
      k = 'rotate-axis'
      v = [v.axis, v.angle]
    } else if (k === 'rotateQ') k = 'rotate-q'
    else if (!transformKeys.has(k) || k.startsWith('rotate-')) return null
    pairs.push(item(k, value(v, i)))
  }
  return pairs.length ? pairs : null
}

function node(x, i) {
  if (!isNode(x)) throw Error('Expected a Lucid node')
  const args = [],
    kids = []
  if (x.type === 'ref' && typeof x.id === 'string') args.push(JSON.stringify(x.id))
  for (const [k, v] of Object.entries(x)) {
    if (k === 'type' || (x.type === 'ref' && k === 'id' && typeof v === 'string')) continue
    if (
      k === 'params' &&
      record(v) &&
      Object.keys(v).length &&
      Object.keys(v).every((f) => nodeKey(x.type, f)[0] === 'params')
    ) {
      args.push(...fields(v, i))
    } else if (k === 'transform' && record(v)) {
      args.push(...(transformPairs(v, i + 1) ?? [item(k, value(v, i + 1))]))
    } else if (k === 'children' && branches.has(x.type) && Array.isArray(v) && v.length) {
      for (const child of v) kids.push(node(child, i + 1))
    } else if (k === 'child' && modifiers.has(x.type) && isNode(v)) kids.push(node(v, i + 1))
    else if (x.type === 'select' && ['a', 'b'].includes(k) && isNode(x.a) && isNode(x.b)) {
      if (k === 'a') kids.push(node(x.a, i + 1), node(x.b, i + 1))
    } else {
      let key = k
      if (x.type === 'displace' && k === 'scale') key = 'freq'
      else if (x.type === 'round' && k === 'r') key = 'radius'
      else if (!direct.has(k) && !['transform', 'params'].includes(k)) key = 'node.' + k
      args.push(item(key, value(v, i + 1)))
    }
  }
  return form(name(x.type), [...args, ...kids], i)
}

export function sceneToSexpr(doc) {
  check(doc)
  const title = typeof doc.title === 'string'
  const items = []
  for (const [k, v] of Object.entries(doc)) {
    if (k === 'title' && title) continue
    if (k === 'root') items.push(form('root', [node(v, 2)], 1))
    else if (k === 'params' && record(v)) {
      const args = Object.entries(v).map(([n, p]) => {
        if (!record(p) || 'desc' in p) return form(name(n), [value(p, 3)], 2)
        return form(name(n), fields(p, 2, true), 2)
      })
      items.push(form(k, args, 1))
    } else if (k === 'defs' && record(v)) {
      const args = Object.entries(v).map(([id, n]) => form(name(id), [node(n, 3)], 2))
      items.push(form(k, args, 1))
    } else if (['camera', 'rig', 'physics'].includes(k) && record(v))
      items.push(form(k, fields(v, 1), 1))
    else items.push(item(k, value(v, 1)))
  }
  const text =
    '(scene' + (title ? ' ' + JSON.stringify(doc.title) : '') + '\n  ' + items.join('\n  ') + ')'
  if (text.length > limit) throw Error('Lucid S-expression size limit exceeded')
  return text
}

export function sexprToScene(text) {
  return parseScene(text)
}

// Map numeric literals in canonical Lucid text to the authored JSON leaves.
// Preserve token order even when, for example, a :rotate-axis shorthand
// becomes a record, or a node prints its child after its numeric properties.
export function sexprNumberLocations(text) {
  const tokens = new Map()
  const doc = parseScene(text, tokens)
  return { doc, tokens: tokens.values() }
}

// Single-pass reader. Preserve distinctions between strings and symbols,
// lists and vectors. Only the legacy node fallback admits raw JSON.
function parseScene(text, tokens) {
  if (typeof text !== 'string' || text.length > limit)
    throw Error('Expected Lucid text of at most 2 MiB')
  let i = 0,
    depth = 0,
    budget = 360000
  function fail(msg) {
    const lines = text.slice(0, i).split('\n')
    throw new SyntaxError(
      'Lucid S-expression at ' + lines.length + ':' + (lines.at(-1).length + 1) + ' — ' + msg,
    )
  }
  function peek() {
    while (i < text.length) {
      if (/\s/.test(text[i])) i++
      else if (text[i] === ';') {
        const e = text.indexOf('\n', i)
        i = e < 0 ? text.length : e + 1
      } else break
    }
    return text[i]
  }
  function take(c) {
    if (peek() !== c) fail('Expected ' + c)
    i++
    if (c === '(' || c === '[') {
      if (++depth > maxDepth) fail('Nesting limit exceeded')
    } else if (c === ')' || c === ']') depth--
  }
  function charge() {
    if (--budget < 0) fail('Token limit exceeded')
  }
  function str() {
    const start = i++
    while (i < text.length) {
      const c = text[i++]
      if (c === '\\') i++
      else if (c === '"') {
        try {
          return JSON.parse(text.slice(start, i))
        } catch {
          fail('Invalid string escape')
        }
      }
    }
    fail('Unterminated string')
  }
  function word() {
    peek()
    charge()
    const start = i
    while (i < text.length && !/[\s()\[\]{}"$:;,]/.test(text[i])) i++
    if (i === start) fail('Expected a symbol')
    return text.slice(start, i)
  }
  function key() {
    const k = peek() === '"' ? str() : word()
    if (forbidden.has(k)) fail('Invalid Lucid key ' + k)
    return k
  }
  function put(obj, k, v) {
    if (forbidden.has(k)) fail('Invalid Lucid key ' + k)
    if (Object.hasOwn(obj, k)) fail('Duplicate field ' + k)
    obj[k] = v
  }
  function read() {
    charge()
    const c = peek()
    if (c === '"') return str()
    if (c === '$') {
      i++
      return { var: key() }
    }
    if (c === '[') {
      take('[')
      const a = []
      while (peek() !== ']') a.push(read())
      take(']')
      return a
    }
    if (c === '(') {
      take('(')
      const op = key()
      let x
      if (op === 'map') x = properties()
      else {
        const args = []
        while (peek() !== ')') args.push(read())
        x = { expr: op, args }
      }
      take(')')
      return x
    }
    const token = word()
    if (literal.has(token)) return literal.get(token)
    if (numeric.test(token)) {
      const v = Number(token)
      if (!Number.isFinite(v)) fail('Non-finite number')
      if (tokens) {
        // A unique marker keeps equal values distinct through normalization.
        const id = Symbol()
        tokens.set(id, { start: i - token.length, end: i, value: v })
        return id
      }
      return v
    }
    if (!symbol.test(token) || ['NaN', 'Infinity'].includes(token)) fail('Invalid atom ' + token)
    return token
  }
  function properties(param = false) {
    const obj = {}
    while (peek() === ':') {
      take(':')
      const k = key()
      put(obj, param && k === 'desc' ? 'description' : k, read())
    }
    return obj
  }
  function legacy(type) {
    const start = i
    let n = 0
    while (i < text.length) {
      const c = text[i]
      if (c === '"') {
        str()
        continue
      }
      i++
      if (c === '{' || c === '[') {
        if (++n + depth > maxDepth) fail('Legacy JSON nesting limit exceeded')
      }
      if ((c === '}' || c === ']') && --n === 0) {
        let obj
        try {
          obj = JSON.parse(text.slice(start, i))
        } catch {
          fail('Invalid legacy JSON')
        }
        if (obj.type !== type) fail('Legacy JSON node type mismatch')
        return obj
      }
    }
    fail('Unterminated legacy JSON')
  }
  function readNode() {
    take('(')
    const type = key()
    if (peek() === '{') {
      const obj = legacy(type)
      take(')')
      return obj
    }
    const n = { type }
    if (type === 'ref' && peek() !== ':' && peek() !== ')') n.id = key()
    const children = []
    while (peek() !== ')') {
      if (peek() === '(') {
        children.push(readNode())
        continue
      }
      take(':')
      const k = key()
      const [container, field] = nodeKey(type, k)
      let v = read()
      if (k === 'rotate-axis') {
        if (!Array.isArray(v) || !(v.length === 4 || v.length === 2))
          fail('Expected [axis angle] or [x y z angle]')
        v = { axis: v.length === 2 ? v[0] : v.slice(0, 3), angle: v.at(-1) }
      }
      if (container) {
        if (!Object.hasOwn(n, container)) n[container] = {}
        if (!record(n[container])) fail('Expected ' + container + ' record')
        put(n[container], field, v)
      } else put(n, field, v)
    }
    take(')')
    if (branches.has(type)) {
      if (children.length) put(n, 'children', children)
    } else if (type === 'select' && children.length === 2) {
      put(n, 'a', children[0])
      put(n, 'b', children[1])
    } else if (modifiers.has(type) && children.length === 1) put(n, 'child', children[0])
    else if (children.length) fail('Unexpected child count for ' + type)
    return n
  }
  function namedEntries(kind) {
    const obj = {}
    while (peek() === '(') {
      take('(')
      const k = key()
      if (kind === 'defs') put(obj, k, readNode())
      else put(obj, k, peek() === ':' || peek() === ')' ? properties(true) : read())
      take(')')
    }
    return obj
  }
  take('(')
  if (word() !== 'scene') fail('Expected (scene ...)')
  const doc = {}
  if (peek() === '"') doc.title = str()
  while (peek() !== ')') {
    if (peek() === ':') {
      take(':')
      put(doc, key(), read())
    } else {
      take('(')
      const k = key()
      if (k === 'root') put(doc, k, readNode())
      else if (k === 'params' || k === 'defs') put(doc, k, namedEntries(k))
      else if (['rig', 'physics', 'camera'].includes(k)) put(doc, k, properties())
      else fail('Unknown scene section ' + k)
      take(')')
    }
  }
  take(')')
  if (peek() !== undefined) fail('Trailing input after scene')
  if (tokens) {
    function resolve(node, pointer) {
      if (typeof node === 'symbol') {
        const token = tokens.get(node)
        token.pointer = pointer
        return token.value
      }
      if (node && typeof node === 'object') {
        for (const key of Object.keys(node)) {
          const part = key.replaceAll('~', '~0').replaceAll('/', '~1')
          node[key] = resolve(node[key], pointer + '/' + part)
        }
      }
      return node
    }
    resolve(doc, '')
  }
  check(doc)
  return doc
}
