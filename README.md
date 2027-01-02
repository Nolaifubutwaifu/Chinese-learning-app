# Mandarin Flashcards

A Quizlet-inspired Mandarin study app for Taiga Projects. Cards live in one editable JSON file and progress stays in the browser. Deck filters combine category, HSK level, and an optional Words or Phrases choice. With no type selected, every card type is shown.

HSK 1–3 vocabulary follows the November 2025 HSK exam syllabus (in force July 2026), which is the current official exam list. English glosses are concise study meanings derived in part from CC-CEDICT.

## Study modes

- **Flashcards** — 3D flip, swipe sorting, Track Progress, shuffle, auto-play, and keyboard shortcuts
- **Learn** — due reviews first in batches of 8, then new words in batches of 8 up to a daily limit (default 50), then a keep-practising loop that does not change SRS progress. Each batch repeats until every word is answered correctly twice in a row. Question type follows each word’s stage: new and same-day Learning words use multiple choice, later stages use written recall, and a miss brings back multiple choice once. An in-progress batch is saved in the browser.
- **I already know this** — mark one word, a selection, or a short placement round as Learning, Daily 1, Known, or Strong, with due dates spread out.
- **Test** — configurable practice exam with True/False, Multiple Choice, Matching, and Written questions
- **Match** — timed 12-tile matching game with a 1 second miss penalty
- **Not now** — snooze a word for 30 days from Home or any study card. Snoozed words keep their review progress, stay out of due/new queues and study modes, and can be brought back from the Home Snoozed list.

## Add new phrases

Edit `src/data/flashcards.json`. Each card needs:

```json
{
  "id": "unique-slug",
  "type": "phrase",
  "hanzi": "你好",
  "pinyin": "nǐ hǎo",
  "pinyinPlain": "ni hao",
  "english": "Hello",
  "notes": "Optional usage note",
  "category": "Greetings",
  "hskLevel": 1,
  "wordIds": ["ni", "hao"],
  "addedAt": "2026-12-25"
}
```

When you add a phrase, also add its component words (`type: "word"`) and link them with `phraseId` / `wordIds`.

Then generate pronunciation audio:

```bash
python3 -m pip install gTTS
python3 scripts/generate-audio.py
```

The script writes `public/audio/<card.id>.mp3` with Google Translate `zh-CN` speech and skips files that already exist unless you pass `--force`.

## Local development

```bash
npm install
npm run dev
```

## Deploy

This is a Vite + React SPA. Vercel can build it with `npm run build` and serve `dist`. `vercel.json` rewrites client routes to `index.html`.
