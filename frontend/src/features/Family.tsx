import { useState, type FormEvent } from 'react'
import {
  Check,
  ChevronRight,
  Copy,
  LogOut,
  Moon,
  Plus,
  UserRoundPlus,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import { api, initAuth, setProfile } from '../shared/api'
import { describe, useApp, type Dialog, type Page } from '../shared/context'
import { Avatar, Brand, Empty, InlineError, Modal, Section, Toggle } from '../shared/ui'
import { Contacts } from './Home'
import { ItemList } from './Sharing'

export function SignIn() {
  const [create, setCreate] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fields = new FormData(e.currentTarget)
    const credentials = {
      email: String(fields.get('email')).trim(),
      password: String(fields.get('password')),
    }
    setError('')
    setInfo('')
    setBusy(true)
    try {
      const client = await initAuth()
      if (create) {
        const res = await client.auth.signUp({
          ...credentials,
          options: {
            data: { name: String(fields.get('name')).trim() },
            emailRedirectTo: window.location.origin + '/',
          },
        })
        if (res.error) throw res.error
        if (!res.data.session) setInfo('Check your email for a confirmation link, then sign in.')
      } else {
        const res = await client.auth.signInWithPassword(credentials)
        if (res.error) throw res.error
      }
    } catch (e) {
      setError(describe(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="center-screen auth">
      <Brand />
      <form className="form card" onSubmit={submit}>
        <div className="auth-image"></div>
        <h1>{create ? 'Create an account' : 'Welcome back'}</h1>
        {create && (
          <label>
            Your name
            <input required name="name" maxLength={80} autoComplete="name" />
          </label>
        )}
        <label>
          Email
          <input required type="email" name="email" autoComplete="email" />
        </label>
        <label>
          Password
          <input
            required
            minLength={create ? 8 : undefined}
            type="password"
            name="password"
            autoComplete={create ? 'new-password' : 'current-password'}
          />
        </label>
        <InlineError error={error} />
        {info && <p role="status">{info}</p>}
        <button className="btn primary" disabled={busy}>
          {create ? 'Sign up' : 'Sign in'}
        </button>
        <button
          type="button"
          className="text-link"
          onClick={() => {
            setCreate(!create)
            setInfo('')
            setError('')
          }}
        >
          {create ? 'Already a member? Sign in' : 'Create a new account'}
        </button>
      </form>
    </div>
  )
}

export function Family() {
  const {
    state: { me, members, family, items },
    show,
    t,
  } = useApp()
  if (!family)
    return (
      <Empty icon={UsersRound} title={t('Bring your family together', 'अपने परिवार से जुड़ें')}>
        <p className="muted">
          {t(
            'You can use your private assistant even before joining a family.',
            'परिवार से जुड़ने से पहले भी अपने निजी सहायक से बात कर सकते हैं।',
          )}
        </p>
        <button className="btn primary" onClick={() => show({ kind: 'setup' })}>
          {t('Create or join a family', 'परिवार बनाएँ या जुड़ें')}
        </button>
      </Empty>
    )
  return (
    <div className="stack roomy">
      <div>
        <div className="toolbar">
          <h2>{family.name}</h2>
          <button className="btn primary" onClick={() => show({ kind: 'invite' })}>
            <UserRoundPlus size={18} />
            {t('Invite member', 'आमंत्रित करें')}
          </button>
        </div>
        <div className="people">
          {members.map((m) => (
            <button
              key={m.id}
              className="card person"
              onClick={() => show({ kind: 'member', id: m.id })}
            >
              <Avatar member={m} size={68} />
              <h3>
                {m.name}
                {m.id === me.id ? t(' (you)', ' (आप)') : ''}
              </h3>
              <span className="muted">{m.relation}</span>
            </button>
          ))}
        </div>
      </div>
      <section>
        <Section title={t('Shared with you', 'आपसे साझा किया')}>
          <button className="text-link" onClick={() => show({ kind: 'create' })}>
            <Plus size={17} />
            {t('Add update', 'अपडेट जोड़ें')}
          </button>
        </Section>
        <ItemList items={items.filter((i) => i.status === 'shared' && i.owner_id !== me.id)} />
      </section>
    </div>
  )
}

function Setup() {
  const { mutate, go, t, busy } = useApp()
  const [join, change] = useState(false)
  const [value, setValue] = useState('')
  const [relation, setRelation] = useState('')
  return (
    <Modal title={t('Your family', 'आपका परिवार')}>
      <div className="segmented">
        <button
          aria-pressed={!join}
          onClick={() => {
            change(false)
            setValue('')
          }}
        >
          {t('Create family', 'बनाएँ')}
        </button>
        <button
          aria-pressed={join}
          onClick={() => {
            change(true)
            setValue('')
          }}
        >
          {t('Join family', 'जुड़ें')}
        </button>
      </div>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault()
          if (
            await mutate(
              join ? '/join' : '/families',
              join ? { code: value, relation } : { name: value, relation },
            )
          )
            go('family')
        }}
      >
        <label>
          {join ? t('Invite code', 'आमंत्रण कोड') : t('Family name', 'परिवार का नाम')}
          <input required maxLength={80} value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
        <label>
          {t('Your role in the family', 'आपका रिश्ता')}
          <input
            required
            maxLength={80}
            placeholder={t('e.g. Grandfather', 'जैसे दादाजी')}
            value={relation}
            onChange={(e) => setRelation(e.target.value)}
          />
        </label>
        <p className="hint">
          {t(
            'You can belong to one family. Other members will see your name, role and any phone number you add.',
            'आप एक परिवार से जुड़ सकते हैं। नाम, रिश्ता और जोड़ा गया फ़ोन नंबर परिवार को दिखेगा।',
          )}
        </p>
        <button className="btn primary" disabled={busy}>
          {join ? t('Join family', 'जुड़ें') : t('Create family', 'बनाएँ')}
        </button>
      </form>
    </Modal>
  )
}

function Invite() {
  const { t, notify } = useApp()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function generate() {
    setBusy(true)
    setError('')
    try {
      setCode((await api<{ code: string }>('/invites', 'POST')).code)
    } catch (e) {
      setError(describe(e))
    } finally {
      setBusy(false)
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      notify(t('Invite code copied', 'कोड कॉपी किया'))
    } catch {
      notify(t('Select and copy the code manually.', 'कोड चुनकर कॉपी करें।'))
    }
  }
  return (
    <Modal title={t('Invite a family member', 'परिवार में आमंत्रित करें')}>
      <p>
        {t(
          'Send this single-use code privately. It expires in 48 hours. The recipient can enter it under My family → Join family.',
          'निजी रूप से कोड भेजें। यह 48 घंटे में एक बार इस्तेमाल किया जा सकता है। मेरा परिवार में इसे दर्ज करें।',
        )}
      </p>
      <InlineError error={error} />
      {code ? (
        <>
          <output className="code">{code}</output>
          <button className="btn primary" onClick={copy}>
            <Copy size={18} />
            {t('Copy code', 'कोड कॉपी करें')}
          </button>
        </>
      ) : (
        <button className="btn primary" disabled={busy} onClick={generate}>
          {t('Generate invite code', 'कोड बनाएँ')}
        </button>
      )}
    </Modal>
  )
}

function Account() {
  const {
    state: { me },
    config,
    t,
    go,
    notify,
  } = useApp()
  async function logout() {
    const { error } = await (await initAuth()).auth.signOut({ scope: 'local' })
    if (error) notify(describe(error))
  }
  return (
    <Modal
      title={
        config.demo
          ? t('Switch demo profile', 'डेमो प्रोफ़ाइल बदलें')
          : t('My profile', 'मेरी प्रोफ़ाइल')
      }
    >
      {config.demo && (
        <p className="hint">
          {t(
            'This shared demo has no passwords. Use fictional information only.',
            'डेमो में पासवर्ड नहीं है। केवल काल्पनिक जानकारी दें।',
          )}
        </p>
      )}
      <div className="menu-list">
        {(config.demo ? config.profiles : [me]).map((m) => (
          <button
            key={m.id}
            onClick={() => {
              if (m.id === me.id) return go('settings')
              setProfile(m.id)
              window.location.hash = 'home'
              window.location.reload()
            }}
          >
            <Avatar member={me.id === m.id ? me : m} size={42} />
            <span>
              {m.id === me.id ? me.name : m.name}
              <small>
                {m.relation} · {m.language === 'hi' ? 'हिन्दी' : 'English'}
              </small>
            </span>
            {m.id === me.id ? <Check className="ml-auto" /> : <ChevronRight className="ml-auto" />}
          </button>
        ))}
      </div>
      <button className="btn soft" onClick={() => go('settings')}>
        {t('Edit my profile', 'प्रोफ़ाइल बदलें')}
      </button>
      {!config.demo && (
        <button className="btn" onClick={logout}>
          <LogOut />
          {t('Sign out', 'साइन आउट')}
        </button>
      )}
    </Modal>
  )
}

export function Preferences() {
  const {
    state: { me, members },
    dark,
    toggleTheme,
    t,
    busy,
    mutate,
    go,
    show,
    config,
  } = useApp()
  const [fields, setFields] = useState({
    name: me.name,
    relation: me.relation,
    phone: me.phone || '',
    language: me.language,
    elder: me.elder,
    checkins: me.checkins,
    checkin_time: me.checkin_time,
    quiet_start: me.quiet_start,
    quiet_end: me.quiet_end,
    timezone: me.timezone,
  })
  function field(key: keyof typeof fields) {
    return {
      value: String(fields[key]),
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
        setFields({ ...fields, [key]: e.target.value }),
    }
  }
  return (
    <form
      className="stack narrow roomy"
      onSubmit={async (e) => {
        e.preventDefault()
        await mutate(
          '/me',
          { ...fields, phone: fields.phone.trim() || null },
          'PATCH',
          t('Settings saved', 'सेटिंग्स सहेजी गईं'),
        )
      }}
    >
      <section className="form card">
        <div className="row between">
          <h2>{t('Profile', 'प्रोफ़ाइल')}</h2>
          <button className="text-link" type="button" onClick={() => show({ kind: 'account' })}>
            {config.demo ? t('Switch profile', 'प्रोफ़ाइल बदलें') : t('Account', 'खाता')}
          </button>
        </div>
        <div className="pair">
          <label>
            {t('Name', 'नाम')}
            <input required maxLength={80} {...field('name')} />
          </label>
          <label>
            {t('Family role', 'रिश्ता')}
            <input required maxLength={80} {...field('relation')} />
          </label>
        </div>
        <label>
          {t('Phone number (optional)', 'फ़ोन नंबर (वैकल्पिक)')}
          <input type="tel" maxLength={23} {...field('phone')} />
          <small>
            {t(
              'Family members can see this number and use it to contact you.',
              'परिवार के सदस्य इस नंबर पर संपर्क कर सकते हैं।',
            )}
          </small>
        </label>
        <div className="pair">
          <label>
            {t('Language', 'भाषा')}
            <select {...field('language')}>
              <option value="en">English</option>
              <option value="hi">हिन्दी</option>
            </select>
          </label>
          <label>
            {t('Time zone', 'समय क्षेत्र')}
            <select {...field('timezone')}>
              {[
                ...new Set([me.timezone, 'Asia/Kolkata', 'UTC', ...Intl.supportedValuesOf('timeZone')]),
              ].map((z) => (
                <option key={z}>{z}</option>
              ))}
            </select>
          </label>
        </div>
        <Toggle
          checked={fields.elder}
          onChange={(elder) => setFields({ ...fields, elder })}
          label={t('Elder mode', 'वरिष्ठ मोड')}
          hint={t(
            'Larger controls and spoken assistant replies.',
            'बड़े बटन और सहायक के जवाब आवाज़ में।',
          )}
        />
        <Toggle checked={dark} onChange={toggleTheme} label={t('Dark theme', 'डार्क थीम')} />
      </section>
      <section className="card form">
        <h2>{t('Notifications', 'सूचनाएँ')}</h2>
        <Toggle
          checked={fields.checkins}
          onChange={(checkins) => setFields({ ...fields, checkins })}
          label={t('Daily AI check-in', 'रोज़ की AI बातचीत')}
          hint={t(
            'Get an in-app invitation to talk. Skip any day or turn this off anytime.',
            'बातचीत के लिए ऐप में निमंत्रण। जब चाहें छोड़ें या बंद करें।',
          )}
        />
        {fields.checkins && (
          <label>
            {t('Check-in time', 'बातचीत का समय')}
            <input type="time" required {...field('checkin_time')} />
          </label>
        )}
        <div className="pair">
          <label>
            {t('Quiet hours from', 'शांत समय शुरू')}
            <input type="time" required {...field('quiet_start')} />
          </label>
          <label>
            {t('Until', 'तक')}
            <input type="time" required {...field('quiet_end')} />
          </label>
        </div>
        <p className="hint">
          <Moon size={16} />
          {t(
            'In-app alerts wait until quiet hours end. Set matching times to disable.',
            'शांत समय के बाद सूचनाएँ आएँगी। बंद करने के लिए एक जैसा समय रखें।',
          )}
        </p>
        {members
          .filter((m) => me.muted_ids.includes(m.id))
          .map((m) => (
            <button
              type="button"
              className="btn"
              key={m.id}
              onClick={() =>
                void mutate('/me', { muted_ids: me.muted_ids.filter((id) => id !== m.id) }, 'PATCH')
              }
            >
              {t('Unmute ', 'अनम्यूट करें ')}
              {m.name}
            </button>
          ))}
      </section>
      <div className="toolbar">
        <button type="button" className="text-link" onClick={() => go('privacy')}>
          {t('Manage sharing', 'साझाकरण प्रबंधन')}
          <ChevronRight size={17} />
        </button>
        <button className="btn primary" disabled={busy}>
          {t('Save settings', 'सेटिंग्स सहेजें')}
        </button>
      </div>
    </form>
  )
}

export function ProfileDialog({
  dialog,
  pages,
}: {
  dialog: Dialog
  pages: Record<Page, [LucideIcon, string, string]>
}) {
  const {
    state: { me, members },
    go,
    show,
    t,
    mutate,
    busy,
  } = useApp()
  if (dialog.kind === 'account') return <Account />
  if (dialog.kind === 'setup') return <Setup />
  if (dialog.kind === 'invite') return <Invite />
  if (dialog.kind === 'language')
    return (
      <Modal title={t('Language', 'भाषा')}>
        <div className="menu-list">
          {(['en', 'hi'] as const).map((language) => (
            <button
              key={language}
              disabled={busy}
              onClick={async () => {
                if (me.language === language || (await mutate('/me', { language }, 'PATCH'))) show(null)
              }}
            >
              {language === 'hi' ? 'हिन्दी' : 'English'}
              {me.language === language && <Check />}
            </button>
          ))}
        </div>
      </Modal>
    )
  if (dialog.kind === 'member') {
    const m = members.find((p) => p.id === dialog.id)
    if (!m) return <Modal title={t('No longer available', 'अब उपलब्ध नहीं')} />
    return (
      <Modal title={m.name}>
        <div className="row">
          <Avatar member={m} size={72} />
          <span>
            {m.relation}
            <small>{m.language === 'hi' ? 'हिन्दी' : 'English'}</small>
          </span>
        </div>
        {m.id === me.id ? (
          <button className="btn" onClick={() => go('settings')}>
            {t('Edit profile', 'प्रोफ़ाइल बदलें')}
          </button>
        ) : (
          <Contacts person={m} />
        )}
      </Modal>
    )
  }
  return (
    <Modal title={t('More', 'और')}>
      <div className="menu-list">
        {(Object.keys(pages) as Page[]).slice(4).map((page) => {
          const [Icon, en, hi] = pages[page]
          return (
            <button key={page} onClick={() => go(page)}>
              <Icon />
              {t(en, hi)}
            </button>
          )
        })}
        <button onClick={() => show({ kind: 'language' })}>{t('Language', 'भाषा')}</button>
      </div>
    </Modal>
  )
}
