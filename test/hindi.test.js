// Hindi as a browser's speech recognition writes it: Devanagari, sometimes with nukta letters.
const test = require('node:test');
const assert = require('node:assert');
const X = require('../public/extract.js');
const F = require('../public/fir.js');

// letters such as ड़ and फ़ can arrive composed or as two characters
const both = (t) => [t.normalize('NFC'), t.normalize('NFD')];
const values = (t, targeted) => {
  const out = {};
  for (const [k, v] of Object.entries(X.extract(t, targeted ? { targeted } : {}))) out[k] = v.value.normalize('NFC');
  return out;
};
const same = (actual, expected) => assert.strictEqual(String(actual).normalize('NFC'), expected.normalize('NFC'));

test('a Hindi opening statement is sorted into details', () => {
  both('कल रात मेरा फ़ोन छीन लिया गया, बस स्टैंड के पास। दो लड़के बाइक पर थे।').forEach((t) => {
    const f = values(t);
    assert.strictEqual(f.incident, 'Snatching');
    same(f.when, 'कल रात');
    same(f.where, 'बस स्टैंड के पास');
    same(f.suspects, 'दो लड़के');
    same(f.vehicle, 'बाइक');
    assert.strictEqual(f.lost, 'phone');
  });
});

test('Hindi descriptions of people, vehicles and property are understood', () => {
  const f = values('तीन आदमी लाल शर्ट और हेलमेट पहने काली मोटरसाइकिल पर आए और मेरी सोने की चेन और पर्स ले गए');
  same(f.suspects, 'तीन आदमी; लाल शर्ट; हेलमेट');
  same(f.vehicle, 'काली मोटरसाइकिल');
  assert.match(f.lost, /wallet/);
  assert.match(f.lost, /gold chain/);
  assert.strictEqual(values('मेरी बाइक चोरी हो गई').lost, 'bike');
  assert.strictEqual(values('घड़ी, लैपटॉप और चाबी चोरी हुई').lost, 'laptop, watch, keys');
});

test('words inside other words are not mistaken for things', () => {
  assert.strictEqual(values('सरकार से मदद चाहिए').vehicle, undefined);
  assert.strictEqual(values('मेरा फ़ोन नंबर 98765 43210 है').lost, undefined);
  assert.strictEqual(values('वह बटुआ नहीं था, बैग था').lost, 'bag');
});

test('answers to the personal questions are kept without the lead-in', () => {
  same(values('मेरा नाम रमेश कुमार है।', 'complainant').complainant, 'रमेश कुमार');
  same(values('मेरे पिता का नाम सुरेश कुमार है।', 'relative').relative, 'सुरेश कुमार');
  same(values('मेरे पति का नाम रवि राव है', 'relative').relative, 'रवि राव');
  same(values('मैं करोल बाग में रहता हूँ।', 'address').address, 'करोल बाग');
  same(values('मेरा पता 12 पार्क स्ट्रीट, करोल बाग है।').address, '12 पार्क स्ट्रीट, करोल बाग');
  same(X.fallback('address', 'करोल बाग, गली नंबर 4').value, 'करोल बाग, गली नंबर 4');
  assert.strictEqual(values('मेरा नंबर ९८७६५ ४३२१० है।', 'contact').contact, '9876543210');
  assert.strictEqual(X.isSkip('पता नहीं', 'relative'), true);
});

test('Hindi witnesses and agreement are understood', () => {
  same(values('एक चाय वाले ने देखा।').witnesses, 'एक चाय वाले ने देखा।');
  ['हाँ।', 'जी हाँ', 'हाँ यह सही है', 'हांजी बिल्कुल सही', 'ठीक है'].forEach((t) => assert.strictEqual(X.classifyReply(t).yes, true, t));
  ['यह सही नहीं है', 'नहीं', 'गलत है'].forEach((t) => assert.strictEqual(X.classifyReply(t).yes, false, t));
  const reply = X.classifyReply('हाँ, लेकिन वह काली बाइक थी।');
  assert.strictEqual(reply.yes, false);
  same(values(reply.correction).vehicle, 'काली बाइक');
});

test('details are shown and read back in Hindi', () => {
  same(X.localize('incident', 'Snatching'), 'छीनाझपटी');
  same(X.localize('lost', 'phone, gold chain, amount ₹5,000'), 'फ़ोन, सोने की चेन, रकम ₹5,000');
  same(X.localize('witnesses', 'None reported'), 'किसी ने नहीं देखा');
  same(X.localize('when', 'कल, time not known'), 'कल, समय पता नहीं');
  same(X.localize('where', 'बस स्टैंड के पास'), 'बस स्टैंड के पास');
  X.FIELD_ORDER.forEach((k) => assert.match(X.HINDI_LABELS[k], /[ऀ-ॿ]/, k));
});

test('a Hindi date and time can be offered to the officer', () => {
  const received = new Date(2026, 10, 30, 14, 5);
  const at = (t) => F.suggestWhen(t, received);
  both('कल रात, साढ़े नौ बजे').forEach((t) => assert.deepStrictEqual(at(t), { date: '2026-11-29', time: '21:30' }));
  assert.deepStrictEqual(at('आज सुबह दस बजे'), { date: '2026-11-30', time: '10:00' });
  assert.deepStrictEqual(at('परसों शाम पौने सात बजे'), { date: '2026-11-28', time: '18:45' });
  assert.deepStrictEqual(at('कल दोपहर ढाई बजे'), { date: '2026-11-29', time: '14:30' });
  assert.deepStrictEqual(at('रात ९ बजे'), { date: '', time: '21:00' });
  assert.deepStrictEqual(at('3 दिन पहले'), { date: '2026-11-27', time: '' });
  assert.deepStrictEqual(at('कल नौ बजे'), { date: '2026-11-29', time: '' });
});

test('Hindi suspect details and property reach the FIR draft', () => {
  const s = F.suspectFeatures('दो लड़के; लाल शर्ट; हेलमेट; लंबा');
  same(s.sex, 'Male');
  same(s.count, 'दो');
  same(s.dress, 'लाल शर्ट, हेलमेट');
  same(s.build, 'लंबा');
  const cash = F.properties('cash, amount ₹500', '', 'मेरे पैसे चोरी हुए, 500 रुपये');
  assert.strictEqual(cash.rows[0].value, '500');
});
