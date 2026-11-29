import { CircleAlert, Database, LoaderCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Model } from '../types/api'
import { trackName } from '../utils/format'

export function PageHeading({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return <header className="page-heading"><div><h1>{title}</h1>{children && <p>{children}</p>}</div>{action}</header>
}

export function Panel({ title, note, children, className = '' }: { title?: string; note?: string; children: ReactNode; className?: string }) {
  return <section className={`panel ${className}`}>
    {title && <header className="panel-heading"><h2>{title}</h2>{note && <p>{note}</p>}</header>}
    {children}
  </section>
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty"><Database size={19} aria-hidden="true" /><div>{children}</div></div>
}

export function Alert({ message, retry }: { message: string; retry?: () => void }) {
  return <div className="alert" role="alert"><CircleAlert size={18} aria-hidden="true" /><span>{message}</span>
    {retry && <button type="button" className="button secondary small" onClick={retry}>Retry</button>}
  </div>
}

export function Loading() {
  return <div className="empty" role="status"><LoaderCircle className="spin" size={18} aria-hidden="true" />Loading local data…</div>
}

export function ModelSelect({ models, value, onChange }: { models: Model[]; value: string; onChange: (id: string) => void }) {
  return <label className="field"><span>Trained model</span><select value={value} onChange={event => onChange(event.target.value)}>
    {!models.length && <option value="">No trained models found</option>}
    {models.map(model => <option key={model.id} value={model.id}>
      {model.name} · {trackName(model.track)} · {model.run_id.slice(-8)}
    </option>)}
  </select></label>
}
