import { guestFeatures, guestRequest } from '../shared/api'
import { familyCall } from '../shared/prompts'
import type { Item } from '../shared/types'
import type { Store } from './seed'

// Translate once per recipient language, only after the final approval.
export async function translateShared(data: Store, item: Item) {
  if (!guestFeatures().guest_media) return
  const source = data.profiles.find((p) => p.id === item.owner_id)?.language
  const targets = data.profiles.filter((p) => item.recipient_ids.includes(p.id)).map((p) => p.language)
  const translations: Record<string, string> = {}
  for (const language of new Set(targets)) {
    if (language === source) continue
    if ([familyCall.en, familyCall.hi].includes(item.summary) && ['en', 'hi'].includes(language))
      continue
    try {
      const result = await guestRequest<{ text: string }>(
        'translate',
        { text: item.summary, language },
        AbortSignal.timeout(10000),
      )
      translations[language] = result.text
    } catch {
      // Offline and over-budget demos keep the original wording.
    }
  }
  data.translations ??= {}
  data.translations[item.id] = translations
}
