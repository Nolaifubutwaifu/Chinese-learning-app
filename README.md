# Mandarin Flashcards

A Quizlet-inspired Mandarin study app for Taiga Projects. Cards live in one editable JSON file and progress stays in the browser. Deck filters combine category with Words, Phrases, or both.

## Study modes

- **Flashcards** — 3D flip, swipe sorting, Track Progress, shuffle, auto-play, and keyboard shortcuts
- **Learn** — spaced-repetition rounds of due cards first, then new terms, with mastery tiers from Learning through Mastered
- **Test** — configurable practice exam with True/False, Multiple Choice, Matching, and Written questions
- **Match** — timed 12-tile matching game with a 1 second miss penalty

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
