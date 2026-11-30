const test = require('node:test');
const assert = require('node:assert');
const F = require('../public/fir.js');
const X = require('../public/extract.js');

const received = new Date(2026, 10, 30, 14, 5); // 30 November 2026, 14:05
const at = (t) => F.suggestWhen(t, received);

test('spoken days become dates counted from when the report was received', () => {
  assert.strictEqual(at('yesterday, seven pm').date, '2026-11-29');
  assert.strictEqual(at('last night').date, '2026-11-29');
  assert.strictEqual(at('today morning').date, '2026-11-30');
  assert.strictEqual(at('3 days ago').date, '2026-11-27');
  assert.strictEqual(at('day before yesterday').date, '2026-11-28');
  assert.strictEqual(at('on 12th March').date, '2026-03-12');
  assert.strictEqual(at('25 December').date, '2025-12-25');
  assert.strictEqual(at('31 February').date, '');
  assert.strictEqual(at('around six').date, '');
});

test('a time is suggested only when morning or evening is clear', () => {
  assert.strictEqual(at('yesterday, seven pm').time, '19:00');
  assert.strictEqual(at('around 6 pm').time, '18:00');
  assert.strictEqual(at('at 6:30 a.m.').time, '06:30');
  assert.strictEqual(at('last night, around nine thirty').time, '21:30');
  assert.strictEqual(at('two at night').time, '02:00');
  assert.strictEqual(at('12 at night').time, '00:00');
  assert.strictEqual(at('half past nine in the morning').time, '09:30');
  assert.strictEqual(at('quarter to ten pm').time, '21:45');
  assert.strictEqual(at('18:20').time, '18:20');
  assert.strictEqual(at('around six').time, '');
  assert.strictEqual(at('3 days ago').time, '');
});

test('lost items become property rows', () => {
  const p = F.properties('phone, gold chain, jewellery, bike', 'black bike', '');
  assert.deepStrictEqual(p.rows.map((r) => r.type), ['Mobile phone', 'Chain or necklace', 'Motorcycle']);
  assert.strictEqual(p.rows[2].description, 'black bike');
  assert.deepStrictEqual(F.properties('', 'bike', '').rows, []); // the suspects' vehicle is not lost property
  assert.deepStrictEqual(F.properties('Not provided', '', '').rows, []);
});

test('an amount is cash only when the person spoke of cash or money', () => {
  const cash = F.properties('wallet, cash, amount ₹5,000', '', 'my wallet had cash');
  assert.strictEqual(cash.rows.find((r) => r.type === 'Cash').value, '5000');
  const worth = F.properties('phone, cash, amount ₹20000', '', 'my phone worth 20000 rupees');
  assert.deepStrictEqual(worth.rows.map((r) => r.type), ['Mobile phone']);
  assert.strictEqual(worth.note, 'Amount mentioned: Rs 20000');
});

test('suspect details are read from what was described', () => {
  const s = F.suspectFeatures('two men; red shirt; helmet; tall; beard');
  assert.deepStrictEqual([s.count, s.sex, s.build, s.hair, s.dress], ['two', 'Male', 'tall', 'beard', 'red shirt, helmet']);
  assert.strictEqual(F.suspectFeatures('Not provided'), null);
  assert.strictEqual(F.suspectFeatures('someone').hasFeature, false);
});

test('the statement keeps own words and drops button presses and bare yes', () => {
  const said = F.statement([
    { text: 'My phone was stolen' }, { text: 'Button pressed: I do not know' },
    { text: 'Yes, but it was a black bike.' }, { text: 'Yes.' }
  ]);
  assert.deepStrictEqual(said, ['My phone was stolen', 'Yes, but it was a black bike.']);
});

test('the draft is always marked, and never carries an FIR number or a chosen action', () => {
  const html = F.render({ fields: {}, utterances: [], receivedAt: received, entry: {}, reviewed: null });
  assert.match(html, /Draft\. Not registered\. Demo\./);
  assert.match(html, /class="watermark"/);
  assert.match(html, /Under Section 173 B\.N\.S\.S\./);
  assert.match(html, /FIR No\.:<\/b> <span class="later">given on registration/);
  assert.ok(!html.includes('&#9746;'), 'no action may be pre-selected');
  assert.ok(!html.includes('class="stamp"'));
  for (let n = 1; n <= 15; n++) assert.ok(html.includes('<td class="no">' + n + '.</td>'), 'item ' + n);
});

test('captured and typed details appear in the draft, escaped', () => {
  const fields = {
    complainant: { value: '<b>Asha</b>', status: 'ok' }, where: { value: 'near City Mall', status: 'check' },
    lost: { value: 'phone', status: 'ok' }
  };
  const html = F.render({
    fields, utterances: [{ text: 'My phone was <stolen>' }], receivedAt: received,
    entry: { station: 'Demo Station', section1: '304', dateFrom: '2026-11-29', action: 'registered', 'value:Mobile phone': '15000' },
    reviewed: { name: 'SI Demo', time: 'now' }
  });
  assert.ok(html.includes('&lt;b&gt;Asha&lt;/b&gt;'));
  assert.ok(html.includes('My phone was &lt;stolen&gt;'));
  assert.match(html, /near City Mall<\/span> <span class="flag">\(not confirmed\)/);
  assert.match(html, /Sunday/);
  assert.match(html, /29\/11\/2026/);
  assert.match(html, /Rs 15,000/);
  assert.strictEqual((html.match(/&#9746;/g) || []).length, 1);
  assert.match(html, /Draft reviewed by SI Demo/);
});

test('missing officer entries are listed, and the file name is safe', () => {
  assert.strictEqual(F.missing({}).length, 6);
  assert.deepStrictEqual(F.missing({ district: 'a', station: 'b', officerName: 'c', section1: 'd', dateFrom: 'e' }), [{ key: 'action', label: 'Action taken' }]);
  assert.strictEqual(F.fileName('Asha Rao / test', received), 'FIR-draft-Asha-Rao-test-2026-11-30');
  assert.strictEqual(F.fileName('', received), 'FIR-draft-2026-11-30');
});

test('father or husband name and address are asked for and kept', () => {
  assert.deepStrictEqual(X.requiredKeys({ incident: { value: 'Theft' } }).slice(-2), ['relative', 'address']);
  assert.strictEqual(X.fallback('relative', "My father's name is Suresh Kumar.").value, 'Suresh Kumar');
  assert.strictEqual(X.fallback('address', 'I live at 12 Park Street, Karol Bagh.').value, '12 Park Street, Karol Bagh');
  const f = X.extract('my address is 12 Park Street, Karol Bagh.');
  assert.strictEqual(f.address.value, '12 Park Street, Karol Bagh');
  assert.strictEqual(X.extract('I live at 12 Park Street').where, undefined);
  assert.strictEqual(X.extract("my husband's name is Ravi Rao").relative.value, 'Ravi Rao');
  assert.strictEqual(X.isSkip('No.', 'relative'), true);
  assert.strictEqual(X.isSkip('no', 'address'), true);
});
