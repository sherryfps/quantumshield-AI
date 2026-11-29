import { useState } from 'react'
import { Activity, Atom, ChartColumn, ChartNoAxesCombined, FlaskConical, History, Info, LayoutDashboard, Menu, Radar, Shield, X } from 'lucide-react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { useApi } from './hooks/useApi'
import { Overview } from './pages/Overview'
import { Detection } from './pages/Detection'
import { Quantum } from './pages/Quantum'
import { Comparison } from './pages/Comparison'
import { Analytics } from './pages/Analytics'
import { Experiments } from './pages/Experiments'
import { Replay } from './pages/Replay'
import { About } from './pages/About'

const nav = [
  { path: '/', label: 'Overview', icon: LayoutDashboard, Page: Overview },
  { path: '/detection', label: 'Threat Detection', icon: Radar, Page: Detection },
  { path: '/replay', label: 'Historical Replay', icon: History, Page: Replay },
  { path: '/analytics', label: 'Attack Analytics', icon: ChartNoAxesCombined, Page: Analytics },
  { path: '/quantum', label: 'Quantum Lab', icon: Atom, Page: Quantum },
  { path: '/comparison', label: 'Model Comparison', icon: ChartColumn, Page: Comparison },
  { path: '/experiments', label: 'Experiments', icon: FlaskConical, Page: Experiments },
  { path: '/about', label: 'About the Research', icon: Info, Page: About },
]

export function App() {
  const [menu, setMenu] = useState(false)
  const location = useLocation()
  const health = useApi<{ status: string }>('/health')
  const current = nav.find(item => item.path === location.pathname)
  const status = health.loading ? 'Connecting' : health.data?.status === 'ok' ? 'API online' : 'API unavailable'
  return <div className="app-shell">
    <a className="skip-link" href="#main">Skip to content</a>
    {menu && <button className="menu-overlay" aria-label="Close navigation" onClick={() => setMenu(false)} />}
    <aside className={`sidebar ${menu ? 'open' : ''}`}>
      <Link to="/" className="brand" onClick={() => setMenu(false)}>
        <span className="brand-symbol"><Shield size={23} strokeWidth={1.6}/><Activity size={11} /></span>
        <span>QuantumShield <b>AI</b><small>RESEARCH CONSOLE</small></span>
      </Link>
      <nav aria-label="Main navigation">
        <div className="nav-group">
          <span className="nav-heading">WORKSPACE</span>
          {nav.slice(0, 4).map(({ path, label, icon: Icon }) => <NavLink key={path} to={path} end={path === '/'} onClick={() => setMenu(false)}><Icon size={17} />{label}</NavLink>)}
        </div>
        <div className="nav-group">
          <span className="nav-heading">RESEARCH</span>
          {nav.slice(4).map(({ path, label, icon: Icon }) => <NavLink key={path} to={path} onClick={() => setMenu(false)}><Icon size={17} />{label}</NavLink>)}
        </div>
      </nav>
      <div className="sidebar-footer"><Atom size={19} /><div><strong>Local quantum simulator</strong><small>PennyLane · CPU execution</small></div></div>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <div className="breadcrumbs">
          <button className="mobile-menu" aria-label={menu ? 'Close navigation' : 'Open navigation'} aria-expanded={menu} onClick={() => setMenu(!menu)}>{menu ? <X /> : <Menu />}</button>
          <span>Workspace</span><span className="slash">/</span><strong>{current?.label ?? 'Page not found'}</strong>
        </div>
        <span className={`api-status ${health.data?.status === 'ok' ? 'connected' : ''}`}><i />{status}</span>
      </header>
      <main id="main" className="main-content" key={location.pathname}>
        <Routes>
          {nav.map(({ path, Page }) => <Route key={path} path={path} element={<Page />} />)}
          <Route path="*" element={<div className="panel"><h1>Page not found</h1><Link className="panel-link" to="/">Return to Overview</Link></div>} />
        </Routes>
      </main>
    </div>
  </div>
}
