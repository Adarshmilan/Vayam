import { useState, type FormEvent } from 'react'
import { ArrowRight, Download, Eye, EyeOff } from 'lucide-react'
import { family, people } from '../demo/family'
import { initAuth, toggleDemo, usbTest } from '../shared/api'
import { describe } from '../shared/context'
import { Avatar, Brand, InlineError } from '../shared/ui'
import './auth.css'

export function Auth({
  unavailable = false,
  connecting = false,
}: {
  unavailable?: boolean
  connecting?: boolean
}) {
  const [create, setCreate] = useState(false)
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || unavailable || connecting) return
    const fields = new FormData(event.currentTarget)
    const credentials = {
      email: String(fields.get('email')).trim(),
      password: String(fields.get('password')),
    }
    setBusy(true)
    setError('')
    setInfo('')
    try {
      const { auth } = await initAuth()
      if (create) {
        const name = String(fields.get('name')).trim()
        if (!name) throw Error('Enter your name.')
        // Native email confirmations should use the project's hosted Site URL.
        const web = !usbTest && import.meta.env.MODE !== 'android'
        const res = await auth.signUp({
          ...credentials,
          options: { data: { name }, emailRedirectTo: web ? window.location.origin + '/' : undefined },
        })
        if (res.error) throw res.error
        if (!res.data.session) {
          setInfo('Check your email to confirm your account, then sign in here.')
          setCreate(false)
          setVisible(false)
        }
      } else {
        const res = await auth.signInWithPassword(credentials)
        if (res.error) throw res.error
      }
    } catch (e) {
      setError(describe(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-panel">
        <section className="auth-scene">
          <Brand />
          <p>
            A little closer
            <br />
            to home.
          </p>
        </section>
        <section className="auth-content">
          <h1>{create ? 'Create an account' : 'Welcome back'}</h1>
          <p className="auth-switch">
            {create ? 'Already a member?' : 'New to Vayam?'}{' '}
            <button
              className="text-link"
              disabled={busy}
              onClick={() => {
                setCreate(!create)
                setVisible(false)
                setError('')
                setInfo('')
              }}
            >
              {create ? 'Sign in' : 'Sign up'}
            </button>
          </p>
          <form className="form" onSubmit={submit}>
            {create && (
              <label>
                Your name
                <input required disabled={unavailable} name="name" maxLength={80} autoComplete="name" />
              </label>
            )}
            <label>
              Email
              <input
                required
                disabled={unavailable}
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
              />
            </label>
            <div className="auth-password">
              <label htmlFor="password">Password</label>
              <input
                key={String(create)}
                id="password"
                disabled={unavailable}
                name="password"
                required
                minLength={create ? 8 : undefined}
                autoComplete={create ? 'new-password' : 'current-password'}
                type={visible ? 'text' : 'password'}
                placeholder={create ? 'At least 8 characters' : 'Enter your password'}
              />
              <button
                type="button"
                disabled={unavailable}
                aria-label={visible ? 'Hide password' : 'Show password'}
                onClick={() => setVisible(!visible)}
              >
                {visible ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
            <InlineError error={error} />
            {info && (
              <p role="status" className="hint">
                {info}
              </p>
            )}
            {connecting ? (
              <p className="auth-help" role="status">
                Connecting to Vayam… You can try the demo while you wait.
              </p>
            ) : unavailable ? (
              <p className="auth-help" role="status">
                {usbTest
                  ? 'For real accounts, connect by USB and run Start-Vayam-USB.cmd on the paired laptop.'
                  : 'Sign-in is unavailable right now. You can still try the demo.'}{' '}
                <button type="button" className="text-link" onClick={() => location.reload()}>
                  Retry
                </button>
              </p>
            ) : (
              <button className="btn primary" disabled={busy}>
                {busy ? 'Please wait…' : create ? 'Create account' : 'Sign in'} <ArrowRight size={18} />
              </button>
            )}
          </form>
          <div className="auth-divider">or</div>
          <button className="guest-entry" disabled={busy} onClick={toggleDemo}>
            <span className="guest-portraits" aria-hidden="true">
              {family.map((person) => (
                <Avatar key={person.id} member={person} size={30} />
              ))}
            </span>
            <span>
              Try demo account<small>{people.length} sample profiles · No login</small>
            </span>
            <ArrowRight size={18} />
          </button>
          {import.meta.env.MODE === 'production' &&
            window.location.hostname === 'vayam.onrender.com' && (
              <a
                className="android-download"
                href="https://github.com/Adarshmilan/Vayam/releases/download/v1.7-preview/Vayam-Android.apk"
              >
                <Download size={16} aria-hidden="true" /> Download Android APK · v1.7 preview
              </a>
            )}
        </section>
      </div>
    </div>
  )
}
