import { Activity, ArrowRight, Atom, ChevronRight, Database, FlaskConical, Radar, Shield, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Bars } from '../components/Charts'
import { Alert, Empty, Loading, Panel } from '../components/UI'
import { useApi } from '../hooks/useApi'
import type { Dataset, Experiment, Model } from '../types/api'
import { count, percent, trackName } from '../utils/format'

export function Overview() {
  const dataset = useApi<Dataset>('/dataset/summary')
  const models = useApi<Model[]>('/models')
  const runs = useApi<Experiment[]>('/metrics')
  const data = dataset.data
  const normal = data?.status === 'ready' ? (data.training?.labels['0'] ?? 0) + (data.testing?.labels['0'] ?? 0) : null
  const attack = data?.status === 'ready' ? (data.training?.labels['1'] ?? 0) + (data.testing?.labels['1'] ?? 0) : null
  const categories = Object.entries(data?.testing?.attacks ?? {}).filter(([name]) => name.toLowerCase() !== 'normal')
    .sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value, color: '#53ceee' }))
  const primary = runs.data?.find(run => run.track === 'matched' && run.models.some(model => model.test))
  const available = [
    { label: 'Dataset records', value: data?.total_records, note: 'Official training + test splits', icon: Database, tint: 'cyan' },
    { label: 'Normal traffic', value: normal, note: data?.total_records && normal != null ? `${percent(normal / data.total_records)} of records` : 'Binary label 0', icon: Shield, tint: 'green' },
    { label: 'Attack traffic', value: attack, note: data?.total_records && attack != null ? `${percent(attack / data.total_records)} of records` : 'Binary label 1', icon: TriangleAlert, tint: 'orange' },
    { label: 'Trained models', value: models.data?.length, note: runs.data ? `${runs.data.length} saved experiments` : 'Local model artifacts', icon: Atom, tint: 'violet' },
  ]

  return <>
    <section className="hero">
      <div className="hero-content">
        <span className="eyebrow"><span /> UNSW-NB15 RESEARCH CONSOLE</span>
        <h1>Hybrid intrusion<br /><strong>detection.</strong></h1>
        <p>Compare a variational quantum classifier with classical machine learning on the same network traffic.</p>
        <div className="actions">
          <Link className="button primary" to="/detection"><Radar size={17} /> Detect traffic <ArrowRight size={16} /></Link>
          <Link className="button secondary" to="/quantum"><Atom size={17} /> Explore Quantum Lab</Link>
        </div>
      </div>
      <div className="hero-art" aria-hidden="true">
        <div className="orbital outer" /><div className="orbital middle" /><div className="orbital inner" />
        <div className="orbit-axis horizontal" /><div className="orbit-axis vertical" />
        <div className="orbit-point point-a" /><div className="orbit-point point-b" /><div className="orbit-point point-c" />
        <div className="orbital-core"><Shield size={76} strokeWidth={1.05} /><Activity className="core-activity" size={32} strokeWidth={1.5} /></div>
      </div>
    </section>
    {dataset.error && <Alert message={dataset.error} retry={dataset.retry} />}
    {models.error && <Alert message={models.error} retry={models.retry} />}
    <div className="stat-grid">
      {available.map(({ label, value, note, icon: Icon, tint }) => <section className="stat" key={label}>
        <div className={`stat-icon ${tint}`}><Icon size={18} aria-hidden="true" /></div>
        <div><p>{label}</p><strong>{count(value)}</strong><small>{note}</small></div>
      </section>)}
    </div>
    <div className="overview-grid">
      <Panel title="Attack distribution" note="Official test partition · dataset categories">
        {dataset.loading && <Loading />}
        {categories.length ? <Bars data={categories} horizontal /> : !dataset.loading && <Empty>
          {data?.message ?? 'Attack-category labels are unavailable.'}
        </Empty>}
        <Link className="panel-link" to="/analytics">Explore attack analytics <ChevronRight size={16} /></Link>
      </Panel>
      <Panel title="Model performance" note={primary ? `${trackName(primary.track)} · official test F1` : 'Official test F1'}>
        {runs.loading && <Loading />}
        {runs.error && <Alert message={runs.error} retry={runs.retry} />}
        {primary ? <div className="performance">
          {[...primary.models].filter(model => model.test).sort((a, b) => b.test!.f1 - a.test!.f1).map(model => <div key={model.id}>
            <div className="performance-label"><span>{model.name}</span><strong>{percent(model.test!.f1)}</strong></div>
            <div className="meter"><span className={model.algorithm === 'vqc' ? 'quantum-meter' : ''} style={{ width: percent(model.test!.f1) }} /></div>
          </div>)}
        </div> : !runs.loading && !runs.error && <Empty>No official test evaluations. Completed runs appear here after evaluation.</Empty>}
        <Link className="panel-link" to="/comparison">Open model comparison <ChevronRight size={16} /></Link>
      </Panel>
      <Panel title="Official dataset">
        <dl className="key-values">
          <div><dt>Training partition</dt><dd>{count(data?.training?.records)}</dd></div>
          <div><dt>Test partition</dt><dd>{count(data?.testing?.records)}</dd></div>
          <div><dt>Predictors per record</dt><dd>{count(data?.predictors)}</dd></div>
          <div><dt>Test rows with matching training predictors</dt><dd>{count(data?.test_overlap_rows)}</dd></div>
        </dl>
      </Panel>
      <Panel title="Experiment activity">
        {runs.data?.length ? <div className="activity-list">{runs.data.slice(0, 4).map(run =>
          <Link to={`/experiments?run=${run.id}`} key={run.id}>
            <FlaskConical size={17} /><span>{run.name}<small>{trackName(run.track)}</small></span>
            <span className="chip">{run.models.some(model => model.test) ? 'Evaluated' : 'Validation'}</span>
          </Link>)}</div> : <Empty>Saved runs appear after local training.</Empty>}
      </Panel>
    </div>
  </>
}
