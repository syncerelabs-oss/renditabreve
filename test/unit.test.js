const assert = require('assert');
const _toHost = (v) => {
  if (v === null || typeof v !== "object") return v;
  if (Array.isArray(v) || Object.prototype.toString.call(v) === "[object Array]") return Array.from(v, _toHost);
  if (Object.prototype.toString.call(v) === "[object Date]") return new Date(v.getTime());
  const o = {}; for (const k of Object.keys(v)) o[k] = _toHost(v[k]); return o;
};
const _dse = (a, b, m) => assert.deepStrictEqual(_toHost(a), _toHost(b), m);
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const lastIife = src.lastIndexOf('})();');
assert(lastIife !== -1, 'Expected IIFE ending in app.js');
const instrumented = src.slice(0, lastIife) +
  '\nglobalThis.__RB = { parseNum, detectSep, parseCsvText, autoMap, normMonth, csvCell, reconcileRows, ALIASES };\n})();';

function makeMockEl() {
  const el = {
    value: '0', checked: false, innerHTML: '', textContent: '', style: {}, dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener() {}, click() {}, focus() {},
    querySelectorAll() { return []; }, querySelector() { return el; }
  };
  return el;
}
const els = new Map();
const mockDoc = {
  getElementById(id) { if (!els.has(id)) els.set(id, makeMockEl()); return els.get(id); },
  querySelectorAll() { return []; },
  querySelector() { return makeMockEl(); },
  createElement() { return makeMockEl(); },
  addEventListener() {}
};
const ctx = vm.createContext({
  document: mockDoc, window: { addEventListener() {}, print() {} },
  URL: { createObjectURL() { return 'blob:test'; }, revokeObjectURL() {} },
  Blob: function Blob(parts) { this.parts = parts; },
  console, setTimeout() {}, Intl, Math, Number, String, Object, Array, Set, Map, RegExp, Date, parseFloat, parseInt
});
vm.runInContext(instrumented, ctx);
const rb = ctx.__RB;
assert(rb && typeof rb.parseNum === 'function', 'Failed to expose helpers');

// parseNum
assert.strictEqual(rb.parseNum('633,00 €'), 633);
assert.strictEqual(rb.parseNum('1.234,56 EUR'), 1234.56);
assert.strictEqual(rb.parseNum('1,234.56'), 1234.56);
assert.strictEqual(rb.parseNum('1,200'), 1200);
assert.strictEqual(rb.parseNum('1,200,000'), 1200000);
assert.strictEqual(rb.parseNum('1.200.000'), 1200000);
assert.strictEqual(rb.parseNum('-94,95'), -94.95);
assert.strictEqual(rb.parseNum(''), 0);
assert.strictEqual(rb.parseNum('-'), 0);

// detectSep & parseCsvText
assert.strictEqual(rb.detectSep('a;b;c'), ';');
assert.strictEqual(rb.detectSep('"a;b",c,d'), ',');
assert.strictEqual(rb.detectSep('a\tb\tc'), '\t');
const parsed = rb.parseCsvText('\uFEFFA;B\r\n"1;2";"x""y"\r\n');
_dse(parsed, { headers: ['A', 'B'], rows: [['1;2', 'x"y']], sep: ';' });

// autoMap collision-free checks
for (const headers of [
  ['Codice di conferma', 'Data di inizio', 'Alloggio', 'Ospite', 'Notti', 'Guadagni lordi', 'Costi del servizio', 'Tasse ritenute', 'Tassa di soggiorno', 'Pagato', 'Stato'],
  ['Numero prenotazione', 'Check-in', 'Struttura', 'Nome ospite', 'Notti', 'Importo', 'Commissione', 'Importo netto', 'Tassa di soggiorno', 'Stato']
]) {
  const m = rb.autoMap(headers);
  const assigned = Object.values(m).filter(i => i >= 0);
  assert.strictEqual(new Set(assigned).size, assigned.length, 'Duplicate column mapping: ' + JSON.stringify(m));
  assert(assigned.length >= 6, 'Expected >=6 mapped fields, got ' + assigned.length);
}

// normMonth (ISO, IT DD/MM/YYYY, US MM/DD/YYYY)
assert.strictEqual(rb.normMonth('2026-08-14'), '2026-08');
assert.strictEqual(rb.normMonth('14/08/2026'), '2026-08');
assert.strictEqual(rb.normMonth('08/14/2026'), '2026-08');
assert.strictEqual(rb.normMonth(''), 'Altro');

// csvCell formula-injection neutralization
assert.strictEqual(rb.csvCell('=SUM(A1:A2)'), '"\'=SUM(A1:A2)"');
assert.strictEqual(rb.csvCell(' =HYPERLINK("x")'), '"\' =HYPERLINK(""x"")"');
assert.strictEqual(rb.csvCell('+cmd|calc'), '"\'+cmd|calc"');
assert.strictEqual(rb.csvCell('-1+1'), '"\'-1+1"');
assert.strictEqual(rb.csvCell('@SUM(1)'), '"\'@SUM(1)"');
assert.strictEqual(rb.csvCell('\t=1+1'), '"\'\t=1+1"');
assert.strictEqual(rb.csvCell(-94.95), '"-94.95"');
assert.strictEqual(rb.csvCell('-94,95'), '"-94,95"');
assert.strictEqual(rb.csvCell('-1.234,50'), '"-1.234,50"');
assert.strictEqual(rb.csvCell('Mario Rossi'), '"Mario Rossi"');

console.log('ALL UNIT TESTS PASSED');
