import { guestRequest, previewOnly } from '../shared/api'
import { day, familyCall, memory, reminder } from '../shared/prompts'
import type { Me, Message } from '../shared/types'
import { future } from './seed'

type Reply = {
  reply: string
  candidate?: {
    kind: 'event' | 'memory' | 'reminder'
    summary: string
    event_time: string | null
    subject_id?: string | null
  } | null
}

export async function replyToGuest(
  text: string,
  me: Me,
  messages: Message[],
  signal?: AbortSignal,
): Promise<Reply> {
  const hi = me.language === 'hi'
  // Only exact examples run locally. Editing the date or asking a follow-up needs real chat.
  const matches = (sample: { prompt: string; promptHi: string }) =>
    text === sample.prompt || text === sample.promptHi
  if (matches(familyCall))
    return {
      reply: hi
        ? 'सबसे एक पुरानी तस्वीर की कहानी पूछिए। साझा करने से पहले कॉल का समय जाँच लें।'
        : 'Try asking everyone to tell the story behind an old photo. Review the call details before sharing.',
      candidate: { kind: 'event', summary: hi ? familyCall.hi : familyCall.en, event_time: future(10) },
    }
  if (matches(memory))
    return {
      reply: hi ? 'आपकी पसंदीदा कविता कौन सी थी?' : 'What was your favourite poem?',
      candidate: {
        kind: 'memory',
        summary: hi ? 'कॉलेज में कविताएँ लिखना' : 'Writing poetry in college',
        event_time: null,
      },
    }
  if (matches(reminder))
    return {
      reply: hi ? 'रिमाइंडर सहेजा गया।' : 'Added to your preview reminders.',
      candidate: {
        kind: 'reminder',
        summary: hi ? 'घर फ़ोन करें' : 'Call home',
        event_time: future(18),
      },
    }
  if (matches(day))
    return { reply: hi ? 'आज की सबसे अच्छी बात क्या थी?' : 'What was the best part of your day?' }
  if (previewOnly)
    throw new Error('Use a sample prompt in this offline build or open the connected app.')

  // Send only this profile's recent turns, never the session store or family records.
  return guestRequest<Reply>(
    'chat',
    {
      text,
      language: me.language,
      timezone: me.timezone,
      elder: me.elder,
      history: messages.slice(-4).map(({ role, text }) => ({ role, content: text.slice(0, 1000) })),
    },
    signal,
  )
}
