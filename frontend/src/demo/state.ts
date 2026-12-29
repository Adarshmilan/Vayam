import type { Me, Nudge, State } from '../shared/types'
import type { Store } from './seed'

// Build the selected person's view without changing the shared demo session.
export function demoState(data: Store, me: Me): State {
  const { profiles, items } = data
  const user = me.id
  const hi = me.language === 'hi'
  const visible = items.filter(
    (i) =>
      i.owner_id === user ||
      (i.subject_id === user && ['pending', 'shared'].includes(i.status)) ||
      (i.status === 'shared' && i.recipient_ids.includes(user)),
  )
  // Older stories stay in Memories. Only recent shares appear in the preview inbox.
  const recent = Date.now() - 3 * 86400000
  const inbox = visible
    .filter(
      (i) =>
        i.status === 'shared' &&
        i.recipient_ids.includes(user) &&
        Date.parse(i.created_at) >= recent &&
        !me.muted_ids.includes(i.subject_id) &&
        !data.hidden.includes(user + i.id) &&
        (data.snoozedUntil?.[user + i.id] ?? 0) <= Date.now(),
    )
    .map((i): Nudge => {
      const name = profiles.find((p) => p.id === i.subject_id)?.name
      const summary = hi && i.summary === 'First job interview' ? 'नौकरी का पहला इंटरव्यू' : i.summary
      const text =
        i.kind === 'event'
          ? hi
            ? summary + '। ' + name + ' को शुभकामनाएँ देना चाहेंगे?'
            : summary + '. Wish ' + name + ' good luck.'
          : hi
            ? summary + '। इसके बारे में पूछें।'
            : summary + ' Ask ' + name + ' about it.'
      return {
        id: i.id,
        kind: i.kind,
        phase: i.kind === 'event' ? 'before' : 'memory',
        text,
        person_id: i.subject_id,
        item_id: i.id,
        created_at: i.created_at,
        read: data.read.includes(user + i.id),
      }
    })
  return {
    me,
    members: profiles,
    family: { id: 'demo', name: 'The Sharma family' },
    messages: data.messages[user] ?? [],
    items: visible,
    inbox,
    reminders: data.reminders[user] ?? [],
  }
}
