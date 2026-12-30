import type { Me } from '../shared/types'
import { family } from './family'
import { id, type Store } from './seed'

// Demo codes only work between profiles in this tab, never against real households.
export function household(data: Store, user: string) {
  data.households ??= [{ id: 'sharma', name: 'The Sharma family', members: family.map((p) => p.id) }]
  return data.households.find((group) => group.members.includes(user))
}

export function membership(
  data: Store,
  me: Me,
  action: string,
  body: { name?: string; relation?: string; code?: string },
) {
  const current = household(data, me.id)
  data.invites = (data.invites ?? []).filter((invite) => invite.expires > Date.now())
  if (action === 'invites') {
    if (!current) throw Error('Create or join a family first.')
    const code = id().replaceAll('-', '').slice(0, 12).toUpperCase()
    data.invites.push({ code, household: current.id, expires: Date.now() + 48 * 3600000 })
    return { code }
  }
  if (current) throw Error('You already belong to a family.')
  const relation = body.relation?.trim()
  if (!relation) throw Error('Enter your role in the family.')
  if (action === 'families') {
    const name = body.name?.trim()
    if (!name) throw Error('Enter a family name.')
    const group = { id: id(), name, members: [me.id] }
    data.households!.push(group)
    me.relation = relation
    return { id: group.id }
  }
  const invite = data.invites.find((i) => i.code === body.code?.trim().toUpperCase())
  const group = data.households!.find((g) => g.id === invite?.household)
  if (!group) throw Error('Invite code expired or invalid.')
  data.invites = data.invites.filter((i) => i !== invite)
  group.members.push(me.id)
  me.relation = relation
}
