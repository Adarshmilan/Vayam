import { type ReactNode, useEffect, useRef } from 'react'
import { ChevronRight, X, type LucideIcon } from 'lucide-react'
import { useApp, type Page } from './context'
import type { Member } from './types'

export function Brand() {
  return (
    <span className="brand">
      <img width="39" height="39" src="/icon.svg" alt="" />
      Vayam
    </span>
  )
}

export function Avatar({
  member,
  size = 48,
}: {
  member: Pick<Member, 'name' | 'avatar'>
  size?: number
}) {
  const style = { width: size, height: size, fontSize: size * 0.38 }
  if (member.avatar === 'arpan') {
    return <span className="avatar arpan-photo" style={style} aria-hidden="true" />
  }
  return member.avatar && ['adarsh', 'mom', 'dad', 'grandpa'].includes(member.avatar) ? (
    <img className="avatar" style={style} src={'/images/' + member.avatar + '.webp'} alt="" />
  ) : (
    <span className="avatar" style={style} aria-hidden="true">
      {member.name.charAt(0).toUpperCase()}
    </span>
  )
}

export function Section({
  title,
  page,
  children,
}: {
  title: string
  page?: Page
  children?: ReactNode
}) {
  const { t, go } = useApp()
  return (
    <div className="section-title">
      <h2>{title}</h2>
      {page ? (
        <button className="text-link" onClick={() => go(page)}>
          {t('View all', 'सभी देखें')} <ChevronRight size={16} />
        </button>
      ) : (
        children
      )}
    </div>
  )
}

export function Empty({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon
  title: string
  children?: ReactNode
}) {
  return (
    <div className="empty card">
      <span className="icon-box">
        <Icon />
      </span>
      <h3>{title}</h3>
      {children}
    </div>
  )
}

export function Modal({ title, children }: { title: string; children?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const { show, t, alert } = useApp()
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      className="sheet"
      aria-labelledby="dialog-title"
      ref={ref}
      onCancel={() => show(null)}
      onClick={(e) => {
        if (e.target === e.currentTarget) show(null)
      }}
    >
      <div className="sheet-body">
        <div className="row between">
          <h2 id="dialog-title">{title}</h2>
          <button className="icon-btn" aria-label={t('Close', 'बंद करें')} onClick={() => show(null)}>
            <X size={21} />
          </button>
        </div>
        {children}
        {alert.text && (
          <p role="status" className={alert.error ? 'error' : 'hint'}>
            {alert.text}
          </p>
        )}
      </div>
    </dialog>
  )
}

export function Toggle({
  checked,
  label,
  onChange,
  hint,
}: {
  checked: boolean
  label: string
  onChange: (v: boolean) => void
  hint?: string
}) {
  return (
    <label className="toggle row between">
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  )
}

export function InlineError({ error }: { error: string }) {
  return error ? (
    <p role="alert" className="error">
      {error}
    </p>
  ) : null
}
