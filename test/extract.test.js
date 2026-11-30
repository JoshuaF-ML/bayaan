const test = require('node:test');
const assert = require('node:assert');
const X = require('../public/extract.js');

test('Hinglish snatching sentence is sorted into fields', () => {
  const f = X.extract('Kal raat mera phone snatch ho gaya, bus stand ke paas, do ladke bike pe the.');
  assert.strictEqual(f.incident.value, 'Snatching');
  assert.strictEqual(f.when.parts.day, 'Kal raat');
  assert.strictEqual(f.where.value, 'bus stand ke paas');
  assert.strictEqual(f.suspects.value, 'do ladke');
  assert.strictEqual(f.vehicle.value, 'bike');
  assert.strictEqual(f.lost.value, 'phone');
});

test('a bare time answer is accepted only when the app asked for it', () => {
  assert.strictEqual(X.extract('Around nine thirty.', { targeted: 'when' }).when.parts.time, 'Around nine thirty');
  assert.strictEqual(X.extract('two boys came').when, undefined);
});

test('"bus stand" is a place, not a vehicle', () => {
  assert.strictEqual(X.extract('I was at the bus stand').vehicle, undefined);
});

test('names are only taken when the person says them', () => {
  assert.strictEqual(X.extract('My name is Ramesh Kumar.').complainant.value, 'Ramesh Kumar');
  assert.strictEqual(X.extract('I am going to the market').complainant, undefined);
});

test('a spoken correction changes only what it mentions', () => {
  const f = X.extract('it was a black bike.');
  assert.deepStrictEqual(Object.keys(f), ['vehicle']);
  assert.strictEqual(f.vehicle.value, 'black bike');
});

test('English theft sentence with clothes, amount and time', () => {
  const f = X.extract('My wallet was stolen yesterday at the railway station, around 6 pm, about Rs 5000 cash. Three men in a red shirt, one wearing a helmet.');
  assert.strictEqual(f.incident.value, 'Theft');
  assert.strictEqual(f.when.parts.time, 'around 6 pm');
  assert.strictEqual(f.where.value, 'at the railway station');
  assert.match(f.lost.value, /wallet/);
  assert.match(f.lost.value, /5000/);
  assert.match(f.suspects.value, /red shirt/);
});

test('Hindi (Devanagari) keywords are understood', () => {
  const f = X.extract('मेरा फोन छीन लिया गया');
  assert.strictEqual(f.incident.value, 'Snatching');
  assert.strictEqual(f.lost.value, 'phone');
});

test('nothing is invented when nothing is said', () => {
  assert.deepStrictEqual(X.extract('hello there'), {});
  assert.deepStrictEqual(X.extract(''), {});
});

test('fallback keeps the answer exactly as spoken', () => {
  assert.strictEqual(X.fallback('where', 'Near the old temple.').value, 'Near the old temple');
});

test('required fields depend on the kind of incident', () => {
  assert.deepStrictEqual(X.requiredKeys({ incident: { value: 'Snatching' } }),
    ['when', 'where', 'suspects', 'lost', 'witnesses', 'complainant', 'contact', 'relative', 'address']);
  assert.deepStrictEqual(X.requiredKeys({ incident: { value: 'Missing person' } }),
    ['when', 'where', 'witnesses', 'complainant', 'contact', 'relative', 'address']);
  assert.strictEqual(X.requiredKeys({})[0], 'incident');
});

test('a day with no time is still missing the time', () => {
  const fields = { incident: { value: 'Snatching' }, when: { parts: { day: 'Kal raat' }, value: 'Kal raat' } };
  assert.ok(X.missingKeys(fields).includes('when'));
});

test('replies to the read-back are classified', () => {
  assert.deepStrictEqual(X.classifyReply('Yes.'), { yes: true, correction: '' });
  assert.deepStrictEqual(X.classifyReply('Yes, but it was a black bike.'), { yes: false, correction: 'it was a black bike.' });
  assert.strictEqual(X.classifyReply('No, the time was ten').correction, 'the time was ten');
  assert.strictEqual(X.classifyReply('haan').yes, true);
  assert.strictEqual(X.classifyReply('हाँ').yes, true);
});

test('"I do not know" is recognised so the app can move on', () => {
  assert.ok(X.isSkip('pata nahi'));
  assert.ok(X.isSkip("I don't know"));
  assert.ok(!X.isSkip('near the temple'));
});

test('a place stops before a time or date word', () => {
  assert.strictEqual(X.extract('it happened at the railway station around 6 pm').where.value, 'at the railway station');
});

test('a spoken correction can carry a word time with am or pm', () => {
  assert.strictEqual(X.extract('the time was seven pm').when.parts.time, 'seven pm');
  assert.strictEqual(X.extract('two boys came').when, undefined);
});

test('a Hinglish place does not swallow the time word before it', () => {
  const f = X.extract('Mera wallet chori ho gaya kal shaam railway station ke paas, teen ladke the.');
  assert.strictEqual(f.where.value, 'railway station ke paas');
  assert.strictEqual(f.suspects.value, 'teen ladke');
});

test('only a bare agreement counts as yes', () => {
  [
    'yes yes', 'Yes, that is correct.', "Yes, that's right", 'ok', "It's correct", 'All correct',
    'Everything is correct, thank you', 'Yeah that sounds right', 'Yes please','haan ji sahi hai', 'bilkul sahi', 'theek hai',
    'हां, सही है', 'सब सही है', 'हाँ बिल्कुल'
  ].forEach((t) => assert.deepStrictEqual(X.classifyReply(t), { yes: true, correction: '' }, t));
});

test('a reply that says more than yes is never taken as agreement', () => {
  [
    'Yes it is wrong', 'Right side of the road, not left', 'That is not correct', 'It is not right',
    'No problem, everything is correct', 'sahi nahi hai', 'सही नहीं है', 'yes but', 'ஆம்', 'that is', '', '...'
  ].forEach((t) => assert.strictEqual(X.classifyReply(t).yes, false, t));
});

test('a correction after yes is kept', () => {
  assert.deepStrictEqual(X.classifyReply('Yes, the time was ten pm'), { yes: false, correction: 'the time was ten pm' });
  assert.deepStrictEqual(X.classifyReply('haan ji, bike kaali thi'), { yes: false, correction: 'bike kaali thi' });
  assert.deepStrictEqual(X.classifyReply('हाँ, काली बाइक थी'), { yes: false, correction: 'काली बाइक थी' });
  assert.deepStrictEqual(X.classifyReply('yes but'), { yes: false, correction: '' });
  assert.strictEqual(
    X.classifyReply('Right side of the road, not left').correction, 'Right side of the road, not left');
  assert.strictEqual(
    X.classifyReply('Yes the time was ten but the place is wrong').correction, 'the time was ten but the place is wrong');
});

const where = (t) => { const f = X.extract(t); return f.where ? f.where.value : null; };
const when = (t, targeted) => { const f = X.extract(t, targeted ? { targeted: 'when' } : {}); return f.when ? f.when.value : null; };

test('the place is found even when a time comes first', () => {
  assert.strictEqual(where('my phone was stolen at 6 pm near City Mall'), 'near City Mall');
  assert.strictEqual(where('I was at the market at 5 pm, near Gate 2'), 'near Gate 2');
  assert.strictEqual(where('at night two men came to me at the bus stop'), 'at the bus stop');
});

test('numbers that belong to a place are kept', () => {
  assert.strictEqual(where('It was near Sector 21'), 'near Sector 21');
  assert.strictEqual(where('outside Metro Gate No 3 yesterday'), 'outside Metro Gate No 3');
  assert.strictEqual(where('near 2nd Cross Road'), 'near 2nd Cross Road');
  assert.strictEqual(where('near the temple 2 boys stopped me'), 'near the temple');
});

test('a place does not run into the next phrase', () => {
  assert.strictEqual(where('I was at the market at that time'), 'at the market');
  assert.strictEqual(where('It was near the temple. Suddenly a man came'), 'near the temple');
});

test('people, times and body parts are not places', () => {
  [
    'They looked at me and ran', 'at first I did not notice', 'at night two men came', 'at one point they came',
    'at 6 pm', 'at around 6', 'he came near me', 'they ran at us', 'he pointed a knife at my neck',
    'at that time I was alone', 'he shouted at the boy', 'I got a call at 3 and they asked for my OTP'
  ].forEach((t) => assert.strictEqual(where(t), null, t));
});

test('a Hindi or Hinglish place is found without the time before it', () => {
  assert.strictEqual(where('raat ko nau baje station ke paas'), 'station ke paas');
  assert.strictEqual(where('मंदिर के पास'), 'मंदिर के पास');
  assert.strictEqual(where('कल रात मेरे घर के पास'), 'मेरे घर के पास');
  assert.strictEqual(where('मेरा फोन बस स्टैंड के पास छीन लिया'), 'बस स्टैंड के पास');
});

test('Hindi and Hinglish clock times are understood', () => {
  assert.strictEqual(when('raat ko nau baje', true), 'raat, nau baje');
  assert.strictEqual(when('kal raat saade nau baje'), 'kal raat, saade nau baje');
  assert.strictEqual(when('paune 9 baje'), 'paune 9 baje');
  assert.strictEqual(when('रात नौ बजे'), 'रात, नौ बजे');
  assert.strictEqual(when('कल शाम साढ़े सात बजे'), 'कल शाम, साढ़े सात बजे');
  assert.strictEqual(when('९ बजे', true), '९ बजे');
});

test('spoken English times are kept whole', () => {
  assert.strictEqual(when('at 6 p.m.'), 'at 6 p.m.');
  assert.strictEqual(when('half past nine', true), 'half past nine');
  assert.strictEqual(when('it was quarter to ten', true), 'quarter to ten');
  assert.strictEqual(when('around 9 in the evening'), 'evening, around 9');
  assert.strictEqual(when('at nine, I was walking home'), 'at nine');
  assert.strictEqual(when('at around nine thirty near the temple'), 'around nine thirty');
});

test('prices, counts and place names are not times', () => {
  [
    'I paid Rs 12.50 for the ticket', 'it cost 12.50 rupees', 'I may be 5 market stalls away', 'There were at one shop',
    'at one point they came', 'near Kalkaji temple', 'a man called Knight'
  ].forEach((t) => assert.strictEqual(when(t), null, t));
  assert.strictEqual(when('one man came in the morning', true), 'morning');
  assert.strictEqual(when('no one was there in the evening', true), 'evening');
});

test('a later time detail adds to what is already known', () => {
  const old = { day: 'Kal raat' };
  assert.deepStrictEqual(X.mergeWhen(old, { day: 'raat', time: 'nau baje' }, true), { day: 'Kal raat', time: 'nau baje' });
  assert.deepStrictEqual(X.mergeWhen({ day: 'yesterday', time: '6 pm' }, { day: 'today', time: '8 pm' }, false), { day: 'yesterday', time: '6 pm' });
  assert.deepStrictEqual(X.mergeWhen({ day: 'yesterday', time: '6 pm' }, { time: '8 pm' }, true), { day: 'yesterday', time: '8 pm' });
  assert.deepStrictEqual(X.mergeWhen(undefined, { day: 'today' }, false), { day: 'today' });
  assert.deepStrictEqual(X.mergeWhen({ day: 'yesterday' }, { day: 'evening' }, true), { day: 'yesterday evening' });
  assert.deepStrictEqual(X.mergeWhen({ day: 'Kal raat' }, { day: 'shaam' }, true), { day: 'Kal shaam' });
  assert.deepStrictEqual(X.mergeWhen({ day: 'last night' }, { day: 'yesterday' }, true), { day: 'yesterday' });
});

test('an unrecognised time can be kept as spoken', () => {
  assert.deepStrictEqual(X.timeAsSpoken({ day: 'Kal raat' }, 'khana khane ke baad.'),
    { parts: { day: 'Kal raat', time: 'khana khane ke baad' }, value: 'Kal raat, khana khane ke baad' });
  assert.deepStrictEqual(X.timeAsSpoken({ day: 'shaam' }, 'shaam ko'),
    { parts: { time: 'shaam ko' }, value: 'shaam ko' });
});

const inc = (t) => { const f = X.extract(t); return f.incident ? f.incident.value : null; };
const seen = (t, targeted) => { const f = X.extract(t, targeted ? { targeted: 'witnesses' } : {}); return f.witnesses ? f.witnesses.value : null; };

test('a reply is a skip only when it says nothing else', () => {
  [
    'skip', 'skip this question', "I don't know", 'I don’t know the time', 'I am not sure sir', 'no idea', "I don't remember",
    'pata nahi', 'mujhe yaad nahi hai', 'मुझे नहीं पता'
  ].forEach((t) => assert.strictEqual(X.isSkip(t), true, t));
  [
    'I am not sure but I think it was near the Hanuman temple', "I don't know his name but he wore a red shirt",
    'A man skipped the queue and grabbed my bag', 'pata nahi, shayad nau baje', 'near the temple'
  ].forEach((t) => assert.strictEqual(X.isSkip(t), false, t));
});

test('a denied incident is not suggested', () => {
  assert.strictEqual(inc('my phone was not snatched, it is lost'), 'Lost property');
  assert.strictEqual(inc('nobody beat me but he threatened me'), 'Threat');
  assert.strictEqual(inc('chori nahi hua, mera bag kho gaya'), 'Lost property');
  assert.strictEqual(inc('I did not see who stole my phone'), 'Theft');
  assert.strictEqual(inc('No, theft is what happened'), 'Theft');
});

test('a missing item is not a missing person', () => {
  assert.strictEqual(inc('my phone is missing'), 'Lost property');
  assert.strictEqual(inc("my son's bag is missing"), 'Lost property');
  assert.strictEqual(inc('My son is missing since yesterday'), 'Missing person');
  assert.strictEqual(inc('my daughter has been missing with her phone'), 'Missing person');
  assert.strictEqual(inc('Ramesh is missing'), 'Missing person');
  assert.strictEqual(inc('मेरा बेटा लापता है'), 'Missing person');
});

test('"no witnesses" needs words that say nobody saw it', () => {
  ['No one saw it', 'No, nobody else was there', 'there was no one', 'there were no witnesses', 'kisi ne nahi dekha', 'वहाँ कोई नहीं था']
    .forEach((t) => assert.strictEqual(seen(t), 'None reported', t));
  ['no', 'No one.', 'nobody', 'koi nahi', 'कोई नहीं'].forEach((t) => assert.strictEqual(seen(t, true), 'None reported', t));
  assert.strictEqual(seen('No one helped me but the guard saw it'), 'No one helped me but the guard saw it');
  assert.strictEqual(seen('There was no one except the shopkeeper who saw it'), 'There was no one except the shopkeeper who saw it');
  assert.strictEqual(seen('no one saw it except my brother'), 'no one saw it except my brother');
  assert.strictEqual(seen('No one helped me'), null);
});

test('a denied item or vehicle is not recorded', () => {
  assert.strictEqual(X.extract('it was not a wallet, it was a bag').lost.value, 'bag');
  assert.strictEqual(X.extract('wallet nahi, bag tha').lost.value, 'bag');
  assert.strictEqual(X.extract('it was not a bike, it was a black car').vehicle.value, 'black car');
  assert.strictEqual(X.extract('mera phone nahi mil raha').lost.value, 'phone');
  assert.strictEqual(X.extract('I did not find my phone').lost.value, 'phone');
  assert.strictEqual(X.extract('they tried to remove my ring').lost.value, 'jewellery');
});

test('a correction can remove or replace a lost item', () => {
  const fix = (old, text, rejected) => X.correctList('lost', old, text, rejected);
  assert.strictEqual(fix('wallet', 'it was not a wallet, it was a bag', true), 'bag');
  assert.strictEqual(fix('phone, wallet', 'remove the wallet', false), 'phone');
  assert.strictEqual(fix('wallet', 'it was a bag', true), 'bag');
  assert.strictEqual(fix('phone, wallet', 'only my phone', true), 'phone');
  assert.strictEqual(fix('wallet', 'they also took my keys', true), 'wallet, keys');
  assert.strictEqual(fix('wallet', 'my keys were taken too', false), 'wallet, keys');
  assert.strictEqual(fix('phone, wallet', 'the man who took my phone had a beard', true), 'phone, wallet');
  assert.strictEqual(fix('cash, amount ₹5000', 'it was 500 rupees not 5000 rupees', false), 'cash, amount ₹500');
  assert.strictEqual(fix('wallet', 'it was not a wallet', true), '');
  assert.strictEqual(fix('wallet', 'the time was ten', true), 'wallet');
});

test('a witness correction replaces unless it adds someone', () => {
  const fix = (old, text) => X.correctList('witnesses', old, text, true);
  assert.strictEqual(fix('A chai shop owner was there.', 'nobody saw it'), 'None reported');
  assert.strictEqual(fix('A shopkeeper saw it', 'it was a security guard'), 'it was a security guard');
  assert.strictEqual(fix('A shopkeeper saw it', 'my neighbour also saw it'), 'A shopkeeper saw it, my neighbour also saw it');
  assert.strictEqual(fix('None reported', 'my neighbour also saw it'), 'my neighbour also saw it');
  assert.strictEqual(fix('A shopkeeper saw it', 'the time was ten'), 'A shopkeeper saw it');
});

const phone = (t) => { const f = X.extract(t); return f.contact ? f.contact.value : null; };
const named = (t) => { const f = X.extract(t); return f.complainant ? f.complainant.value : null; };

test('a phone number is read however it is written', () => {
  [
    '9876543210', '+919876543210', '+91 98765 43210', '+91-98765-43210', '919876543210', '09876543210',
    'my number is 98765 43210.', 'flat 5, call 9876543210', '९८७६५४३२१०'
  ].forEach((t) => assert.strictEqual(phone(t), '9876543210', t));
  assert.strictEqual(phone('number 9198765432'), '9198765432');
  ['aadhaar 6234 5678 9012', 'card 4111 9876 5432 1098', '12345678901', 'Rs 9000', 'sector 21 at 9 pm']
    .forEach((t) => assert.strictEqual(phone(t), null, t));
});

test('a phone number is not a lost phone', () => {
  assert.strictEqual(X.extract('my phone number is 9876543210').lost, undefined);
  assert.strictEqual(X.extract('मेरा फोन नंबर 9876543210').lost, undefined);
  assert.strictEqual(X.extract('my phone was stolen, my mobile number is 98765 43210').lost.value, 'phone');
});

test('a name stops where the sentence moves on', () => {
  assert.strictEqual(named('My name is Ramesh Kumar and I live in Delhi'), 'Ramesh Kumar');
  assert.strictEqual(named('My name is Ali from Karol Bagh'), 'Ali');
  assert.strictEqual(named('mera naam Sunita Devi hai aur main'), 'Sunita Devi');
  assert.strictEqual(named('mera naam hai Asha'), 'Asha');
  assert.strictEqual(named('Name is Ali'), 'Ali');
  assert.strictEqual(named('मेरा नाम सुनीता देवी है और मैं'), 'सुनीता देवी');
  assert.strictEqual(named('मेरा नाम रमेश।'), 'रमेश');
  assert.strictEqual(named('The shop name is Gupta Sweets'), null);
});

test('a bare "no" skips the phone number only', () => {
  assert.strictEqual(X.isSkip('No.', 'contact'), true);
  assert.strictEqual(X.isSkip('nahi', 'contact'), true);
  assert.strictEqual(X.isSkip("I don't know my number", 'contact'), true);
  assert.strictEqual(X.isSkip('no', 'witnesses'), false);
  assert.strictEqual(X.isSkip('no, use 9876543210', 'contact'), false);
});
