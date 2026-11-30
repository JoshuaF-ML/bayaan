/*
 * Bayaan field extractor.
 *
 * Turns what a complainant says into labelled fields (who, what, when, where...).
 * It is rule based on purpose: it needs no API key, runs fully in the browser,
 * and never invents anything. Names, numbers, places and times are kept exactly
 * as spoken and are marked "check" until the complainant confirms them.
 *
 * Works for English and Hindi / Hinglish. Other languages are transcribed and
 * kept word for word, but are not sorted into fields.
 *
 * It never chooses legal sections. That stays with the officer.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BayaanExtract = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const FIELD_ORDER = ['incident', 'when', 'where', 'suspects', 'vehicle', 'lost', 'witnesses', 'complainant', 'contact', 'relative', 'address'];

  const LABELS = {
    incident: 'Kind of incident (suggested)',
    when: 'When',
    where: 'Where',
    suspects: 'Person(s) involved',
    vehicle: 'Vehicle',
    lost: 'Lost or stolen',
    witnesses: 'Witnesses',
    complainant: 'Complainant name',
    contact: 'Contact number',
    relative: "Father's or husband's name",
    address: 'Complainant address'
  };

  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const unique = (arr) => arr.filter((v, i) => arr.findIndex((w) => w.toLowerCase() === v.toLowerCase()) === i);

  // ---- incident type: a suggestion only, the officer decides ----
  const INCIDENTS = [
    ['Snatching', /snatch|chheen|chhin|jhapat|छीन|झपट/i],
    ['Theft', /\b(stole|stolen|theft|thief|robbed|robbery|burglary|pickpocket\w*|chori|chura|churaya)\b|चोरी|चुरा/i],
    ['Fraud / cyber', /\b(fraud|scam|cheated|cheat|dhokha|dhoka|otp|upi|phishing|hacked)\b|धोखा/i],
    ['Assault', /\b(beat|beaten|attacked|assault|assaulted|marpit|punched|slapped|fight)\b|मारपीट|पीटा|मारा/i],
    ['Threat', /\b(threat|threatened|threatening|dhamki|blackmail)\b|धमकी/i],
    ['Missing person', /\b(missing|laapata|lapata)\b|लापता/i],
    ['Road accident', /\baccident\b|दुर्घटना|एक्सीडेंट/i],
    ['Lost property', /\b(lost|misplaced|kho gaya|kho gayi|kho gaye|gum ho)\b|खो गया|खो गई|गुम/i]
  ];

  // ---- denials: "not snatched", "not a wallet", "chori nahi hua" ----
  const INCIDENT_DENIED_BEFORE_RE = /\b(?:not|never|no|nobody|no one|isn['’]?t|wasn['’]?t|weren['’]?t|didn['’]?t)\s+(?:(?:a|an|any|the|been|being|get|got|really|actually)\s+)?$/i;
  const INCIDENT_DENIED_AFTER_RE = /^\s+(?:nahi|nahin|नहीं)(?=\s*(?:$|[,.;!?।])|\s+(?:hua|hui|hue|tha|thi|हुआ|हुई|था|थी))/i;
  // "remove" counts only as an instruction, not in "they tried to remove my ring"
  const THING_DENIED_BEFORE_RE = /(?:\b(?:not|no|isn['’]?t|wasn['’]?t|weren['’]?t)|(?:^|[.,;!?]\s*)(?:please\s+)?(?:remove|delete))\s+(?:(?:a|an|the|my|any|mera|meri)\s+)?(?:(?:gold|silver|black|white|brown|red|blue|green|new|old|mobile|smart)\s+){0,2}$/i;
  const THING_DENIED_AFTER_RE = /^\s+(?:nahi|nahin|नहीं|नही)(?=\s*(?:$|[,.;!?।])|\s+(?:tha|thi|the|था|थी|थे))/i;

  const allMatches = (text, re) => Array.from(text.matchAll(new RegExp(re.source, re.flags.replace('g', '') + 'g')));
  // the first match that the speaker did not deny
  function affirmed(text, re, before, after) {
    return allMatches(text, re).find((m) =>
      !before.test(text.slice(0, m.index)) && !after.test(text.slice(m.index + m[0].length))) || null;
  }
  const affirmedThing = (text, re) => affirmed(text, re, THING_DENIED_BEFORE_RE, THING_DENIED_AFTER_RE);

  // ---- "missing" can mean a person or a thing ----
  const MISSING_RE = /\b(missing|laapata|lapata)\b|लापता/i;
  const PEOPLE = 'son|daughter|child|children|kid|kids|boy|girl|baby|brother|sister|wife|husband|mother|father|mom|mum|dad|parents?|grandson|granddaughter|grandmother|grandfather|friend|uncle|aunt|niece|nephew|person|man|woman|he|she|beta|beti|bachcha|baccha|bhai|behen|behan|pati|patni';
  const PERSON_MISSING_RE = new RegExp(
    '\\b(?:' + PEOPLE + ')\\s+(?:(?:is|has|have|been|was|went|gone|ho|hai)\\s+){0,3}(?:missing|laapata|lapata)\\b(?!\\s+(?:my|his|her|their|the|a|an)\\b)' +
    '|\\bmissing\\s+(?:person|child|boy|girl)\\b' +
    '|(?:बेटा|बेटी|बच्चा|भाई|बहन|पति|पत्नी|माँ|पिता|लड़का|लड़की)\\s+लापता', 'i');

  // ---- when ----
  // \b does not work for Devanagari, so word edges are checked with look-arounds
  const START = '(?<![\\p{L}\\p{M}\\p{N}])';
  const END = '(?![\\p{L}\\p{M}\\p{N}])';
  const words = (list, flags) => new RegExp(START + '(?:' + list + ')' + END, flags);
  const DAY_RE = words('last night|kal raat|aaj raat|yesterday|tonight|today|this morning|this evening|this afternoon|aaj|kal|parso|subah|shaam|dopahar|morning|evening|afternoon|midnight|night|raat|just now|abhi|\\d+\\s+(?:days?|hours?|minutes?)\\s+ago|कल|आज|परसों|रात|सुबह|शाम|दोपहर|अभी', 'giu');
  const PART_OF_DAY_RE = words('morning|evening|afternoon|midnight|night|noon|subah|shaam|dopahar|raat|सुबह|शाम|दोपहर|रात', 'giu');
  const MONTH = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may(?!\\s+(?:be|have)\\b)|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
  const DATE_RE = new RegExp('\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:' + MONTH + ')\\b', 'gi');

  const NUMWORD = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve';
  const MARKER = '(?:around|about|approx(?:imately)?|at|lagbhag)';
  const SUFFIX = '(?:(?:am|pm|baje|o\'clock)(?![A-Za-z])|a\\.m\\.?|p\\.m\\.?)';
  const RELATIVE = '(?:half\\s+past|quarter\\s+past|quarter\\s+to)';
  const HALVES = 'saade|sade|saadhe|sadhe|sawa|sava|paune|pone';
  const MINUTES = '(?:\\s+(?:fifteen|thirty|forty[- ]?five|o\'?clock))?';
  const OPT_MARKER = '(?:\\b' + MARKER + '\\s+)?';
  const HINDI_NUM = 'एक|दो|तीन|चार|पाँच|पांच|छह|छः|छे|सात|आठ|नौ|दस|ग्यारह|बारह|डेढ़|ढाई|[0-9०-९]{1,2}(?:[:.][0-9०-९]{2})?';

  // clock times that count wherever they are said, tried in this order
  const CLOCK_RES = [
    // रात "नौ बजे", "साढ़े सात बजे"
    words('(?:(?:साढ़े|सवा|पौने)\\s+)?(?:' + HINDI_NUM + ')\\s+बजे'.normalize('NFC'), 'u'),
    // "6 pm", "at 12:50", "saade 9 baje", but not a price such as "Rs 12.50"
    new RegExp(OPT_MARKER + '(?:\\b(?:' + HALVES + '|' + RELATIVE + ')\\s+)?(?<!(?:\\brs\\.?|₹|\\brupees)\\s*)(?<![A-Za-z\\d.,:])' +
      '(?:\\d{1,2}(?:[:.]\\d{2})?\\s*' + SUFFIX + '|\\d{1,2}[:.]\\d{2}(?!\\d|\\s*(?:rs\\b|rupees|rupaye)))', 'i'),
    // "around 9 in the evening"
    new RegExp('\\b' + MARKER + '\\s+\\d{1,2}(?=\\s+(?:in the (?:morning|evening|afternoon|night)|at night)\\b)', 'i'),
    // "nau baje", "saade saat baje"
    new RegExp(OPT_MARKER + '\\b(?:(?:' + HALVES + ')\\s+)?(?:ek|do|teen|tin|char|chaar|paanch|panch|chhe|chhah|che|saat|aath|nau|das|gyarah|gyaarah|barah|baarah|dedh|dhai)\\s+baje\\b', 'i'),
    // "half past nine"
    new RegExp(OPT_MARKER + '\\b' + RELATIVE + '\\s+(?:' + NUMWORD + '|\\d{1,2})\\b', 'i'),
    // "seven pm", "nine thirty p.m."
    new RegExp(OPT_MARKER + '\\b(?:' + NUMWORD + ')' + MINUTES + '\\s+' + SUFFIX, 'i')
  ];
  // outside a direct question, "at nine" counts only if no noun follows ("at one shop")
  const UNASKED_CLOCK_RES = [
    new RegExp('\\b' + MARKER + '\\s+(?:' + NUMWORD + ')' + MINUTES +
      '(?=\\s*(?:$|[.,;!?])|\\s+(?:in|on|at|near|outside|opposite|behind|beside|inside|today|yesterday|tonight|when|then|and|i|we|he|she|they|the|raat|shaam)\\b)', 'i')
  ];
  // when the app asked for the time, a bare number is enough unless it counts something
  const ASKED_CLOCK_RES = [
    new RegExp(OPT_MARKER + '(?<!\\bno\\s)\\b(?:' + NUMWORD + ')\\b' + MINUTES +
      '(?!\\s+(?:men|man|boys?|guys?|persons?|people|women|woman|girls?|of|more|point|rupees)\\b)', 'i'),
    new RegExp('\\b' + MARKER + '\\s+\\d{1,2}(?=\\s*(?:$|[.,;!?]))', 'i')
  ];

  // text after "at" or "near" that starts like a time or a date
  const TIME_START_RE = new RegExp('^(?:\\d{1,2}(?:[:.]\\d{2})?\\s*' + SUFFIX +
    '|\\d{1,2}[:.]\\d{2}' +
    '|\\d{1,2}(?=\\s*(?:$|[.,;!?])|\\s+(?:in|on|at|near|today|yesterday|tonight|when|then|and|i|we|he|she|they)\\b)' +
    '|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:' + MONTH + ')\\b' +
    '|(?:' + NUMWORD + '|half|quarter|around|about|approx|approximately|night|noon|midnight|am|pm)\\b)', 'i');
  const NOT_A_PLACE_RE = /^(?:me|him|them|us|you)\b|^(?:her|it)$|^(?:my|his|her|their)\s+(?:face|neck|head|chest|stomach|throat|hand|pocket)\b/i;
  const NOT_AFTER_AT_RE = /^(?:(?:the|that|this|a)\s+(?:same\s+)?(?:time|moment|point)\b|(?:first|last|least|once|all|gunpoint|knifepoint)\b|(?:gun|knife)\s+point\b)/i;
  const LOOKING_RE = /\b(?:look(?:s|ed|ing)?|star(?:es|ed|ing)|shout(?:s|ed|ing)?|yell(?:s|ed|ing)?|laugh(?:s|ed|ing)?)\s+$/i;

  // ---- where ----
  const HINGLISH_PLACE_RE = /((?:[A-Za-z0-9.'-]+\s+){0,2}[A-Za-z0-9.'-]+)\s+(ke paas|ke pass|ke pas|ke bahar|ke samne|ke saamne|ke peeche|ke piche|ke andar|ke aage)\b/i;
  // Devanagari letters, signs and digits (not the danda), plus Latin letters and digits
  const HI_WORD = '[\\u0900-\\u0963\\u0966-\\u097FA-Za-z0-9]+';
  const HINDI_PLACE_RE = new RegExp('((?:' + HI_WORD + '\\s+){0,2}' + HI_WORD + ')\\s+(के पास|के बाहर|के सामने|के पीछे|के अंदर|के आगे)(?![\\u0900-\\u0963])');
  const PLACE_STOP = new Set(['around', 'about', 'approx', 'yesterday', 'today', 'tonight', 'last', 'and', 'when', 'while', 'with', 'two', 'three', 'four', 'a', 'an', 'on', 'by', 'they', 'he', 'she', 'i', 'my', 'me', 'from', 'took', 'who', 'that', 'but', 'then', 'in', 'to', 'were', 'was', 'there', 'at', 'near', 'this', 'suddenly']);
  const PLACE_LEAD = new Set(['shaam', 'raat', 'subah', 'dopahar', 'kal', 'aaj', 'parso', 'abhi', 'hua', 'gaye', 'tha', 'mera', 'meri', 'mere', 'phone', 'mobile', 'wallet', 'purse', 'bag', 'chain', 'ho', 'gaya', 'gayi', 'ek', 'maine', 'hum', 'the', 'thi', 'hai', 'ko', 'se', 'pe', 'par',
    'कल', 'आज', 'परसों', 'रात', 'शाम', 'सुबह', 'दोपहर', 'अभी', 'को', 'से', 'पर', 'में', 'मेरा', 'फोन', 'मोबाइल', 'पर्स', 'बटुआ', 'बैग', 'चेन']);
  // a number stays part of a place only after one of these words ("Sector 21")
  const PLACE_NUMBERED = new Set(['sector', 'gate', 'block', 'phase', 'platform', 'road', 'lane', 'gali', 'street', 'no', 'number', 'ward', 'plot', 'house', 'flat', 'shop', 'exit', 'pillar', 'highway', 'nh', 'stand', 'stop', 'terminal', 'bus']);
  const EN_PREP_RE = /\b(near|outside|opposite|behind|beside|in front of|inside|at)\s+/gi;
  const EN_PHRASE_RE = /^(?:[A-Za-z0-9.'-]+\s*){1,5}/;

  // ---- people and vehicles ----
  const COUNT_RE = /\b(\d+|one|two|three|four|five|ek|do|teen|char|paanch|some|a few|kuch)\s+(?:young\s+|unknown\s+)?(men|man|boys?|guys?|persons?|people|ladke|ladka|launde|aadmi|admi|log|youths?|women|woman|ladki|ladkiyan|girls?|strangers?)\b/i;
  const SINGLE_RE = /\b(a man|a woman|a boy|a girl|a person|someone|unknown (?:man|person|people)|ek aadmi|ek ladka|ek ladki)\b/i;
  const CLOTHES_RE = /\b(black|white|red|blue|green|yellow|grey|gray|brown|orange|pink)\s+(shirt|t-shirt|tshirt|jacket|hoodie|kurta|jeans|pants?|helmet|cap|mask|saree)\b/gi;
  const TRAITS_RE = /\b(helmet|mask|beard|moustache|mustache|tall|short|fat|thin|bald|glasses|scar|tattoo)\b/gi;
  const VEHICLE_RE = /\b((?:black|white|red|blue|green|yellow|grey|gray|silver|brown|orange|maroon)\s+)?(bike|motorcycle|scooter|scooty|activa|car|auto|rickshaw|truck|van|tempo)\b(?!\s+(?:stand|stop))/i;
  const PLATE_RE = /\b([A-Z]{2}\s?\d{1,2}\s?[A-Z]{1,3}\s?\d{4})\b/;
  const OWN_VEHICLE_RE = /\b(?:my|mera|meri|mere|our)\s+(?:\w+\s+)?(bike|scooter|scooty|car|motorcycle|activa)\b/i;

  // ---- property ----
  const ITEMS = [
    // "phone number" and "mobile number" are not a lost phone
    ['phone', /(?:\b(?:phone|mobile|smartphone|iphone|cellphone)\b|फोन|मोबाइल)(?!(?:\s+(?:phone|फोन))?\s*(?:(?:number|nambar|num)\b|no\.|नंबर))/i],
    ['wallet', /\b(wallet|purse)\b|पर्स|बटुआ/i],
    ['gold chain', /\b(chain|necklace|mangalsutra|locket)\b|चेन|मंगलसूत्र/i],
    ['jewellery', /\b(rings?|earrings?|bangles?|bracelet|jewell?ery|gold|jewels)\b|अंगूठी|गहने|सोना/i],
    ['bag', /\b(bag|handbag|backpack|suitcase)\b|बैग|थैला/i],
    ['laptop', /\b(laptop|tablet|ipad)\b/i],
    ['watch', /\b(watch|ghadi)\b|घड़ी/i],
    ['cash', /\b(cash|money|paise|paisa|rupees|rupaye)\b|नकद|पैसे|रुपये/i],
    ['documents or cards', /\b(documents?|aadhaar|aadhar|pan card|licen[cs]e|atm card|debit card|credit card|passport)\b|आधार|दस्तावेज़/i],
    ['keys', /\bkeys?\b|चाबी/i]
  ];
  // Hindi names for the same things, and every list compared in one Unicode form
  const nfc = (source, flags) => new RegExp(source.normalize('NFC'), flags);
  const HINDI_ITEMS = {
    phone: 'फ़?ोन(?!\\s*(?:नंबर|नम्बर))|मोबाइल(?!\\s*(?:नंबर|नम्बर))',
    wallet: 'वॉलेट',
    bag: 'बस्ता',
    laptop: 'लैपटॉप',
    cash: 'रुपए|कैश',
    'documents or cards': 'कागज़|कागज|पैन कार्ड|एटीएम कार्ड',
    keys: 'चाबियाँ|चाबियां'
  };
  ITEMS.forEach((item) => {
    // the older Hindi phone words move into the list above, which skips "phone number"
    const base = item[1].source.replace('|फोन|मोबाइल)', ')').replace('(?:\\b(?:phone|mobile|smartphone|iphone|cellphone)\\b)', '\\b(?:phone|mobile|smartphone|iphone|cellphone)\\b');
    item[1] = nfc(base + (HINDI_ITEMS[item[0]] ? '|' + HINDI_ITEMS[item[0]] : ''), item[1].flags);
  });

  // ---- Hindi people and vehicles. \b does not work here, so edges are checked by hand ----
  const HI_START = '(?<![\\u0900-\\u097F])';
  const HI_END = '(?![\\u0900-\\u097F])';
  const HI_COLOUR = 'काली|काला|काले|सफेद|सफ़ेद|लाल|नीली|नीला|नीले|हरी|हरा|हरे|पीली|पीला|पीले|भूरी|भूरा|ग्रे';
  const HI_VEHICLES = { 'बाइक': 'bike', 'मोटरसाइकिल': 'bike', 'मोटर साइकिल': 'bike', 'स्कूटर': 'scooter', 'स्कूटी': 'scooter', 'एक्टिवा': 'scooter', 'कार': 'car', 'गाड़ी': 'car', 'ऑटो': 'auto', 'रिक्शा': 'rickshaw', 'ट्रक': 'truck', 'टेम्पो': 'tempo' };
  const HI_VEHICLE_NAMES = Object.keys(HI_VEHICLES).join('|');
  const HI_VEHICLE_RE = nfc(HI_START + '(?:(?:' + HI_COLOUR + ')\\s+)?(?:' + HI_VEHICLE_NAMES + ')' + HI_END + '(?!\\s+(?:स्टैंड|स्टॉप))(?:\\s+(?:' + HI_COLOUR + ')' + HI_END + ')?', '');
  const HI_OWN_VEHICLE_RE = nfc(HI_START + '(?:मेरी|मेरा|मेरे|हमारी|हमारा)\\s+(?:(?:' + HI_COLOUR + ')\\s+)?(' + HI_VEHICLE_NAMES + ')' + HI_END, '');
  const HI_COUNT_RE = nfc(HI_START + '(?:एक|दो|तीन|चार|पाँच|पांच|कुछ|कई|[0-9०-९]+)\\s+(?:(?:अनजान|अज्ञात)\\s+)?(?:लड़कों|लड़के|लड़का|लड़कियाँ|लड़कियां|लड़की|आदमियों|आदमी|लोगों|लोग|औरतें|औरत|महिलाएँ|महिलाएं|महिला|युवकों|युवक)' + HI_END, '');
  const HI_CLOTHES_RE = nfc(HI_START + '(?:' + HI_COLOUR + ')\\s+(?:शर्ट|टीशर्ट|टी-शर्ट|जैकेट|कुर्ता|जींस|पैंट|हेलमेट|टोपी|मास्क|साड़ी)' + HI_END, 'g');
  const HI_TRAITS_RE = nfc(HI_START + '(?:हेलमेट|मास्क|दाढ़ी|मूंछ|मूँछ|लंबा|लम्बा|नाटा|मोटा|पतला|गंजा|चश्मा|टैटू)' + HI_END, 'g');

  const AMOUNT_RE = /(?:rs\.?|₹|rupees)\s?(\d[\d,]*)|(\d[\d,]*)\s?(?:rs\b|rupees|rupaye|रुपये)/i;

  // ---- words that change a list during a correction ----
  const ADDING_RE = /\b(?:also|too|as well|add|plus|aur|bhi)\b|भी|और/i;
  const ONLY_RE = /^(?:(?:it|that)\s+(?:is|was)\s+)?(?:only|just|sirf|सिर्फ)(?=\s)|\b(?:only|instead)[.!]?$/i;
  const RESTATES_RE = /^(?:it|that)(?:\s+(?:is|was)\b|['’]s\b)/i;

  // ---- witnesses, name, contact ----
  // only words that say nobody saw it count, not any "no one"
  const NOBODY_RES = [
    /\b(?:no one|nobody)\s+(?:else\s+)?(?:saw|has seen|had seen|was (?:there|around|present|nearby|watching)|noticed|witnessed)\b/i,
    /\bthere (?:was|were) (?:no one|nobody)\b/i,
    /\bno (?:eye ?)?witness(?:es)?\b/i,
    /\b(?:kisi ne (?:bhi )?(?:nahi|nahin) dekha|koi (?:bhi )?(?:nahi|nahin) (?:tha|thi)|koi gawah (?:nahi|nahin))\b/i,
    /कोई (?:भी )?नहीं था|किसी ने (?:भी )?नहीं देखा|कोई गवाह नहीं/
  ];
  // a short "no" or "nobody" counts when the app asked about witnesses
  const BARE_NOBODY_RE = /^(?:(?:no|nope|nahi|nahin|नहीं)[,.\s]+)?(?:no|nope|no one|nobody|none|koi nahi|koi nahin|nahi|nahin|कोई नहीं|नहीं)(?:\s+(?:sir|madam|ji|else))?[.!।]*$/i;
  const EXCEPT_RE = /\b(?:except|but|apart from|other than|besides|only|sirf|lekin|magar)\b|सिर्फ|लेकिन/i;
  const WITNESS_RE = /(witness(?:es)?|eyewitness|gawah|gawaah|saakshi|passer-?by|shopkeeper|security guard|watchman|guard|neighbou?r|people (?:around|were there|saw)|logon ne dekha|logo ne dekha|dukandaar|chai\s?(?:shop|wala)\w*|someone saw|saw (?:it|everything|the whole)|दुकानदार|गवाह|पड़ोसी|चाय ?वाल|गार्ड|चौकीदार| ने देखा)/i;
  // a bare "name is" counts only at the start, so "the shop name is ..." is ignored
  const NAME_RE = /(?:\bmy name is|\bmera naam(?:\s+hai)?|^name is|^naam hai)\s+([A-Za-z]+(?:\s+[A-Za-z]+){0,3})/i;
  const HI_NAME_WORD = '[\\u0900-\\u0963\\u0971-\\u097F]+'; // not the danda
  const NAME_HI_RE = new RegExp('(?:मेरा नाम(?:\\s+है)?|^नाम है)\\s+(' + HI_NAME_WORD + '(?:\\s+' + HI_NAME_WORD + '){0,3})');
  // words that show the sentence has moved past the name
  const NAME_STOP = new Set('and aur i my mera meri main mai from live lives living of at in age is am was but hai hain h hu hoon se ka ki ke son daughter wife phone mobile number और मैं मेरा मेरी से का की के है हूँ हूं रहता रहती फोन मोबाइल'.split(' '));
  // an Indian mobile number, with or without +91 or 0, however it is spaced.
  // Longer digit groups (Aadhaar, card numbers) are left alone.
  const CONTACT_RE = /(?<!\d|\d{4}[\s-])(?:\+\s?91[\s-]*|91[\s-]*|0)?([6-9](?:[\s-]?\d){9})(?![\s-]?\d)/;
  const NO_NUMBER_RE = /^(?:no|nope|none|nahi|nahin|नहीं)[.!।]*$/i;
  // questions where a plain "no" means "leave it out"
  const OPTIONAL_KEYS = ['contact', 'relative', 'address'];
  const RELATIVE_RE = /\b(?:father|husband)(?:['’]s|s)? name is\s+([A-Za-z]+(?:\s+[A-Za-z]+){0,2})/i;
  const ADDRESS_RE = /\b(?:my address is|i (?:live|stay|reside) (?:at|in))\s+([^.?!]+)/i;
  const RELATIVE_HI_RE = new RegExp('(?:पिता|पिताजी|पति)(?:\\s*जी)?\\s+का\\s+नाम\\s+(?:है\\s+)?(' + HI_NAME_WORD + '(?:\\s+' + HI_NAME_WORD + '){0,3})');
  const ADDRESS_HI_RES = [/मेरा पता\s+(?:है\s+)?(.+?)(?:\s+है)?\s*[।.?!]*$/, /मैं\s+(.+?)\s+में\s+(?:रहता|रहती)\s+(?:हूँ|हूं)/];
  // words around a direct answer that are not part of it
  const ANSWER_LEAD = {
    relative: /^(?:(?:(?:it is|it['’]s)\s+)?(?:(?:my|his|her)\s+)?(?:father|husband)(?:['’]s|s)? name is\s+|(?:मेरे\s+)?(?:पिता|पिताजी|पति)(?:\s*जी)?\s+का\s+नाम\s+)/i,
    address: /^(?:(?:it is|it['’]s)\s+|my address is\s+|i (?:live|stay|reside) (?:at|in)\s+|मेरा पता\s+(?:है\s+)?)/i
  };
  const SKIP_RE = /\b(?:don'?t know|do not know|don'?t remember|do not remember|can'?t remember|cannot remember|not sure|no idea|pata nahi|pata nahin|nahi pata|nahin pata|yaad nahi|yaad nahin|skip)\b|नहीं पता|पता नहीं|याद नहीं/gi;
  // words that may surround "I don't know" without adding any information
  const SKIP_FILLER = new Set('i we am m is are was it its that this the a an sorry no sir madam maam ji really exactly actually at all about any anything clearly properly now right yet one question time name my mera number phone place person people who where when what mujhe muje hume humein hai h hain ho tha abhi bilkul kuch um uh hmm oh well please मुझे हमें है कुछ अभी जी'.split(' '));

  function sentenceAround(text, index) {
    const parts = text.split(/(?<=[.!?।])\s+/);
    let pos = 0;
    for (const p of parts) {
      if (index >= pos && index < pos + p.length + 1) return clean(p);
      pos += p.length + 1;
    }
    return clean(text);
  }

  function trimWords(raw) {
    const words = clean(raw).split(' ');
    const out = [];
    for (let i = 0; i < words.length; i++) {
      const w = words[i].replace(/[.,;]+$/, '');
      if (i > 0 && PLACE_STOP.has(w.toLowerCase())) break;
      if (i > 0 && /^\d/.test(w) && !PLACE_NUMBERED.has(out[i - 1].toLowerCase())) break;
      out.push(w);
      if (/\.$/.test(words[i]) && w.length > 3) break; // end of a sentence, not "No." or "Rd."
    }
    return out.join(' ');
  }

  // true when the thing that is "missing" is property, not a person
  function isThingMissing(text) {
    return MISSING_RE.test(text) && !PERSON_MISSING_RE.test(text) &&
      !!(lostItems(text).kept.length || affirmedThing(text, VEHICLE_RE) || affirmedThing(text, HI_VEHICLE_RE));
  }

  function findIncident(text) {
    const said = (re) => !!affirmed(text, re, INCIDENT_DENIED_BEFORE_RE, INCIDENT_DENIED_AFTER_RE);
    const thing = isThingMissing(text);
    for (const [label, re] of INCIDENTS) {
      if (label === 'Missing person' && thing) continue;
      if (said(re) || (label === 'Lost property' && thing && said(MISSING_RE))) return label;
    }
    return null;
  }

  function findWhen(text, targeted) {
    const t = text.normalize('NFC'); // so Hindi nukta letters match either way they are typed
    const parts = {};
    const days = unique((t.match(DAY_RE) || []).map(clean));
    const dates = unique((t.match(DATE_RE) || []).map(clean));
    const day = unique(days.concat(dates));
    if (day.length) parts.day = day.join(' ');
    const clocks = CLOCK_RES.concat(targeted ? ASKED_CLOCK_RES : UNASKED_CLOCK_RES);
    for (const re of clocks) {
      const m = t.match(re);
      if (m) { parts.time = clean(m[0]); break; }
    }
    if (!parts.day && !parts.time) return null;
    return { parts, value: joinWhen(parts) };
  }

  function joinWhen(parts) {
    return [parts.day, parts.time].filter(Boolean).join(', ');
  }

  // Combine a new day or time with what is already recorded. Without overwrite,
  // a later answer may only fill a gap.
  function mergeWhen(old, found, overwrite) {
    const parts = Object.assign({}, old);
    ['day', 'time'].forEach((k) => {
      const next = found && found[k];
      if (!next || (parts[k] && !overwrite)) return;
      if (k === 'day' && parts.day) {
        if (parts.day.toLowerCase().includes(next.toLowerCase())) return; // "raat" adds nothing to "kal raat"
        if (!clean(next.replace(PART_OF_DAY_RE, ''))) {
          // only "evening" or similar: keep the date that was already given
          const date = clean(parts.day.replace(PART_OF_DAY_RE, ''));
          parts.day = date && !/^(last|this)$/i.test(date) ? date + ' ' + next : next;
          return;
        }
      }
      parts[k] = next;
    });
    return parts;
  }

  // The app asked for the time and could not read it: keep the words themselves.
  function timeAsSpoken(old, text) {
    const time = fallback('when', text).value;
    const day = old && old.day;
    if (!day || time.toLowerCase().includes(day.toLowerCase())) return { parts: { time }, value: time };
    const parts = { day, time };
    return { parts, value: day.toLowerCase().includes(time.toLowerCase()) ? day : joinWhen(parts) };
  }

  function englishPlace(text) {
    let atPlace = null;
    for (const m of text.matchAll(EN_PREP_RE)) {
      const prep = m[1].toLowerCase();
      const rest = text.slice(m.index + m[0].length);
      const raw = rest.match(EN_PHRASE_RE);
      if (!raw || TIME_START_RE.test(rest)) continue;
      const phrase = trimWords(raw[0]);
      if (!phrase || /^(the|a|an|that|this)$/i.test(phrase) || NOT_A_PLACE_RE.test(phrase)) continue;
      if (prep === 'at' && (NOT_AFTER_AT_RE.test(phrase) || LOOKING_RE.test(text.slice(0, m.index)))) continue;
      const place = clean(m[1] + ' ' + phrase);
      if (prep !== 'at') return place; // "near X" says more than "at X"
      atPlace = atPlace || place;
    }
    return atPlace;
  }

  function findWhere(text) {
    const m = text.match(HINGLISH_PLACE_RE) || text.match(HINDI_PLACE_RE);
    if (m) {
      let words = clean(m[1]).split(' ');
      // drop a time that came just before the place ("nau baje station ke paas")
      const baje = Math.max(words.lastIndexOf('baje'), words.lastIndexOf('बजे'));
      if (baje >= 0 && baje < words.length - 1) words = words.slice(baje + 1);
      while (words.length > 1 && PLACE_LEAD.has(words[0].toLowerCase())) words.shift();
      return words.join(' ') + ' ' + m[2];
    }
    return englishPlace(text);
  }

  function findSuspects(text) {
    const bits = [];
    let m = text.match(COUNT_RE) || text.match(HI_COUNT_RE);
    if (m) bits.push(clean(m[0]));
    else {
      m = text.match(SINGLE_RE);
      if (m) bits.push(clean(m[0]));
    }
    const clothes = unique((text.match(CLOTHES_RE) || []).concat(text.match(HI_CLOTHES_RE) || []).map(clean));
    const clothesWords = clothes.join(' ').toLowerCase();
    const traits = unique((text.match(TRAITS_RE) || []).concat(text.match(HI_TRAITS_RE) || []).map(clean)).filter((t) => !clothesWords.includes(t.toLowerCase()));
    const all = bits.concat(clothes, traits);
    return all.length ? all.join('; ') : null;
  }

  function findVehicle(text) {
    const m = affirmedThing(text, VEHICLE_RE) || affirmedThing(text, HI_VEHICLE_RE);
    const plate = text.match(PLATE_RE);
    if (!m && !plate) return null;
    const bits = [];
    if (m) bits.push(clean(m[0]));
    if (plate) bits.push('number ' + clean(plate[1]));
    return bits.join(', ');
  }

  // items the speaker named (kept) and items they said it was not (denied)
  function lostItems(text) {
    const kept = [];
    const denied = [];
    const sort = (re, name) => {
      const all = allMatches(text, re);
      const yes = affirmedThing(text, re);
      if (yes) kept.push(name(yes));
      else all.forEach((m) => denied.push(name(m)));
    };
    for (const [label, re] of ITEMS) sort(re, () => label);
    sort(OWN_VEHICLE_RE, (m) => m[1].toLowerCase());
    sort(HI_OWN_VEHICLE_RE, (m) => HI_VEHICLES[m[1]]);
    sort(AMOUNT_RE, (m) => 'amount ₹' + (m[1] || m[2]));
    return { kept: unique(kept), denied: unique(denied) };
  }

  function findLost(text) {
    const { kept } = lostItems(text);
    return kept.length ? kept.join(', ') : null;
  }

  function findWitnesses(text, targeted) {
    if (targeted && BARE_NOBODY_RE.test(text)) return 'None reported';
    for (const re of NOBODY_RES) {
      const m = text.match(re);
      if (!m) continue;
      // "no one saw it except my brother" does name a witness
      const rest = text.slice(m.index + m[0].length).split(/[.!?।]/)[0];
      return EXCEPT_RE.test(rest) ? sentenceAround(text, m.index) : 'None reported';
    }
    const m = text.match(WITNESS_RE);
    if (m) return sentenceAround(text, m.index);
    return null;
  }

  // The new value of "lost" or "witnesses" after a spoken correction.
  // rejected = the complainant answered "no" to the read-back.
  function correctList(key, oldValue, text, rejected) {
    const t = clean(text);
    const adding = ADDING_RE.test(t);
    if (key === 'witnesses') {
      const next = findWitnesses(t);
      if (!next) return oldValue || '';
      // a witness correction replaces, unless it adds one more person
      if (!adding || !oldValue || next === 'None reported' || oldValue === 'None reported') return next;
      return unique([oldValue, next]).join(', ');
    }
    const { kept, denied } = lostItems(t);
    const replace = !adding && kept.length > 0 && (ONLY_RE.test(t) || (!!rejected && RESTATES_RE.test(t)));
    const newAmount = kept.some((v) => v.startsWith('amount '));
    // split on comma and space, so "₹5,000" stays whole
    const old = replace || !oldValue ? [] : oldValue.split(/,\s+/)
      .filter((v) => !denied.includes(v) && !(newAmount && v.startsWith('amount ')));
    return unique(old.concat(kept)).join(', ');
  }

  function findName(text) {
    const m = text.match(NAME_RE) || text.match(NAME_HI_RE);
    if (!m) return null;
    return cutName(m[1]);
  }

  // up to three words, stopping where the sentence moves on
  function cutName(raw) {
    const parts = clean(raw).split(' ');
    const end = parts.findIndex((w) => NAME_STOP.has(w.toLowerCase()));
    return parts.slice(0, end < 0 ? 3 : Math.min(end, 3)).join(' ') || null;
  }

  function findContact(text) {
    const ascii = text.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));
    const m = ascii.match(CONTACT_RE);
    return m ? m[1].replace(/\D/g, '') : null;
  }

  // Main entry. opts.targeted = the field the app just asked about.
  function extract(text, opts) {
    opts = opts || {};
    const t = clean(text).normalize('NFC');
    const out = {};
    if (!t) return out;

    const incident = findIncident(t);
    if (incident) out.incident = { value: incident };

    const when = findWhen(t, opts.targeted === 'when');
    if (when) out.when = when;

    // the complainant's home is not the place of the incident
    const where = findWhere([ADDRESS_RE, ...ADDRESS_HI_RES].reduce((rest, re) => rest.replace(re, ' '), t));
    if (where) out.where = { value: where };

    const suspects = findSuspects(t);
    if (suspects) out.suspects = { value: suspects };

    const vehicle = findVehicle(t);
    if (vehicle) out.vehicle = { value: vehicle };

    const lost = findLost(t);
    if (lost) out.lost = { value: lost };

    const witnesses = findWitnesses(t, opts.targeted === 'witnesses');
    if (witnesses) out.witnesses = { value: witnesses };

    const relative = t.match(RELATIVE_RE);
    if (relative) out.relative = { value: relative[1] };
    const relativeHi = t.match(RELATIVE_HI_RE);
    if (relativeHi) out.relative = { value: cutName(relativeHi[1]) };
    const address = [ADDRESS_RE, ...ADDRESS_HI_RES].map((re) => t.match(re)).find(Boolean);
    if (address) out.address = { value: clean(address[1]) };

    const name = findName(t);
    if (name) out.complainant = { value: name };

    const contact = findContact(t);
    if (contact) out.contact = { value: contact };

    return out;
  }

  // When the app asked about one field and the rules found nothing,
  // keep the answer exactly as spoken. Never guess.
  function fallback(key, text) {
    let v = clean(text).normalize('NFC').replace(/[.]+$/, '');
    if (ANSWER_LEAD[key]) v = v.replace(/।+$/, '').replace(ANSWER_LEAD[key], '').replace(/\s+(?:है|हैं)$/, '');
    if (key === 'when') return { parts: { time: v }, value: v };
    return { value: v };
  }

  // a skip only when the reply says nothing besides "I don't know".
  // key = the field asked about: a plain "no" is enough to skip an optional detail.
  function isSkip(text, key) {
    const t = clean(text).replace(/’/g, "'");
    if (OPTIONAL_KEYS.includes(key) && NO_NUMBER_RE.test(t)) return true;
    const rest = t.replace(SKIP_RE, ' ');
    if (rest === t) return false;
    return rest.toLowerCase().split(/[^\p{L}\p{M}\p{N}']+/u).filter(Boolean).every((w) => SKIP_FILLER.has(w));
  }

  // Which fields the app must still collect for this kind of incident.
  function requiredKeys(fields) {
    const inc = fields.incident && fields.incident.value;
    const keys = [];
    if (!inc) keys.push('incident');
    keys.push('when', 'where');
    if (inc === 'Snatching' || inc === 'Theft') keys.push('suspects', 'lost');
    else if (inc === 'Lost property' || inc === 'Fraud / cyber') keys.push('lost');
    else if (inc === 'Assault' || inc === 'Threat') keys.push('suspects');
    keys.push('witnesses', 'complainant', 'contact', 'relative', 'address');
    return keys;
  }

  function isComplete(key, field) {
    if (!field) return false;
    if (field.status === 'skipped') return true;
    if (key === 'when') return !!(field.parts && field.parts.time);
    return !!field.value;
  }

  function missingKeys(fields) {
    return requiredKeys(fields).filter((k) => !isComplete(k, fields[k]));
  }

  // A reply is a "yes" only if it has at least one AGREE word and nothing
  // outside AGREE and FILLER. Anything more may be a correction.
  const AGREE = new Set('yes yeah yep yup correct right ok okay sure fine haan han haa ha ji sahi theek thik bilkul हाँ हां जी सही ठीक बिल्कुल बिलकुल हांजी हाँजी'.split(' '));
  const FILLER = new Set('that thats it its is all everything this sounds please thank you hai sab है सब यह ये वह तो जानकारी'.split(' '));
  // opening words that can be dropped from the front of a correction
  const ACK = new Set('yes yeah yep yup ok okay sure haan han haa ha ji हाँ हां जी'.split(' '));
  // \p{M} keeps Devanagari vowel signs inside their word
  const FIRST_WORD_RE = /^[^\p{L}\p{M}\p{N}]*([\p{L}\p{M}\p{N}]+)[^\p{L}\p{M}\p{N}]*/u;

  function isAgreement(text) {
    const words = text.toLowerCase().replace(/['’]/g, '').split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
    return words.some((w) => AGREE.has(w)) && words.every((w) => AGREE.has(w) || FILLER.has(w));
  }

  function dropAck(text) {
    let rest = text;
    let m = rest.match(FIRST_WORD_RE);
    while (m && ACK.has(m[1].toLowerCase())) {
      rest = rest.slice(m[0].length);
      m = rest.match(FIRST_WORD_RE);
    }
    return rest;
  }

  const NO_RE = /^(no|nope|nahi|nahin|na|wrong|galat)\b|^(नहीं|नही|गलत)/i;
  const isRejection = (text) => NO_RE.test(clean(text));

  // Read the reply to "Is that correct?".
  function classifyReply(text) {
    const t = clean(text);
    const but = /\b(but|lekin|magar|however|except)\b|लेकिन|मगर/i;
    if (isAgreement(t)) return { yes: true, correction: '' };
    // "yes, but ..." : only what follows "but" is the correction
    const m = t.match(but);
    if (m && isAgreement(t.slice(0, m.index))) {
      return { yes: false, correction: clean(t.slice(m.index + m[0].length).replace(/^[,\s]+/, '')) };
    }
    if (NO_RE.test(t)) {
      const rest = clean(t.replace(NO_RE, '').replace(/^[,\s.]+/, ''));
      return { yes: false, correction: rest.length > 3 ? rest : '' };
    }
    return { yes: false, correction: dropAck(t) };
  }

  // ---- how stored details look to a Hindi speaker. Stored values stay as they are. ----
  const HINDI_LABELS = {
    incident: 'घटना का प्रकार', when: 'समय', where: 'जगह', suspects: 'शामिल व्यक्ति', vehicle: 'वाहन',
    lost: 'खोया या चोरी', witnesses: 'गवाह', complainant: 'आपका नाम', contact: 'फ़ोन नंबर',
    relative: 'पिता या पति का नाम', address: 'आपका पता'
  };
  const HINDI_VALUES = {
    Snatching: 'छीनाझपटी', Theft: 'चोरी', 'Fraud / cyber': 'धोखाधड़ी', Assault: 'मारपीट', Threat: 'धमकी',
    'Missing person': 'लापता व्यक्ति', 'Road accident': 'सड़क दुर्घटना', 'Lost property': 'खोया सामान',
    'None reported': 'किसी ने नहीं देखा', 'Not provided': 'नहीं बताया',
    phone: 'फ़ोन', wallet: 'पर्स', 'gold chain': 'सोने की चेन', jewellery: 'गहने', bag: 'बैग', laptop: 'लैपटॉप',
    watch: 'घड़ी', cash: 'नकद', 'documents or cards': 'दस्तावेज़ या कार्ड', keys: 'चाबी', bike: 'बाइक',
    motorcycle: 'मोटरसाइकिल', scooter: 'स्कूटर', car: 'कार'
  };
  function localize(key, value) {
    const known = (v) => (Object.prototype.hasOwnProperty.call(HINDI_VALUES, v) ? HINDI_VALUES[v] : v);
    const text = String(value || '');
    if (key === 'lost') return text.split(/,\s+/).map((v) => known(v).replace(/^amount /, 'रकम ')).join(', ');
    return known(text).replace('time not known', 'समय पता नहीं');
  }

  return { HINDI_LABELS, localize, FIELD_ORDER, LABELS, extract, fallback, mergeWhen, timeAsSpoken, correctList, isSkip, isRejection, requiredKeys, isComplete, missingKeys, classifyReply };
});
