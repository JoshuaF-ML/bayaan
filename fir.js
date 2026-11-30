/*
 * Bayaan FIR draft.
 *
 * Lays the captured details out like the national First Information Report form
 * (I.I.F.-I, Section 173 B.N.S.S.), in English. The page is always marked as a
 * draft: it has no FIR number, no emblem and empty signature lines.
 *
 * Nothing legal is guessed. Acts, sections, station details and the action taken
 * are typed by the officer.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./extract.js'));
  else root.BayaanFIR = factory(root.BayaanExtract);
})(typeof self !== 'undefined' ? self : this, function (X) {
  'use strict';

  const esc = (s) => String(s == null ? '' : s)
    .replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const isoDate = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const showDate = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso.split('-').reverse().join('/') : iso || '');
  const clock = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes());
  const dayName = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || '')
    ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(iso + 'T12:00:00').getDay()] : '');

  // ---- turning spoken time words into a date and time the officer can accept ----
  const NUMBERS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const HOUR = '(\\d{1,2}|' + Object.keys(NUMBERS).join('|') + ')';

  const HINDI_HOURS = { एक: 1, दो: 2, तीन: 3, चार: 4, पाँच: 5, पांच: 5, छह: 6, छः: 6, छे: 6, सात: 7, आठ: 8, नौ: 9, दस: 10, ग्यारह: 11, बारह: 12 };
  const HINDI_CLOCK_RE = new RegExp(('(साढ़े|सवा|पौने)?\\s*(डेढ़|ढाई|' + Object.keys(HINDI_HOURS).join('|') +
    '|\\d{1,2})(?:[:.](\\d{2}))?\\s*बजे').normalize('NFC'));

  function suggestDate(t, received) {
    const back = (days) => {
      const d = new Date(received.getTime());
      d.setDate(d.getDate() - days);
      return isoDate(d);
    };
    const named = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/);
    if (named) {
      const d = new Date(received.getFullYear(), MONTHS.indexOf(named[2]), Number(named[1]), 12);
      if (d.getDate() !== Number(named[1])) return ''; // no such day
      if (d > received) d.setFullYear(d.getFullYear() - 1);
      return isoDate(d);
    }
    const ago = t.match(/\b(\d+|one|two|three|four|five|six|seven)\s+days?\s+ago/) || t.match(/(\d+)\s*दिन पहले/);
    if (ago) return back(NUMBERS[ago[1]] || Number(ago[1]));
    if (/day before yesterday|परसो/.test(t)) return back(2);
    // in a complaint "kal" means yesterday
    if (/\b(yesterday|last night|kal)\b|(?<![\u0900-\u097F])कल(?![\u0900-\u097F])/.test(t)) return back(1);
    if (/\b(today|tonight|this morning|this evening|this afternoon|just now|aaj)\b|आज(?!कल)/.test(t)) return back(0);
    return '';
  }

  function suggestTime(t) {
    let hour;
    let minute = 0;
    let m = t.match(HINDI_CLOCK_RE);
    if (m) {
      const half = 'डेढ़'.normalize('NFC');
      if (m[2] === half || m[2] === 'ढाई') {
        hour = m[2] === half ? 1 : 2;
        minute = 30;
      } else {
        hour = HINDI_HOURS[m[2]] || Number(m[2]);
        minute = Number(m[3] || 0);
        if (m[1] === 'सवा') minute = 15;
        else if (m[1] === 'पौने') { minute = 45; hour = hour === 1 ? 12 : hour - 1; } else if (m[1]) minute = 30;
      }
      return clockTime(hour, minute, t);
    }
    m = t.match(new RegExp('\\b(half past|quarter past|quarter to)\\s+' + HOUR + '\\b'));
    if (m) {
      hour = NUMBERS[m[2]] || Number(m[2]);
      if (m[1] === 'half past') minute = 30;
      else if (m[1] === 'quarter past') minute = 15;
      else { minute = 45; hour = hour === 1 ? 12 : hour - 1; }
    } else {
      m = t.match(/\b(\d{1,2})[:.](\d{2})\b/) ||
        t.match(new RegExp('\\b' + HOUR + '(?:\\s+(fifteen|thirty|forty[- ]?five))?(?=\\s*(?:a\\.?m|p\\.?m|o\'?clock|baje|in the|at night|$|[,.]))')) ||
        t.match(new RegExp('\\b(?:around|about|at)\\s+' + HOUR + '(?:\\s+(fifteen|thirty|forty[- ]?five))?\\b'));
      if (!m) return '';
      hour = NUMBERS[m[1]] || Number(m[1]);
      if (m[2]) minute = /^\d+$/.test(m[2]) ? Number(m[2]) : m[2] === 'fifteen' ? 15 : m[2] === 'thirty' ? 30 : 45;
    }
    return clockTime(hour, minute, t);
  }

  // 24-hour time, or '' when morning or evening cannot be told
  function clockTime(hour, minute, t) {
    if (hour > 23 || minute > 59) return '';
    if (hour >= 13 || hour === 0) return pad(hour) + ':' + pad(minute);
    const am = /\ba\.?m\.?(?![a-z])|\bmorning\b|सुबह/.test(t);
    const pm = /\bp\.?m\.?(?![a-z])|\b(evening|afternoon|night|tonight|shaam|raat)\b|शाम|रात|दोपहर/.test(t);
    if (am === pm) return ''; // morning or evening was not said: do not guess
    if (pm) {
      const night = /\b(night|tonight|raat)\b|रात/.test(t);
      if (night && (hour === 12 || hour <= 4)) hour %= 12; // "two at night" is 02:00
      else if (hour < 12) hour += 12;
    } else if (hour === 12) hour = 0;
    return pad(hour) + ':' + pad(minute);
  }

  function suggestWhen(text, received) {
    const t = String(text || '').toLowerCase().normalize('NFC')
      .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));
    return { date: suggestDate(t, received), time: suggestTime(t) };
  }

  // ---- item 9: property ----
  const PROPERTY = {
    phone: ['Electronics', 'Mobile phone'],
    laptop: ['Electronics', 'Laptop or tablet'],
    'gold chain': ['Jewellery', 'Chain or necklace'],
    jewellery: ['Jewellery', 'Jewellery'],
    wallet: ['Personal effects', 'Wallet or purse'],
    bag: ['Personal effects', 'Bag'],
    watch: ['Personal effects', 'Watch'],
    keys: ['Personal effects', 'Keys'],
    cash: ['Currency', 'Cash'],
    'documents or cards': ['Documents', 'Documents or cards'],
    bike: ['Vehicle', 'Motorcycle'],
    motorcycle: ['Vehicle', 'Motorcycle'],
    scooter: ['Vehicle', 'Scooter'],
    scooty: ['Vehicle', 'Scooter'],
    activa: ['Vehicle', 'Scooter'],
    car: ['Vehicle', 'Car']
  };

  // A spoken amount is put against cash only if the person spoke of cash or money,
  // because "a phone worth 20,000 rupees" is not 20,000 in cash.
  function properties(lost, vehicle, said) {
    const items = String(lost || '').split(/,\s+/).filter((v) => v && v !== 'Not provided');
    const amount = (items.find((v) => v.startsWith('amount ')) || '').replace(/^amount\s*₹?/, '');
    const cashSaid = /\b(cash|money|paise|paisa)\b|पैसे|नकद|कैश/i.test(said || '');
    const rows = [];
    items.forEach((item) => {
      if (item.startsWith('amount ')) return;
      if (item === 'jewellery' && items.includes('gold chain')) return;
      if (item === 'cash' && amount && !cashSaid) return;
      const kind = PROPERTY[item] || ['Other', item];
      const isVehicle = kind[0] === 'Vehicle';
      rows.push({
        category: kind[0], type: kind[1], description: isVehicle && vehicle ? vehicle : item,
        value: item === 'cash' && cashSaid ? amount.replace(/,/g, '') : ''
      });
    });
    const note = amount && !rows.some((r) => r.value) ? 'Amount mentioned: Rs ' + amount : '';
    return { rows, note };
  }

  // ---- item 7 and its attachment ----
  function suspectFeatures(text) {
    const t = String(text || '').toLowerCase().normalize('NFC');
    if (!t || t === 'not provided') return null;
    const hi = (source) => new RegExp(source.normalize('NFC'), 'g');
    const all = (...res) => Array.from(new Set(res.flatMap((re) => t.match(re) || []))).join(', ');
    const count = t.match(/\b(\d+|one|two|three|four|five|ek|do|teen)\s+(?:young\s+|unknown\s+)?(?:men|man|boys?|guys?|persons?|people|women|woman|girls?|ladke|ladka|aadmi|ladki)\b/) ||
      t.match(new RegExp(hi('(एक|दो|तीन|चार|पाँच|पांच|\\d+)\\s+(?:(?:अनजान|अज्ञात)\\s+)?(?:लड़|आदमी|लोग|औरत|महिला|युवक)').source));
    const female = /\b(women|woman|girls?|lady|ladki|ladkiyan)\b/.test(t) || hi('लड़की|लड़कियाँ|लड़कियां|औरत|महिला').test(t);
    const male = /\b(men|man|boys?|guys?|ladke|ladka|aadmi|male)\b/.test(t) || hi('लड़के|लड़का|लड़कों|आदमी|युवक').test(t);
    const out = {
      count: count ? count[1] : '',
      sex: male && female ? 'Male and female' : male ? 'Male' : female ? 'Female' : '',
      build: all(/\b(tall|short|fat|thin|heavy|slim)\b/g, hi('लंबा|लम्बा|नाटा|मोटा(?!र)|पतला')),
      hair: all(/\b(bald|beard|moustache|mustache|long hair|short hair)\b/g, hi('गंजा|दाढ़ी|मूंछ|मूँछ')),
      eyes: all(/\b(glasses|spectacles)\b/g, hi('चश्मा')),
      marks: all(/\b(scar|tattoo|mole|burn mark)\b/g, hi('टैटू|निशान')),
      dress: all(/\b(?:(?:black|white|red|blue|green|yellow|grey|gray|brown|orange|pink)\s+(?:shirt|t-shirt|tshirt|jacket|hoodie|kurta|jeans|pants?|helmet|cap|mask|saree)|helmet|mask|cap)\b/g,
        hi('(?:(?:काली|काला|काले|सफेद|सफ़ेद|लाल|नीली|नीला|नीले|हरी|हरा|पीली|पीला)\\s+)?(?:शर्ट|टीशर्ट|जैकेट|कुर्ता|जींस|पैंट|हेलमेट|टोपी|मास्क|साड़ी)'))
    };
    const hasFeature = out.sex || out.build || out.hair || out.eyes || out.marks || out.dress;
    return Object.assign(out, { hasFeature: !!hasFeature });
  }

  const FIGURES = { two: '2', three: '3', four: '4', five: '5', do: '2', teen: '3', दो: '2', तीन: '3', चार: '4', पाँच: '5', पांच: '5' };

  // ---- item 12: the complainant's own sentences, without button presses or bare "yes" ----
  function statement(utterances) {
    return (utterances || []).map((u) => u.text)
      .filter((t) => !/^Button pressed:/.test(t) && !X.classifyReply(t).yes);
  }

  const REQUIRED = [
    ['district', 'District'], ['station', 'Police station'], ['officerName', 'Officer name'],
    ['section1', 'Acts and sections'], ['dateFrom', 'Date of occurrence'], ['action', 'Action taken']
  ];
  const missing = (entry) => REQUIRED.filter(([key]) => !String((entry || {})[key] || '').trim())
    .map(([key, label]) => ({ key, label }));

  function fileName(name, date) {
    const who = String(name || '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return ['FIR-draft', who, isoDate(date || new Date())].filter(Boolean).join('-');
  }

  // ---- the printed form ----
  const blank = '<span class="gap"></span>';
  const or = (v) => (String(v || '').trim() ? '<span class="val">' + esc(v) + '</span>' : blank);
  const pair = (label, v) => '<span class="pair"><b>' + label + '</b> ' + or(v) + '</span>';
  const grid = (head, rows) => '<table class="grid"><tr>' + head.map((h) => '<th>' + h + '</th>').join('') + '</tr>' +
    rows.map((r) => '<tr>' + r.map((c) => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</table>';

  // data: { fields, utterances, receivedAt, entry, reviewed }
  function render(data) {
    const f = data.fields || {};
    const e = data.entry || {};
    const received = data.receivedAt || null;
    // a captured detail, marked when the complainant has not confirmed it
    const got = (key) => {
      const field = f[key];
      if (!field || !field.value) return blank;
      return '<span class="val">' + esc(field.value) + '</span>' +
        (field.status === 'ok' ? '' : ' <span class="flag">(not confirmed)</span>');
    };
    const plain = (key) => (f[key] && f[key].value && f[key].status !== 'skipped' ? f[key].value : '');
    const said = statement(data.utterances);
    const property = properties(plain('lost'), plain('vehicle'), said.join(' '));
    const values = property.rows.map((r) => {
      const typed = e['value:' + r.type];
      return typed !== undefined ? typed : r.value;
    });
    const numbers = values.map((v) => Number(String(v).replace(/,/g, ''))).filter((n) => n > 0);
    const total = numbers.length ? 'Rs ' + numbers.reduce((a, b) => a + b, 0).toLocaleString('en-IN') : '';
    const suspects = suspectFeatures(plain('suspects'));
    const box = (value) => '<span class="box">' + (e.action === value ? '&#9746;' : '&#9744;') + '</span>';
    const item = (n, body, cls) => '<tr class="item ' + (cls || '') + '"><td class="no">' + n + '</td><td>' + body + '</td></tr>';
    const acts = [1, 2, 3].map((i) => [String(i), or(e['act' + i]), or(e['section' + i])]);
    const accusedName = e.accusedName || (suspects ? 'Unknown. As described: ' + plain('suspects') : '');
    const extra = [
      plain('incident') ? '<p><b>Kind of incident (suggested):</b> ' + esc(plain('incident')) + '</p>' : '',
      plain('witnesses') ? '<p><b>Witnesses:</b> ' + got('witnesses') + '</p>' : '',
      plain('vehicle') ? '<p><b>Vehicle mentioned:</b> ' + got('vehicle') + '</p>' : ''
    ].join('');

    const rows = [
      item('1.', pair('District:', e.district) + pair('P.S.:', e.station) +
        pair('Year:', received ? String(received.getFullYear()) : '') +
        '<br><span class="pair"><b>FIR No.:</b> <span class="later">given on registration</span></span>' +
        '<span class="pair"><b>Date and time of FIR:</b> <span class="later">given on registration</span></span>'),
      item('2.', grid(['S. No.', 'Acts', 'Sections'], acts)),
      item('3.', '<p><b>(a) Occurrence of offence:</b></p><p>' + pair('Day:', dayName(e.dateFrom)) +
        pair('Date from:', showDate(e.dateFrom)) + pair('Date to:', showDate(e.dateTo || e.dateFrom)) + '</p><p>' +
        pair('Time period:', e.timePeriod) + pair('Time from:', e.timeFrom) + pair('Time to:', e.timeTo) + '</p>' +
        '<p><b>As stated by the complainant:</b> ' + got('when') + '</p>' +
        '<p><b>(b) Information received at P.S.:</b> ' + pair('Date:', received ? showDate(isoDate(received)) : '') +
        pair('Time:', received ? clock(received) : '') + '</p>' +
        '<p><b>(c) General Diary Reference:</b> ' + pair('Entry No.:', e.gdNumber) + pair('Time:', e.gdTime) + '</p>'),
      item('4.', pair('Type of information:', e.infoType || 'Oral')),
      item('5.', '<p><b>Place of occurrence:</b></p><p>' + pair('(a) Direction and distance from P.S.:', e.distance) +
        pair('Beat No.:', e.beat) + '</p><p><b>(b) Address:</b> ' + got('where') + '</p>' +
        '<p><b>(c) In case outside the limit of this Police Station:</b> ' + pair('Name of P.S.:', e.otherStation) +
        pair('District (State):', e.otherDistrict) + '</p>'),
      item('6.', '<p><b>Complainant / Informant:</b></p>' +
        '<p><b>(a) Name:</b> ' + got('complainant') + '</p>' +
        "<p><b>(b) Father's / Husband's name:</b> " + got('relative') + '</p>' +
        '<p>' + pair('(c) Date / year of birth:', e.birth) + pair('(d) Nationality:', e.nationality) + '</p>' +
        '<p>' + pair('(e) UID No.:', e.uid) + '</p><p>' + pair('(f) Passport No.:', e.passport) +
        pair('Date of issue:', showDate(e.passportDate)) + pair('Place of issue:', e.passportPlace) + '</p>' +
        '<p><b>(g) ID details:</b></p>' + grid(['S. No.', 'ID type', 'ID number'], [['1', or(e.idType), or(e.idNumber)]]) +
        '<p>' + pair('(h) Occupation:', e.occupation) + '</p><p><b>(i) Address:</b></p>' +
        grid(['S. No.', 'Address type', 'Address'], [
          ['1', 'Present address', got('address')], ['2', 'Permanent address', or(e.permanentAddress)]]) +
        '<p><b>(j) Mobile:</b> ' + got('contact') + '</p>', 'long'),
      item('7.', '<p><b>Details of known / suspected / unknown accused with full particulars:</b></p>' +
        '<p>' + pair('Number of accused (if more than one):', suspects && !['one', '1', 'एक'].includes(suspects.count) ? FIGURES[suspects.count] || suspects.count : '') + '</p>' +
        grid(['S. No.', 'Name', 'Alias', "Relative's name", 'Present address'],
          [['1', or(accusedName), or(e.accusedAlias), or(e.accusedRelative), or(e.accusedAddress)]])),
      item('8.', '<p><b>Reasons for delay in reporting by the complainant / informant:</b></p><p>' + or(e.delay) + '</p>'),
      item('9.', '<p><b>Particulars of properties of interest:</b></p>' +
        grid(['S. No.', 'Property category', 'Property type', 'Description', 'Value (Rs)'],
          property.rows.length
            ? property.rows.map((r, i) => [String(i + 1), esc(r.category), esc(r.type), esc(r.description), or(values[i])])
            : [['1', blank, blank, blank, blank]]) +
        (property.note ? '<p>' + esc(property.note) + '</p>' : '')),
      item('10.', pair('Total value of property (in Rs):', total)),
      item('11.', pair('Inquest Report / U.D. case No., if any:', e.inquest)),
      item('12.', '<p><b>First Information contents</b> (complainant\'s own words, in order):</p>' +
        (said.length ? said.map((s) => '<p class="said">' + esc(s) + '</p>').join('') : '<p>' + blank + '</p>') + extra, 'long'),
      item('13.', '<p><b>Action taken:</b> Since the above information reveals commission of offence(s) u/s as mentioned at Item No. 2:</p>' +
        '<p>' + box('registered') + '(1) Registered the case and took up the investigation, or</p>' +
        '<p>' + box('directed') + '(2) ' + pair('Directed (name of I.O.):', e.ioName) + pair('Rank:', e.ioRank) +
        pair('No.:', e.ioNumber) + ' to take up the investigation, or</p>' +
        '<p>' + box('refused') + '(3) ' + pair('Refused investigation due to:', e.refusedReason) + ' or</p>' +
        '<p>' + box('transferred') + '(4) ' + pair('Transferred to P.S.:', e.transferStation) +
        pair('District:', e.transferDistrict) + ' on point of jurisdiction.</p>' +
        '<p>F.I.R. read over to the complainant / informant, admitted to be correctly recorded and a copy given to the complainant / informant, free of cost.</p>' +
        '<p><b>R.O.A.C.</b></p>'),
      item('14.', '<div class="signs"><div><p class="line"></p><p><b>Signature / thumb impression of the complainant / informant</b></p></div>' +
        '<div><p class="line"></p><p><b>Signature of Officer in charge, Police Station</b></p>' +
        '<p>' + pair('Name:', e.officerName) + '</p><p>' + pair('Rank:', e.officerRank) + pair('No.:', e.officerNumber) + '</p></div></div>'),
      item('15.', '<p><b>Date and time of despatch to the court:</b> ' + blank + '</p>')
    ].join('');

    const annex = suspects && suspects.hasFeature
      ? '<tr class="item annex"><td class="no"></td><td><p><b>Attachment to item 7 of First Information Report</b></p>' +
        '<p>Physical features, deformities and other details of the suspect / accused (if known / seen):</p>' +
        grid(['Sex', 'Build', 'Hair', 'Eyes', 'Identification mark(s)', 'Dress habit(s)'],
          [[or(suspects.sex), or(suspects.build), or(suspects.hair), or(suspects.eyes), or(suspects.marks), or(suspects.dress)]]) +
        '<p>These fields are entered only if the complainant / informant gives any one or more particulars about the suspect / accused.</p></td></tr>'
      : '';

    const reviewed = data.reviewed
      ? '<div class="stamp">Draft reviewed by ' + esc(data.reviewed.name || 'officer') + '<span>' + esc(data.reviewed.time) + '</span></div>'
      : '';

    return '<div class="watermark" aria-hidden="true">Draft<br>Not registered<br>Demo</div>' +
      '<table class="sheet"><thead><tr><td colspan="2"><div class="running">' +
      '<span class="draft-mark">Draft. Not registered. Demo.</span><span>N.C.R.B.<br>I.I.F.-I</span></div></td></tr></thead><tbody>' +
      '<tr><td colspan="2"><h3>First Information Report</h3><p class="under">(Under Section 173 B.N.S.S.)</p>' + reviewed + '</td></tr>' +
      rows + annex + '</tbody></table>';
  }

  return { suggestWhen, properties, suspectFeatures, statement, missing, fileName, render, showDate };
});
