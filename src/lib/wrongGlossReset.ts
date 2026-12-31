import type { CardProgress, CharacterReview, DailyLearnState } from '../types'
import { emptyReview, lockedCharacterReview } from './srs'

/** Cards whose English gloss was wrong in the pre-audit deck. Progress on these ids is reset once. */
export const WRONG_GLOSS_CARD_IDS = [
  'a-925718',
  'bian-f4c2c7',
  'bie-f162f3',
  'cai-b27790',
  'cha-ca49e0',
  'chang-d98a0a',
  'chuan-a4021c',
  'ci-5e5b81',
  'da-6919d5',
  'dai-35d40b',
  'dian-1d59ea',
  'difang-afb1be',
  'dongxi-949fb2',
  'duibuqi-0e5fd9',
  'fen-0d7416',
  'feng-4bcc52',
  'gan-4b8bc6',
  'gang-9fa1ac',
  'gaosu-0a627b',
  'gen-af6921',
  'geng-16f248',
  'guo-e19e21',
  'gushi-b8bfe6',
  'haishi-31fd0b',
  'hao-7f5716',
  'hou-7b55d5',
  'hua-9be461',
  'huo-30f4d7',
  'jian-01b221',
  'jiao-198631',
  'ka-9419fd',
  'kan-5f386e',
  'kao-ed96d7',
  'lei-867939',
  'li-c5a8f4',
  'mao-f74920',
  'pao-15160b',
  'qilai-514d3f',
  'qizi-e3b204',
  're-1aff05',
  'tai-d2ff8f',
  'tamen-ba1dbc',
  'ting-d80cdf',
  'wan-7c0f7e',
  'wei-74c77a',
  'wei-b7a385',
  'yao-55b7d0',
  'yikuair-b336f9',
  'yixie-b86b2e',
  'zang-d94bb4',
  'zanmen-49b6b1',
  'zhan-bc07b7',
  'zheng-b67ca1',
  'zhidao-589221',
  'zhong-f09a89',
  'zhou-451b86',
  'zi-219e08',
] as const

const RESET_IDS = new Set<string>(WRONG_GLOSS_CARD_IDS)

function newCharacterReview(): CharacterReview {
  return {
    ...lockedCharacterReview(),
    tier: 'new',
    dueAt: 0,
    unlockedAt: null,
  }
}

export function resetWrongGlossReviews(
  reviews: Record<string, CardProgress>,
): Record<string, CardProgress> {
  let changed = false
  const next = { ...reviews }
  for (const id of RESET_IDS) {
    if (!(id in next)) continue
    next[id] = {
      pinyin: emptyReview(),
      characters: newCharacterReview(),
    }
    changed = true
  }
  return changed ? next : reviews
}

export function resetWrongGlossDailyLearn(dailyLearn: DailyLearnState): DailyLearnState {
  const introducedIds = dailyLearn.introducedIds.filter((id) => !RESET_IDS.has(id))
  const missedIds = dailyLearn.missedIds.filter((id) => !RESET_IDS.has(id))
  if (
    introducedIds.length === dailyLearn.introducedIds.length &&
    missedIds.length === dailyLearn.missedIds.length
  ) {
    return dailyLearn
  }
  return { ...dailyLearn, introducedIds, missedIds }
}
