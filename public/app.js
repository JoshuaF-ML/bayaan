/* Bayaan front end: the voice flow, the fields, and the officer report. */
(function () {
  'use strict';

  const X = window.BayaanExtract;
  const F = window.BayaanFIR;
  const $ = (id) => document.getElementById(id);
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  // ---------- words the app says ----------
  const T = {
    en: {
      start: 'Please tell me what happened, in your own words.',
      q: {
        incident: 'What kind of incident was this?',
        when: 'When did this happen?',
        whenTime: 'What time did this happen?',
        where: 'Where did this happen?',
        suspects: 'Can you describe the person or people involved?',
        lost: 'What was taken or lost?',
        witnesses: 'Was anyone else there who saw it?',
        complainant: 'May I have your name?',
        contact: 'What phone number can we reach you on?',
        relative: "What is your father's or husband's name?",
        address: 'What is your address?'
      },
      pressFinish: 'Press Finish when you have said everything.',
      ui: {
        details: 'Details noted', progress: (n, left) => n + ' noted' + (left ? ', ' + left + ' to go' : ''),
        notYet: 'Not yet', heard: 'Last answer: ', listening: 'Listening… speak now.',
        typeNow: 'Type your answer below and press Send.', typeBox: 'Or type the answer here', send: 'Send',
        history: 'Conversation so far', app: 'Bayaan', person: 'Complainant', micAgain: 'Speak again',
        demo: 'Demo: the complainant answers by script.',
        silent: 'I could not hear anything. Type below, or press Speak again.',
        blocked: 'The microphone is blocked. Type your answer below, or allow the microphone and press Speak again.'
      },
      check: 'Is this correct?',
      checkSub: 'Look at the details. Say yes, or say what to change.',
      buttons: { yes: ['Yes, it is correct', 'Yes'], change: ['No, change something', 'No'], skip: ['I do not know', 'I do not know'] },
      readIntro: 'I will read it back.',
      confirm: 'Is that correct?',
      whatChange: 'What should I change?',
      updated: 'Updated:',
      removed: 'nothing recorded now',
      allOk: 'Is everything correct now?',
      done: 'Thank you. An officer will now review this report.',
      notConfirmed: 'I could not confirm these details with you. An officer will now check them with you.',
      noHear:'I did not hear anything. Please try again, or type below.',
      noMatch: 'I have kept your words, but I could not tell which detail to change. Please say that detail again, for example: the time was nine thirty.',
      noRead: 'Nothing recorded yet.'
    },
    hi: {
      start: 'कृपया अपनी बात अपने शब्दों में बताइए। क्या हुआ?',
      q: {
        incident: 'यह किस तरह की घटना थी?',
        when: 'यह कब हुआ?',
        whenTime: 'यह कितने बजे हुआ?',
        where: 'यह कहाँ हुआ?',
        suspects: 'क्या आप उस व्यक्ति या उन लोगों का हुलिया बता सकते हैं?',
        lost: 'क्या चीज़ चोरी हुई या खोई?',
        witnesses: 'क्या वहाँ किसी और ने यह देखा?',
        complainant: 'आपका नाम क्या है?',
        contact: 'आपसे किस फ़ोन नंबर पर संपर्क करें?',
        relative: 'आपके पिता या पति का नाम क्या है?',
        address: 'आपका पता क्या है?'
      },
      readIntro: 'मैं दोबारा पढ़ता हूँ।',
      confirm: 'क्या यह सही है?',
      check: 'क्या यह सही है?',
      checkSub: 'जानकारी देखिए। हाँ कहिए, या बताइए क्या बदलना है।',
      ui: {
        details: 'दर्ज जानकारी', progress: (n, left) => n + ' दर्ज' + (left ? ', ' + left + ' बाकी' : ''),
        notYet: 'अभी नहीं', heard: 'आपका जवाब: ', listening: 'सुन रहे हैं… अब बोलिए।',
        typeNow: 'अपना जवाब नीचे लिखिए और भेजिए।', typeBox: 'या अपना जवाब यहाँ लिखिए', send: 'भेजें',
        history: 'अब तक की बातचीत', app: 'बयान', person: 'शिकायतकर्ता', micAgain: 'फिर से बोलिए',
        demo: 'डेमो: जवाब पहले से लिखे हैं।',
        silent: 'कुछ सुनाई नहीं दिया। नीचे लिखिए, या फिर से बोलिए दबाइए।',
        blocked: 'माइक बंद है। अपना जवाब नीचे लिखिए, या माइक चालू करके फिर से बोलिए दबाइए।'
      },
      buttons: { yes: ['हाँ, सही है', 'हाँ'], change: ['नहीं, बदलना है', 'नहीं'], skip: ['पता नहीं', 'पता नहीं'] },
      whatChange: 'क्या बदलना है?',
      updated: 'बदला गया:',
      removed: 'अब कुछ दर्ज नहीं',
      allOk: 'क्या अब सब सही है?',
      done: 'धन्यवाद। अब एक अधिकारी इस रिपोर्ट को देखेंगे।',
      notConfirmed: 'इन बातों की पुष्टि नहीं हो पाई। अब एक अधिकारी आपके साथ इन्हें जाँचेंगे।',
      noHear: 'मुझे कुछ सुनाई नहीं दिया। कृपया फिर से बोलिए, या नीचे लिखिए।',
      noMatch: 'मैंने आपके शब्द रख लिए हैं, लेकिन समझ नहीं पाया कि क्या बदलना है। कृपया वह बात दोबारा बताइए, जैसे: समय साढ़े नौ बजे था।',
      noRead: 'अभी तक कुछ दर्ज नहीं हुआ।'
    }
  };

  const HINDI_DEMO = [
    'कल रात मेरा फोन छीन लिया गया, बस स्टैंड के पास। दो लड़के बाइक पर थे।',
    'रात साढ़े नौ बजे।',
    'एक चाय वाले ने देखा।',
    'मेरा नाम रमेश कुमार है।',
    'मेरा नंबर 98765 43210 है।',
    'मेरे पिता का नाम सुरेश कुमार है।',
    'मैं करोल बाग में रहता हूँ।',
    'हाँ, लेकिन वह काली बाइक थी।',
    'हाँ।'
  ];

  const DEMO_SCRIPT = [
    'Yesterday my phone was snatched near the bus stand. Two men on a bike took it.',
    'Around nine thirty at night.',
    'A tea shop owner saw it.',
    'My name is Ramesh Kumar.',
    'My number is 98765 43210.',
    "My father's name is Suresh Kumar.",
    'I live at 12 Park Street, Karol Bagh.',
    'Yes, but it was a black bike.',
    'Yes.'
  ];

  // ---------- state ----------
  const S = {
    lang: 'en-IN',
    mode: 'idle', // idle | mic | typed | demo
    fields: {},
    utterances: [],
    run: 0,
    script: [],
    asking: null, // field the app is asking about now
    clip: null, // audio being recorded for the next answer
    lastClip: null, // audio of the answer just heard
    finishing: false, // Finish was pressed in a record-only session
    pressed: null, // answer given with a button instead of by voice
    officer: null,
    receivedAt: null, // when this statement started
    entry: {} // what the officer types for this FIR
  };
  // station and officer details stay for the next complaint; nothing is saved to disk
  const STATION_KEYS = ['district', 'station', 'officerName', 'officerRank', 'officerNumber'];
  const station = {};
  const entry = () => Object.assign({}, S.entry, station);

  let waiter = null; // resolves with the next thing the complainant says
  let queued = null; // a typed answer sent before the app finished asking
  let rec = null; // active speech recognizer
  let recorder = null; // active audio recorder for the current answer
  let micStream = null; // promise of the microphone stream
  let listening = false;
  const FINISH = Symbol('finish');
  const SORTED_LANG_RE = /^(en|hi)/; // languages the rules can sort into fields

  const hindi = () => S.lang.startsWith('hi');
  const tt = () => (hindi() ? T.hi : T.en);
  // how a detail is named and shown to the complainant
  const labelFor = (key) => (hindi() ? X.HINDI_LABELS[key] : X.LABELS[key]);
  const shownValue = (key, value) => (hindi() ? X.localize(key, value) : value);
  function useLanguageOnScreen() {
    const words = tt().ui;
    $('typeBox').placeholder = words.typeBox;
    $('sendBtn').textContent = words.send;
    $('historyTitle').textContent = words.history;
    $('micAgain').textContent = words.micAgain;
    $('talk').lang = hindi() ? 'hi' : 'en';
    $('fieldsCard').lang = hindi() && document.body.dataset.screen === 'statement' ? 'hi' : 'en';
  }
  const cancelled = (token) => token !== S.run;

  // ---------- small helpers ----------
  function setStatus(text, recording) {
    const el = $('status');
    el.textContent = text;
    el.classList.toggle('rec', !!recording);
    $('talk').classList.toggle('rec', !!recording); // lights up the microphone
    if (document.body.dataset.screen === 'review') $('reviewNote').textContent = text;
  }
  // the current question, large enough for the complainant to read
  function showPrompt(text, sub) {
    const p = $('prompt');
    p.textContent = text;
    p.classList.toggle('long', text.length > 90);
    $('promptSub').textContent = sub || '';
  }
  // progress bar: 1 statement, 2 check, 3 officer review
  function showStep(n) {
    document.body.dataset.step = n;
  }
  // one screen per stage: start, statement or review
  function showScreen(name) {
    document.body.dataset.screen = name;
    if (name === 'review') fillForm();
    $('resetBtn').textContent = name === 'review' ? 'New complaint' : 'Start over';
    $('fields-h').textContent = name === 'review' ? 'From the complainant' : tt().ui.details;
    render();
    window.scrollTo(0, 0);
  }
  // which quick-answer buttons to offer: 'field', 'confirm' or none
  function offer(kind) {
    $('talk').dataset.ask = kind || '';
  }
  function showLive(text) {
    $('live').textContent = text || '';
  }
  function bubble(who, text) {
    const div = document.createElement('div');
    div.className = 'bubble ' + who;
    const small = document.createElement('small');
    small.textContent = who === 'app' ? tt().ui.app : tt().ui.person;
    const p = document.createElement('div');
    p.textContent = text;
    div.append(small, p);
    $('log').appendChild(div);
    $('log').scrollTop = $('log').scrollHeight;
    if (who === 'app') showPrompt(text);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // ---------- speaking ----------
  let speechTurn = 0; // changes whenever speech is stopped
  function hush() {
    speechTurn++;
    try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
  }
  function speakSentence(text) {
    return new Promise((resolve) => {
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = S.lang;
        u.rate = 0.95;
        let done = false;
        const finish = () => { if (!done) { done = true; resolve(); } };
        u.onend = finish;
        u.onerror = finish;
        // some browsers never fire onend; the limit grows with the length of the sentence
        setTimeout(finish, Math.max(15000, text.length * 150));
        window.speechSynthesis.speak(u);
      } catch (e) {
        resolve();
      }
    });
  }
  async function speak(text) {
    const on = $('voiceOut').checked && 'speechSynthesis' in window;
    if (!on) return new Promise((resolve) => setTimeout(resolve, S.mode === 'demo' ? 700 : 150));
    hush();
    const turn = speechTurn;
    // Chrome can cut off long speech, so a long read-back goes one sentence at a time
    for (const sentence of text.split(/(?<=[.।?])\s+/)) {
      if (turn !== speechTurn) return undefined;
      await speakSentence(sentence);
    }
    return undefined;
  }
  // shown = a shorter question for the screen, when the spoken text is long
  async function say(text, token, shown, sub) {
    bubble('app', text);
    if (shown) showPrompt(shown, sub);
    await speak(text);
    if (cancelled(token)) throw new Error('cancelled');
  }

  // ---------- listening ----------
  // open the microphone and prepare a recorder for one answer
  async function openTake() {
    if (!window.MediaRecorder || !navigator.mediaDevices) return null;
    try {
      micStream = micStream || navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks = [];
      const clip = { url: null };
      const take = new MediaRecorder(await micStream);
      take.ondataavailable = (e) => e.data && e.data.size && chunks.push(e.data);
      // fires after stop() returns, so it must not read the shared "recorder"
      take.onstop = () => {
        if (chunks.length) clip.url = URL.createObjectURL(new Blob(chunks, { type: take.mimeType || 'audio/webm' }));
        render();
      };
      return { recorder: take, clip };
    } catch (e) {
      micStream = null;
      return null; // no audio saved; speech recognition may still work
    }
  }
  // switch the microphone off, so the browser's recording indicator goes away
  function releaseMic() {
    if (!micStream) return;
    micStream.then((s) => s.getTracks().forEach((t) => t.stop())).catch(() => {});
    micStream = null;
  }
  function stopClip() {
    try { if (recorder && recorder.state !== 'inactive') recorder.stop(); } catch (e) { /* ignore */ }
    recorder = null;
  }
  function abortRec() {
    listening = false;
    try { if (rec) { rec.onend = null; rec.abort(); } } catch (e) { /* ignore */ }
    rec = null;
    stopClip();
    showLive('');
  }

  async function listen(tries) {
    if (!SR || !waiter || listening) return;
    const asking = waiter;
    listening = true;
    const take = await openTake();
    if (waiter !== asking) { // answered by typing, or reset, while the mic was opening
      if (S.mode === 'idle') releaseMic();
      return;
    }
    S.clip = null;
    if (take) {
      try {
        take.recorder.start();
        recorder = take.recorder;
        S.clip = take.clip;
      } catch (e) { /* no audio for this answer */ }
    }
    let finalText = '';
    let interim = '';
    let error = '';
    rec = new SR();
    rec.lang = S.lang;
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (e) => {
      interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript + ' ';
        else interim += r[0].transcript;
      }
      showLive(finalText + interim);
    };
    rec.onerror = (e) => { error = e.error || 'error'; };
    rec.onend = () => {
      listening = false;
      stopClip();
      const text = (finalText || interim).trim();
      showLive('');
      if (!waiter) return;
      if (text) return deliver(text, true);
      if (S.finishing) return deliver(FINISH, true);
      if (error === 'not-allowed' || error === 'service-not-allowed') {
        S.mode = 'typed';
        setStatus(tt().ui.blocked);
        $('micAgain').hidden = false;
      } else if (tries < 1) {
        bubble('app', tt().noHear);
        listen(tries + 1);
      } else {
        setStatus(tt().ui.silent);
        $('micAgain').hidden = false;
      }
    };
    try {
      rec.start();
      setStatus(tt().ui.listening, true);
      $('micAgain').hidden = true;
    } catch (e) {
      listening = false;
      rec = null;
      stopClip();
    }
  }

  // whoever answers first (microphone, typing, demo script) wins
  function deliver(text, fromMic) {
    if (!waiter) return false;
    const w = waiter;
    waiter = null;
    if (!fromMic) {
      abortRec();
      S.clip = null; // a typed or scripted answer has no audio
    } else { listening = false; rec = null; }
    $('micAgain').hidden = true;
    w(text);
    return true;
  }
  function nextUtterance() {
    return new Promise((resolve) => {
      if (queued) { // the person answered while the app was still speaking
        const t = queued;
        queued = null;
        return resolve(t);
      }
      waiter = resolve;
      if (S.mode === 'demo') {
        setStatus(tt().ui.demo);
        setTimeout(() => deliver(S.script.shift() || 'Yes.'), 1400);
      } else if (S.mode === 'mic') {
        listen(0);
      } else {
        setStatus(tt().ui.typeNow);
        $('typeBox').focus();
      }
    });
  }
  async function heard(token) {
    const text = await nextUtterance();
    if (cancelled(token)) throw new Error('cancelled');
    if (text === FINISH) return text;
    // every reply goes on the report exactly as heard, before anything trims it
    S.lastClip = S.clip;
    S.clip = null;
    const button = S.pressed && S.pressed.value === text ? S.pressed.label : null;
    S.pressed = null;
    const said = button ? 'Button pressed: ' + button : text;
    S.utterances.push({ text: said, clip: S.lastClip });
    bubble('you', said);
    $('heard').textContent = tt().ui.heard + said;
    $('heard').hidden = false;
    renderReport();
    return text;
  }

  // ---------- fields ----------
  // a correction can add to, trim or replace the lost items and witnesses
  function correctLists(text, found, clip, rejected) {
    const notes = [];
    ['lost', 'witnesses'].forEach((key) => {
      delete found[key];
      const f = S.fields[key];
      const old = f && f.status !== 'skipped' ? f.value : '';
      const value = X.correctList(key, old, text, rejected);
      if (value === old) return;
      if (value) S.fields[key] = { value, status: 'check', clip, source: 'voice' };
      else delete S.fields[key];
      notes.push(labelFor(key) + ' — ' + (value ? shownValue(key, value) : tt().removed));
    });
    return notes;
  }

  function setField(key, found, clip, replace, asked) {
    const old = S.fields[key];
    let value = found.value;
    let parts = found.parts;
    if (key === 'when') {
      // only the time question or a correction may change a day or time already given
      parts = X.mergeWhen(old && old.parts, found.parts, replace || asked);
      value = [parts.day, parts.time].filter(Boolean).join(', ');
      if (!replace && !asked && old && old.value === value) return null;
    }
    S.fields[key] = { value, parts, status: 'check', clip: clip || (old && old.clip) || null, source: 'voice' };
    return labelFor(key) + ' — ' + shownValue(key, value);
  }

  // sort one answer into the fields; returns notes about what changed
  function absorb(text, opts) {
    opts = opts || {};
    const clip = S.lastClip;
    let notes = [];

    if (opts.targeted && X.isSkip(text, opts.targeted)) {
      const day = opts.targeted === 'when' && S.fields.when && S.fields.when.parts && S.fields.when.parts.day;
      // not knowing the time must not erase the day already given
      S.fields[opts.targeted] = day
        ? { value: day + ', time not known', parts: { day, time: 'time not known' }, status: 'check', clip, source: 'voice' }
        : { value: 'Not provided', status: 'skipped', clip, source: 'voice' };
      render();
      return notes;
    }
    const found = X.extract(text, { targeted: opts.targeted });
    if (opts.targeted && !found[opts.targeted]) found[opts.targeted] = X.fallback(opts.targeted, text);
    // an answer to a personal-detail question fills nothing else
    if (['contact', 'relative', 'address'].includes(opts.targeted)) {
      Object.keys(found).forEach((k) => { if (k !== opts.targeted) delete found[k]; });
    }
    if (opts.replace) notes = correctLists(text, found, clip, opts.rejected);

    Object.keys(found).forEach((key) => {
      const have = S.fields[key] && S.fields[key].value && S.fields[key].status !== 'skipped';
      // an answer fills gaps; only the asked field or a correction may overwrite
      if (have && !opts.replace && key !== opts.targeted && key !== 'when') return;
      const note = setField(key, found[key], clip, opts.replace, key === opts.targeted);
      if (note) notes.push(note);
    });
    render();
    return notes;
  }

  function keepTimeAsSpoken(text) {
    const old = S.fields.when;
    S.fields.when = Object.assign({ status: 'check', source: 'voice' }, old, X.timeAsSpoken(old && old.parts, text));
    render();
  }

  function confirmAll() {
    Object.keys(S.fields).forEach((k) => { if (S.fields[k].status === 'check') S.fields[k].status = 'ok'; });
    render();
  }

  function readBack() {
    const bits = [];
    X.FIELD_ORDER.forEach((k) => {
      const f = S.fields[k];
      if (f && f.value && f.status !== 'skipped') {
        bits.push(labelFor(k).replace(' (suggested)', '') + ': ' + shownValue(k, f.value).replace(/[.।\s]+$/, '') + (hindi() ? '।' : '.'));
      }
    });
    return bits.length ? bits.join(' ') : tt().noRead;
  }

  // ---------- the voice flow ----------
  function finishSession(status) {
    offer('');
    showScreen('review');
    setStatus(status);
    $('confirmBtn').disabled = false;
    S.mode = 'idle';
    $('startBtn').disabled = false;
    $('demoBtn').disabled = false;
    $('lang').disabled = false;
    $('finishBtn').hidden = true;
    $('micAgain').hidden = true;
    releaseMic();
    showStep(3);
  }

  // other languages: keep the words as spoken; the officer fills the fields
  async function recordOnly(token, L) {
    $('finishBtn').hidden = false;
    await say(L.start + ' ' + L.pressFinish, token);
    while (await heard(token) !== FINISH && !S.finishing);
    $('finishBtn').hidden = true;
    await say(L.done, token);
    finishSession('Recorded. In this language the officer fills the fields, then confirms.');
  }

  async function session() {
    const token = ++S.run;
    const L = tt();
    try {
      if (!SORTED_LANG_RE.test(S.lang)) return await recordOnly(token, L);
      await say(L.start, token);
      absorb(await heard(token), {});

      // ask only for what is still missing, one question at a time
      let guard = 0;
      let timeAsks = 0;
      let missing = X.missingKeys(S.fields);
      while (missing.length && guard++ < 14) {
        const key = missing[0];
        const q = key === 'when' && S.fields.when && S.fields.when.parts && S.fields.when.parts.day ? L.q.whenTime : L.q[key];
        S.asking = key;
        render();
        offer('field');
        await say(q, token);
        const answer = await heard(token);
        offer('');
        S.asking = null;
        absorb(answer, { targeted: key });
        // two tries at the time, then keep the words so the other questions still get asked
        if (key === 'when' && ++timeAsks >= 2 && !X.isComplete('when', S.fields.when)) keepTimeAsSpoken(answer);
        missing = X.missingKeys(S.fields);
      }

      // read back; the complainant corrects by voice
      showStep(2);
      render();
      offer('confirm');
      await say(L.readIntro + ' ' + readBack() + ' ' + L.confirm, token, L.check, L.checkSub);
      let done = false;
      guard = 0;
      while (!done && guard++ < 8) {
        const answer = await heard(token);
        offer('');
        const reply = X.classifyReply(answer);
        if (reply.yes) { done = true; break; }
        let correction = reply.correction;
        if (!correction) {
          await say(L.whatChange, token);
          correction = await heard(token);
        }
        const notes = absorb(correction, { replace: true, rejected: X.isRejection(answer) });
        const willListen = guard < 8; // do not ask a question after the last turn
        if (willListen) offer('confirm');
        if (!notes.length) {
          if (willListen) await say(L.noMatch, token);
          continue;
        }
        const changed = L.updated + ' ' + notes.join('; ') + (hindi() ? '।' : '.');
        await say(changed + (willListen ? ' ' + L.allOk : ''), token,
          willListen ? L.allOk : changed, willListen ? changed : '');
      }
      // only a clear yes marks fields as confirmed by the complainant
      if (done) confirmAll();
      await say(done ? L.done : L.notConfirmed, token);
      finishSession(done
        ? 'Done. The officer can now review and confirm the report.'
        : 'Not confirmed by the complainant. The officer must check every amber field before confirming.');
    } catch (e) {
      if (e.message !== 'cancelled') {
        console.error(e);
        abortRec();
        releaseMic();
        setStatus('Something went wrong. Press Start over and try again.');
      }
    }
  }

  // ---------- drawing the screen ----------
  function statusFor(key, required) {
    const f = S.fields[key];
    if (f && f.status === 'ok') return { cls: 'ok', why: f.source === 'officer' ? 'entered by officer' : 'confirmed' };
    if (f && f.status === 'check') return { cls: 'check', why: 'heard, not confirmed' };
    if (f && f.status === 'skipped') return { cls: 'check', why: 'did not know' };
    if (required) return { cls: 'missing', why: 'still needed' };
    return { cls: '', why: 'optional' };
  }

  function render() {
    const required = X.requiredKeys(S.fields);
    const box = $('fields');
    // keep focus if the officer is typing in a field
    const active = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : null;
    box.innerHTML = '';
    X.FIELD_ORDER.forEach((key) => {
      const f = S.fields[key];
      const st = statusFor(key, required.includes(key) && !X.isComplete(key, f));
      const row = document.createElement('div');
      const review = document.body.dataset.screen === 'review';
      const theirs = !review && hindi(); // show Hindi to a Hindi speaker; the officer sees what is stored
      const text = f ? (theirs ? X.localize(key, f.value) : f.value) : '';
      // while speaking, optional details stay out of the way until heard
      const quiet = !f && !required.includes(key);
      row.className = 'field ' + st.cls + (S.asking === key ? ' asking' : '') + (quiet ? ' quiet' : '');
      row.innerHTML =
        '<span class="dot ' + st.cls + '" aria-hidden="true"></span>' +
        '<div class="inner"><label class="name" for="f-' + key + '">' + esc(theirs ? X.HINDI_LABELS[key] : X.LABELS[key]) + '</label>' +
        '<input type="text" id="f-' + key + '" data-key="' + key + '" value="' + esc(text) + '" placeholder="' + (review ? 'Not recorded' : tt().ui.notYet) + '"' +
        (review ? '' : ' readonly tabindex="-1"') + '></div>' +
        (f && f.clip && f.clip.url ? '<button class="play" data-play="' + key + '" title="Play what was said" aria-label="Play audio for ' + esc(X.LABELS[key]) + '">▶</button>' : '<span></span>') +
        '<div class="why">' + esc(st.why) + '</div>';
      box.appendChild(row);
    });
    if (active) { const el = box.querySelector('[data-key="' + active + '"]'); if (el) el.focus(); }
    const noted = X.FIELD_ORDER.filter((k) => S.fields[k] && S.fields[k].value).length;
    const toGo = X.missingKeys(S.fields).length;
    $('progress').textContent = document.body.dataset.screen === 'review' ? T.en.ui.progress(noted, toGo) : tt().ui.progress(noted, toGo);
    renderReport();
  }

  function renderReport() {
    const words = S.utterances.length
      ? '<ol class="words">' + S.utterances.map((u, i) =>
          '<li>' + esc(u.text) + (u.clip && u.clip.url ? ' <button type="button" class="play" data-clip="' + i + '" aria-label="Play recording ' + (i + 1) + '">▶</button>' : '') + '</li>').join('') + '</ol>'
      : '<p class="blank">Nothing recorded yet.</p>';
    $('words').innerHTML = words;
    $('report').innerHTML = F.render({
      fields: S.fields, utterances: S.utterances, receivedAt: S.receivedAt, entry: entry(), reviewed: S.officer
    });
    const gaps = F.missing(entry());
    $('missing').textContent = gaps.length ? 'Still empty: ' + gaps.map((g) => g.label).join(', ') + '.' : '';
    renderPropertyInputs();
    renderSuggestion();
  }

  // one value box for each property row; rebuilt only when the rows change
  function renderPropertyInputs() {
    const value = (key) => (S.fields[key] && S.fields[key].status !== 'skipped' ? S.fields[key].value : '');
    const said = F.statement(S.utterances).join(' ');
    const rows = F.properties(value('lost'), value('vehicle'), said).rows;
    const box = $('propValues');
    const shape = rows.map((r) => r.type + '=' + r.value).join('|');
    if (box.dataset.shape === shape) return;
    box.dataset.shape = shape;
    box.innerHTML = rows.map((r) => {
      const typed = S.entry['value:' + r.type];
      return '<label>Value of ' + esc(r.type.toLowerCase()) + ' (Rs)<input type="number" min="0" data-fir="value:' + esc(r.type) +
        '" value="' + esc(typed !== undefined ? typed : r.value) + '"></label>';
    }).join('');
  }

  // offer the date and time worked out from the spoken words; the officer decides
  function spokenWhen() {
    if (!S.fields.when || !S.receivedAt) return null;
    const s = F.suggestWhen(S.fields.when.value, S.receivedAt);
    const used = (!s.date || S.entry.dateFrom === s.date) && (!s.time || S.entry.timeFrom === s.time);
    return used ? null : s;
  }
  function renderSuggestion() {
    const s = spokenWhen();
    $('suggestBtn').hidden = !s;
    if (s) {
      $('suggestBtn').textContent = 'Use from "' + S.fields.when.value + '": ' +
        [s.date && 'date ' + F.showDate(s.date), s.time && 'time ' + s.time].filter(Boolean).join(', ');
    }
  }

  function fillForm() {
    const values = entry();
    document.querySelectorAll('#firForm [data-fir]').forEach((el) => {
      const v = values[el.dataset.fir];
      if (v !== undefined) el.value = v;
      else if (el.tagName === 'SELECT') el.selectedIndex = 0;
      else if (!el.dataset.fir.startsWith('value:')) el.value = '';
    });
  }

  // any change after the officer's confirmation removes it
  function dropConfirmation() {
    if (!S.officer) return;
    S.officer = null;
    $('confirmBtn').disabled = false;
    setStatus('The draft changed after it was confirmed. The officer must confirm it again.');
  }

  function printDraft(asPdf) {
    const title = document.title;
    if (asPdf) { // the browser suggests the page title as the file name
      const name = S.fields.complainant && S.fields.complainant.value;
      document.title = F.fileName(name, S.receivedAt || new Date());
      window.addEventListener('afterprint', () => { document.title = title; }, { once: true });
    }
    window.print();
  }

  function playClip(clip) {
    if (clip && clip.url) new Audio(clip.url).play();
  }

  // ---------- reset ----------
  function reset(keepStatus) {
    S.run++;
    waiter = null;
    queued = null;
    abortRec();
    releaseMic();
    hush();
    S.fields = {};
    S.utterances = [];
    S.script = [];
    S.clip = null;
    S.lastClip = null;
    S.asking = null;
    S.finishing = false;
    S.pressed = null;
    S.officer = null;
    S.mode = 'idle';
    document.body.dataset.mode = 'idle';
    $('heard').hidden = true;
    $('reviewNote').textContent = '';
    S.receivedAt = null;
    S.entry = {};
    $('propValues').dataset.shape = '-';
    offer('');
    $('log').innerHTML = '';
    $('confirmBtn').disabled = true;
    $('startBtn').disabled = false;
    $('demoBtn').disabled = false;
    $('micAgain').hidden = true;
    $('finishBtn').hidden = true;
    $('lang').disabled = false;
    $('talk').classList.remove('rec');
    showPrompt('');
    showStep(0);
    if (!keepStatus) setStatus('');
    showScreen('start');
  }

  // ---------- buttons ----------
  function begin(mode) {
    reset(true);
    S.mode = mode;
    document.body.dataset.mode = mode;
    S.receivedAt = new Date();
    $('startBtn').disabled = true;
    $('demoBtn').disabled = true;
    if (mode === 'demo') S.script = (hindi() ? HINDI_DEMO : DEMO_SCRIPT).slice();
    $('lang').disabled = true; // one language for the whole session
    const words = tt().buttons;
    Object.keys(words).forEach((k) => { $(k + 'Btn').textContent = words[k][0]; });
    showStep(1);
    showScreen('statement');
    useLanguageOnScreen();
    session();
  }

  $('startBtn').addEventListener('click', () => {
    if (SR) begin('mic');
    else {
      setStatus('This browser has no built-in speech recognition (use Chrome or Edge). You can type your answers instead.');
      begin('typed');
    }
  });
  $('demoBtn').addEventListener('click', () => begin('demo'));
  $('resetBtn').addEventListener('click', () => {
    if (S.utterances.length && !window.confirm('Clear this complaint? Everything recorded will be lost.')) return;
    reset(false);
  });
  ['yes', 'change', 'skip'].forEach((k) => $(k + 'Btn').addEventListener('click', () => {
    const [label, value] = tt().buttons[k];
    S.pressed = { label, value };
    offer('');
    if (!deliver(value, false)) {
      queued = value; // pressed while the app was still speaking: stop and move on
      hush();
    }
  }));
  $('micAgain').addEventListener('click', () => { S.mode = SR ? 'mic' : 'typed'; if (waiter) listen(0); });
  $('finishBtn').addEventListener('click', () => {
    if ($('typeBox').value.trim()) $('typeForm').requestSubmit(); // keep what was typed but not sent
    S.finishing = true;
    // stopping lets the recognizer hand over what is being said right now
    if (rec) rec.stop();
    else if (!deliver(FINISH, false) && !queued) queued = FINISH;
  });

  $('typeForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('typeBox').value.trim();
    if (!text) return;
    $('typeBox').value = '';
    if (deliver(text, false)) return;
    if (S.mode !== 'idle') queued = text; // keep it for the next question
    else setStatus('Press Start first, then answer here.');
  });

  document.querySelectorAll('.langs button').forEach((b) => b.addEventListener('click', () => {
    $('lang').value = b.dataset.lang;
    $('lang').dispatchEvent(new Event('change'));
  }));

  $('lang').addEventListener('change', () => {
    S.lang = $('lang').value;
    document.querySelectorAll('.langs button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === S.lang)));
    const hint = $('langHint');
    hint.textContent = SORTED_LANG_RE.test(S.lang)
      ? ''
      : 'Your words are recorded and kept as heard, with no follow-up questions. Only English and Hindi are sorted into fields, so the officer fills them for this language. Press Finish when done.';
  });

  $('fields').addEventListener('input', (e) => {
    const key = e.target.dataset && e.target.dataset.key;
    if (!key) return;
    const v = e.target.value;
    if (!v) delete S.fields[key];
    else S.fields[key] = Object.assign({}, S.fields[key], { value: v, status: 'ok', source: 'officer', parts: key === 'when' ? { time: v } : undefined });
    dropConfirmation(); // the officer's confirmation covered the old text only
    renderReport();
    const row = e.target.closest('.field');
    row.className = 'field ' + (v ? 'ok' : 'missing');
    row.querySelector('.dot').className = 'dot ' + (v ? 'ok' : 'missing');
    row.querySelector('.why').textContent = v ? 'entered by officer' : 'cleared by officer';
  });
  $('fields').addEventListener('click', (e) => {
    const key = e.target.dataset && e.target.dataset.play;
    if (key) playClip(S.fields[key] && S.fields[key].clip);
  });
  $('words').addEventListener('click', (e) => {
    const i = e.target.dataset && e.target.dataset.clip;
    if (i != null) playClip(S.utterances[Number(i)] && S.utterances[Number(i)].clip);
  });

  $('firForm').addEventListener('submit', (e) => e.preventDefault());
  $('firForm').addEventListener('input', (e) => {
    const key = e.target.dataset && e.target.dataset.fir;
    if (!key) return;
    (STATION_KEYS.includes(key) ? station : S.entry)[key] = e.target.value;
    dropConfirmation();
    renderReport();
  });
  $('suggestBtn').addEventListener('click', () => {
    const s = spokenWhen();
    if (!s) return;
    if (s.date) S.entry.dateFrom = s.date;
    if (s.time) S.entry.timeFrom = s.time;
    fillForm();
    dropConfirmation();
    renderReport();
  });
  $('confirmBtn').addEventListener('click', () => {
    const gaps = F.missing(entry());
    if (gaps.length && !window.confirm('Still empty: ' + gaps.map((g) => g.label).join(', ') + '. Confirm the draft anyway?')) return;
    S.officer = { name: (station.officerName || '').trim(), time: new Date().toLocaleString('en-IN') };
    $('confirmBtn').disabled = true;
    renderReport();
    setStatus('Draft confirmed by the officer. You can print it or save it as a PDF.');
  });
  $('printBtn').addEventListener('click', () => printDraft(false));
  $('pdfBtn').addEventListener('click', () => printDraft(true));

  // start screen
  if (!SR) {
    $('startBtn').textContent = 'Start complaint (typing)';
    setStatus('No built-in speech recognition in this browser. Type your answers, or play the demo. Chrome or Edge enable the microphone.');
  }
  render();
})();
