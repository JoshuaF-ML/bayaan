# Bayaan (बयान)

A voice-first complaint recorder for the front desk of an Indian police station.
The complainant speaks in their own words. Bayaan listens, sorts what it hears into fields
(who, what, when, where, witnesses, lost property), asks spoken follow-up questions for anything
missing, reads the account back so the person can correct it by voice, and gives the officer a
one-page draft to review and confirm.

Built for the Scaler x Wispr Flow "India Runs on Voice" hackathon. This is a working prototype,
not a full product. It uses demo data only and is **not a real police record**.

**Live demo:** <https://joshuaf-ml.github.io/bayaan/> (use made-up details only).

## Run it

```
docker compose up --build
```

Then open <http://localhost:3000>. No API keys and no `.env` file are needed.
`.env.example` only shows the optional `PORT` setting.

Without Docker: `node server.js` (Node 18 or newer, no packages to install).

## Try it in 30 seconds

1. Click **Play demo conversation**. A scripted complainant (mixed Hindi-English) answers the app.
   It needs no microphone. Watch the details fill in, the spoken correction ("Yes, but it was a
   black bike" becomes "Updated: Vehicle — black bike"), and then the officer review screen.
2. Or click **Start complaint** and speak. Chrome or Edge on `localhost` give you the real
   microphone flow. If your browser has no speech recognition, type your answers instead.

## The voice flow

The screen shows one stage at a time: **Statement**, **Check**, then **Officer review**.

1. Pick a language and press Start complaint.
2. The app asks: "Please tell me what happened, in your own words."
3. The complainant speaks. The live transcript appears and the audio is kept.
4. The words are sorted into fields. Names, numbers, dates and places are kept exactly as spoken
   and are never guessed.
5. For each missing field the app asks one spoken question ("What time did this happen?"),
   ending with a contact phone number.
6. The app reads everything back. The complainant says "yes" or corrects one thing by voice, or
   presses the large Yes or Change button. Details turn green only after a clear yes. Otherwise
   they stay amber for the officer to check.
7. The officer reviews the draft, edits any detail, confirms and prints. An edit made after
   confirming removes the confirmation, so the officer confirms again.

If the app did not hear something clearly, the field stays amber ("not confirmed") and it asks again.
If the complainant only says "I do not know", the field is marked "Not provided" and the app moves on.

## What it does not do

- It never chooses legal sections. The report leaves that line for the officer.
- It suggests a kind of incident (for example "Snatching"), and the officer decides.
- Field sorting is rule based and works for **English and Hindi / Hinglish**. For other Indian
  languages the app asks no follow-up questions and reads nothing back. It keeps what the browser
  heard until someone presses **Finish**, and the officer fills the fields.
- Speech recognition comes from the browser, so accuracy depends on the browser and the room.
- The app saves nothing and its server receives no complaint data. Refreshing the page clears
  everything.
- It cannot promise that speech stays on the computer. The browser's speech recognition and spoken
  voices may send audio or text to an online service. Do not enter real complaint details. Typing
  with **Read the questions aloud** switched off does not use those speech features.
- The shield on screen is the app's own mark. Bayaan is not connected to any police force.

## What it depends on

| Part | Used for | If it stops |
|---|---|---|
| Browser speech recognition (Web Speech API) | Turning speech into text | Typing and the demo still work |
| Browser speech synthesis | The app speaking its questions | The questions are still shown as text |
| Browser audio recording (MediaRecorder) | Keeping the audio for each answer | Text is still kept |

No paid service or key is used. A production version would swap in a hosted Indian-language speech
model (for example Bhashini or a self-hosted Whisper) behind the same two functions.

## Project layout

```
server.js            tiny static server, no dependencies
public/index.html    start, statement, check and officer review screens
public/app.js        voice flow, fields, report, audio
public/extract.js    rule-based field extractor (also runs in Node for tests)
public/style.css
test/extract.test.js
test/server.test.js
Dockerfile, docker-compose.yml, .env.example
```

## Tests

```
node --test
```

## Licence

MIT. See `LICENSE`.
