import { familyCall } from '../shared/familyCall'
import type { Item, Me, Nudge, State } from '../shared/types'
import { pickle, poetry, type Store } from './seed'

function suggestion(item: Item, name: string, hi: boolean) {
  const { summary, event_time } = item
  if (summary === poetry && !event_time)
    return hi
      ? 'दादाजी से पूछें कि उन्हें कॉलेज की कौन सी कविता आज भी याद है।'
      : 'Ask Grandpa if he remembers a line from a poem he wrote in college.'
  if (!event_time)
    return hi ? name + ' से इस बारे में पूछें — ' + summary : 'Ask ' + name + ' about this — ' + summary

  // Translate only a known sample title. Never copy the sender's chat into the inbox.
  const call = summary === familyCall.en || summary === familyCall.hi
  const when = new Date(event_time).toLocaleString(hi ? 'hi-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
  if (hi && summary === pickle) return 'पापा और माँ मिलकर आम का अचार बनाने वाले हैं। (' + when + ')'
  if (call)
    return hi
      ? `परिवार का वीडियो कॉल (${when})। ${name} को किसी पुरानी तस्वीर की कहानी सुनाएँ।`
      : `Family video call (${when}). Tell ${name} the story behind an old photo.`
  return `${summary} (${when})`
}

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
      return {
        id: i.id,
        kind: i.kind,
        phase: i.kind === 'event' ? 'before' : 'memory',
        text: suggestion(i, name ?? '', hi),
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
