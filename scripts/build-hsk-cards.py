#!/usr/bin/env python3
"""Merge official HSK 3.0 (2025 syllabus) levels 1-3 into flashcards.json.

Vocabulary rows come from a faithful transcription of the November 2025
HSK exam syllabus (中外语言交流合作中心), which superseded GF0025-2021 as the
exam word list. English glosses come from CC-CEDICT, with short overrides
for grammar words. Existing cards keep their id, wording, and category.
"""

from __future__ import annotations

import csv
import hashlib
import json
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CARDS_PATH = ROOT / "src" / "data" / "flashcards.json"
VOCAB_PATH = Path("/tmp/hsk-data/vocabulary.csv")
CEDICT_PATH = Path("/tmp/hsk-data/cedict.txt")
REPORT_PATH = Path("/tmp/hsk-data/merge-report.json")

TONE_MAP = str.maketrans(
    {
        "ā": "a",
        "á": "a",
        "ǎ": "a",
        "à": "a",
        "ē": "e",
        "é": "e",
        "ě": "e",
        "è": "e",
        "ī": "i",
        "í": "i",
        "ǐ": "i",
        "ì": "i",
        "ō": "o",
        "ó": "o",
        "ǒ": "o",
        "ò": "o",
        "ū": "u",
        "ú": "u",
        "ǔ": "u",
        "ù": "u",
        "ǖ": "v",
        "ǘ": "v",
        "ǚ": "v",
        "ǜ": "v",
        "ü": "v",
        "ń": "n",
        "ň": "n",
        "ǹ": "n",
    }
)

GLOSS_OVERRIDES = {
    "的": "possessive or modifier particle",
    "了": "completed-action or change-of-state particle",
    "吗": "yes-no question particle",
    "吧": "suggestion or softening particle",
    "呢": "question or continuation particle",
    "着": "ongoing-action particle",
    "过": "experienced-action particle; to pass",
    "地": "adverbial particle; earth, ground",
    "得": "complement particle; to get; must",
    "和": "and; with",
    "在": "at; in; on; to be at",
    "是": "to be; yes",
    "不": "not",
    "没": "not have; did not",
    "很": "very",
    "也": "also",
    "都": "all; both",
    "就": "then; just; precisely",
    "还": "still; also; to return",
    "又": "again; both",
    "再": "again; then",
    "比": "compared with",
    "被": "passive marker; by",
    "把": "disposal marker; to hold",
    "从": "from",
    "对": "correct; toward",
    "给": "to give; for",
    "让": "to let; to allow",
    "会": "can; to know how to; meeting",
    "能": "can; to be able to",
    "可以": "can; may",
    "要": "to want; to need; will",
    "想": "to want; to think",
    "有": "to have; there is",
    "这": "this",
    "那": "that",
    "哪": "which",
    "谁": "who",
    "什么": "what",
    "怎么": "how",
    "怎么样": "how about; how is",
    "多少": "how many; how much",
    "几": "how many; a few",
    "我": "I; me",
    "你": "you",
    "您": "you (polite)",
    "他": "he; him",
    "她": "she; her",
    "它": "it",
    "我们": "we; us",
    "你们": "you (plural)",
    "他们": "they; them",
    "她们": "they; them (female)",
    "们": "plural suffix for people",
    "个": "general measure word",
    "本": "measure word for books",
    "些": "some; measure word for plural",
    "只": "measure word for birds and animals; only",
    "好玩儿": "fun; enjoyable",
    "姓名": "full name",
    "小孩儿": "child",
    "聊天儿": "to chat",
    "男": "male; man",
    "第": "ordinal prefix, as in 第一 first",
    "绿茶": "green tea",
    "老": "old; prefix for surnames",
    "越": "to exceed; the more... the more",
    "女孩儿": "girl",
    "男孩儿": "boy",
    "四季": "the four seasons",
}

PHRASE_WORDS = {
    "你好",
    "谢谢",
    "不客气",
    "对不起",
    "没关系",
    "再见",
    "不好意思",
    "为什么",
    "怎么办",
    "打电话",
    "下雨",
    "做饭",
}

CATEGORY_KEYWORDS: list[tuple[str, tuple[str, ...]]] = [
    ("Greetings", ("你好", "谢谢", "再见", "不客气", "对不起", "没关系", "请问", "欢迎")),
    ("Numbers & Time", ("年", "月", "日", "号", "点", "分", "秒", "星期", "周", "小时", "分钟", "今天", "明天", "昨天", "早上", "上午", "中午", "下午", "晚上", "现在", "时候", "时间", "岁", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "百", "千", "零", "两", "半")),
    ("People & Family", ("人", "爸", "妈", "父亲", "母亲", "哥哥", "姐姐", "弟弟", "妹妹", "儿子", "女儿", "家人", "朋友", "老师", "学生", "先生", "女士", "孩子", "医生", "爷爷", "奶奶")),
    ("Food & Drink", ("吃", "喝", "饭", "菜", "茶", "水", "面条", "米饭", "肉", "果", "咖啡", "牛奶", "面包", "饺", "包子", "饿", "渴", "餐", "厨", "汤", "糖", "盐", "鸡蛋")),
    ("Getting Around & Locations", ("车", "路", "站", "机场", "地铁", "火车", "飞机", "出租", "东", "西", "南", "北", "左", "右", "前", "后", "边", "里", "外", "上", "下", "到", "走", "回", "进", "出")),
    ("Travel", ("旅行", "旅游", "酒店", "宾馆", "护照", "行李", "票", "地图")),
    ("Places", ("店", "馆", "院", "校", "园", "场", "室", "楼", "街", "市", "国", "京", "公司", "医院", "银行", "超市", "公园", "图书馆")),
    ("School & Work", ("学", "课", "书", "字", "汉", "考试", "作业", "工作", "班", "办公室", "同事")),
    ("Body & Health", ("病", "医院", "身体", "头", "眼", "耳", "口", "手", "脚", "药", "疼", "累")),
    ("Home & Objects", ("房", "家", "门", "窗", "桌", "椅", "床", "衣服", "手机", "电脑", "电视")),
    ("Nature & Weather", ("天", "雨", "雪", "风", "晴", "阴", "花", "树", "山", "河", "动物", "猫", "狗")),
    ("Shopping & Money", ("买", "卖", "钱", "贵", "便宜", "商店", "超市", "价格")),
    ("Feelings", ("高兴", "快乐", "喜欢", "爱", "怕", "难过", "生气", "紧张")),
]

GRAMMAR_POS = ("助", "介", "连", "叹", "前缀", "后缀", "量")
FUNCTION_POS = ("副", "代", "数")


def primary_level(label: str) -> int | None:
    if label.startswith("一级"):
        return 1
    if label.startswith("二级"):
        return 2
    if label.startswith("三级"):
        return 3
    return None


def clean_hanzi(word: str) -> str:
    return re.sub(r"\d+$", "", word).strip()


def strip_tones(pinyin: str) -> str:
    normalized = unicodedata.normalize("NFC", pinyin).lower().replace("u:", "v").replace("ü", "v")
    return normalized.translate(TONE_MAP)


def pinyin_plain(pinyin: str) -> str:
    plain = strip_tones(pinyin)
    plain = re.sub(r"[^a-zv\s]", "", plain)
    return re.sub(r"\s+", " ", plain).strip()


def slugify(pinyin: str, hanzi: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", pinyin_plain(pinyin)).strip("-")
    if not base:
        base = "hsk"
    digest = hashlib.sha1(hanzi.encode("utf-8")).hexdigest()[:6]
    return f"{base}-{digest}"


def parse_cedict(path: Path) -> dict[str, list[tuple[str, list[str]]]]:
    entries: dict[str, list[tuple[str, list[str]]]] = defaultdict(list)
    pattern = re.compile(r"^(\S+)\s+(\S+)\s+\[([^\]]+)\]\s+/(.+)/$")
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line or line.startswith("#"):
            continue
        match = pattern.match(line)
        if not match:
            continue
        simplified = match.group(2)
        numbered = match.group(3)
        glosses = [part.strip() for part in match.group(4).split("/") if part.strip()]
        entries[simplified].append((numbered, glosses))
    return entries


def concise_gloss(glosses: list[str]) -> str:
    cleaned: list[str] = []
    for gloss in glosses:
        text = re.sub(r"\([^)]*\)", "", gloss).strip(" ;,")
        lowered = text.lower()
        if (
            not text
            or text.startswith("CL:")
            or lowered.startswith("see ")
            or lowered.startswith("variant of")
            or lowered.startswith("erhua variant")
            or lowered.startswith("surname ")
            or lowered.startswith("old variant")
            or lowered.startswith("abbr. for")
            or "variant of" in lowered
            or text.startswith("-")
            or re.search(r"[\u4e00-\u9fff]", text)
            or "imperial" in lowered
            or "nobility" in lowered
        ):
            continue
        cleaned.append(text)
        if len(cleaned) >= 2:
            break
    if not cleaned:
        return ""
    joined = "; ".join(cleaned)
    return joined[:72]


def lookup_english(
    cedict: dict[str, list[tuple[str, list[str]]]],
    hanzi: str,
    pinyin: str,
    allow_override: bool = True,
    seen: set[str] | None = None,
) -> str:
    if allow_override and hanzi in GLOSS_OVERRIDES:
        return GLOSS_OVERRIDES[hanzi]
    seen = seen or set()
    if hanzi in seen:
        return ""
    seen.add(hanzi)
    options = cedict.get(hanzi, [])
    wanted = pinyin_plain(pinyin).replace(" ", "")
    official_proper = pinyin[:1].isupper()

    def rank(item: tuple[str, list[str]]) -> tuple[int, int]:
        numbered, _glosses = item
        plain = pinyin_plain(numbered.replace("u:", "v")).replace(" ", "")
        proper = numbered[:1].isupper()
        return (0 if plain == wanted else 1, 0 if proper == official_proper else 1)

    ranked = sorted(options, key=rank)
    for _plain, glosses in ranked:
        gloss = concise_gloss(glosses)
        if gloss:
            return gloss
        for raw in glosses:
            variant = re.search(r"variant of [^|]+\|([^[]+)\[", raw)
            if not variant:
                continue
            target = variant.group(1)
            nested = lookup_english(cedict, target, pinyin, allow_override=False, seen=seen)
            if nested and nested != target:
                return nested
    return "" if not allow_override else hanzi


def card_type(hanzi: str, pos: str) -> str:
    if hanzi in PHRASE_WORDS or not pos.strip():
        return "phrase"
    if len(hanzi) >= 5:
        return "phrase"
    return "word"


def categorize(hanzi: str, english: str, pos: str) -> str:
    for category, keywords in CATEGORY_KEYWORDS:
        if any(keyword in hanzi for keyword in keywords):
            return category
    pos_text = pos or ""
    if any(token in pos_text for token in GRAMMAR_POS):
        return "Grammar words"
    if any(token in pos_text for token in FUNCTION_POS):
        return "Basics"
    if pos_text.startswith("动") or pos_text.startswith("动、"):
        return "Verbs"
    if "形" in pos_text:
        return "Describing words"
    lowered = english.lower()
    if any(word in lowered for word in ("eat", "drink", "food", "rice", "tea", "fruit")):
        return "Food & Drink"
    if any(word in lowered for word in ("school", "study", "learn", "teacher")):
        return "School & Work"
    return "Basics"


def load_hsk_rows() -> list[dict[str, str]]:
    rows = list(csv.DictReader(VOCAB_PATH.open(encoding="utf-8-sig")))
    selected = []
    for row in rows:
        number = int(row["No."])
        if number > 1000:
            continue
        level = primary_level(row["Level"])
        if level is None:
            raise SystemExit(f"Unexpected level for row {number}: {row['Level']}")
        selected.append(row)
    if len(selected) != 1000:
        raise SystemExit(f"Expected 1000 HSK 1-3 rows, found {len(selected)}")
    return selected


def merge_senses(rows: list[dict[str, str]]) -> list[dict[str, object]]:
    grouped: dict[str, list[dict[str, str]]] = defaultdict(list)
    for row in rows:
        grouped[clean_hanzi(row["Word"])].append(row)

    merged = []
    for hanzi, senses in grouped.items():
        senses = sorted(senses, key=lambda item: (primary_level(item["Level"]) or 9, int(item["No."])))
        primary = senses[0]
        merged.append(
            {
                "hanzi": hanzi,
                "level": primary_level(primary["Level"]),
                "pinyin": primary["Pinyin"],
                "pos": primary["PartOfSpeech"],
                "senses": senses,
            }
        )
    merged.sort(key=lambda item: (int(item["level"] or 9), str(item["hanzi"])))
    return merged


def unique_id(base: str, used: set[str]) -> str:
    candidate = base
    index = 2
    while candidate in used:
        candidate = f"{base}-{index}"
        index += 1
    used.add(candidate)
    return candidate


def main() -> None:
    existing = json.loads(CARDS_PATH.read_text(encoding="utf-8"))
    cedict = parse_cedict(CEDICT_PATH)
    hsk_rows = load_hsk_rows()
    merged_hsk = merge_senses(hsk_rows)

    by_hanzi = {card["hanzi"]: card for card in existing}
    used_ids = {card["id"] for card in existing}
    merged_existing = 0
    added = 0

    for item in merged_hsk:
        hanzi = str(item["hanzi"])
        level = int(item["level"])
        senses = item["senses"]
        assert isinstance(senses, list)
        if hanzi in by_hanzi:
            by_hanzi[hanzi]["hskLevel"] = level
            merged_existing += 1
            continue

        english_parts = []
        notes_parts = []
        for sense in senses:
            gloss = lookup_english(cedict, hanzi, sense["Pinyin"], allow_override=len(senses) == 1)
            if gloss not in english_parts:
                english_parts.append(gloss)
            if len(senses) > 1:
                notes_parts.append(f"{sense['Pinyin']}: {gloss}")
        english = GLOSS_OVERRIDES.get(hanzi) or " / ".join(english_parts[:2])
        card = {
            "id": unique_id(slugify(str(item["pinyin"]), hanzi), used_ids),
            "type": card_type(hanzi, str(item["pos"])),
            "hanzi": hanzi,
            "pinyin": str(item["pinyin"]),
            "pinyinPlain": pinyin_plain(str(item["pinyin"])),
            "english": english,
            "category": categorize(hanzi, english, str(item["pos"])),
            "hskLevel": level,
            "addedAt": "2026-12-31",
        }
        if notes_parts:
            card["notes"] = "Also: " + "; ".join(notes_parts[1:] or notes_parts)
        existing.append(card)
        by_hanzi[hanzi] = card
        added += 1

    hanzi_counts = Counter(card["hanzi"] for card in existing)
    duplicates = [hanzi for hanzi, count in hanzi_counts.items() if count > 1]
    if duplicates:
        raise SystemExit(f"Duplicate hanzi remain: {duplicates}")

    CARDS_PATH.write_text(json.dumps(existing, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    level_counts = Counter(card.get("hskLevel") for card in existing)
    category_counts = Counter(card["category"] for card in existing)
    report = {
        "source": "HSK exam syllabus, November 2025, in force July 2026",
        "officialRows": {"1": 300, "2": 200, "3": 500, "total": 1000},
        "uniqueHskHanzi": len(merged_hsk),
        "mergedExisting": merged_existing,
        "added": added,
        "deckSize": len(existing),
        "cardsByHskLevel": {
            "1": level_counts.get(1, 0),
            "2": level_counts.get(2, 0),
            "3": level_counts.get(3, 0),
            "nonHsk": level_counts.get(None, 0),
        },
        "categories": dict(sorted(category_counts.items())),
        "senseMerges": len(hsk_rows) - len(merged_hsk),
    }
    REPORT_PATH.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
