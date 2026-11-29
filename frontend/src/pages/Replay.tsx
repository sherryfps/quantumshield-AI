import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Pause, Play, RotateCcw, StepForward, X } from 'lucide-react'
import { Alert, Empty, Loading, ModelSelect, PageHeading, Panel } from '../components/UI'
import { PredictionCard } from '../components/PredictionCard'
import { useApi } from '../hooks/useApi'
import { request } from '../services/api'
import type { Model, Prediction, ReplaySample } from '../types/api'
import { labelName, percent } from '../utils/format'

export function Replay() {
  const [modelId, setModel] = useState('')
  const [playing, setPlaying] = useState(false)
  const [running, setRunning] = useState(false)
  const [timeline, setTimeline] = useState<Prediction[]>([])
  const [error, setError] = useState('')
  const [interval, setIntervalMs] = useState(900)
  const controller = useRef<AbortController | null>(null)
  const models = useApi<Model[]>('/models')
  const samples = useApi<ReplaySample[]>('/replay/samples?count=14')
  const trained = models.data ?? []
  const active = trained.find(model => model.id === modelId) ?? trained.find(model => model.algorithm === 'vqc' && model.evaluated) ?? trained[0]
  const row = samples.data?.[timeline.length]
  const latest = timeline.at(-1)
  const sample = latest ? samples.data?.find(item => item.index === latest.replay_index) : row
  const ready = !!(active && row)
  const correct = timeline.filter(item => item.label === item.ground_truth).length
  const falsePositives = timeline.filter(item => item.label === 1 && item.ground_truth === 0).length
  const misses = timeline.filter(item => item.label === 0 && item.ground_truth === 1).length

  const step = useCallback(async () => {
    if (!row || !active || controller.current) return
    const current = new AbortController()
    controller.current = current
    setRunning(true)
    setError('')
    try {
      const result = await request<Prediction>('/predict', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: current.signal,
        body: JSON.stringify({ model_id: active.id, replay_index: row.index }),
      })
      if (current.signal.aborted) return
      setTimeline(previous => [...previous, result])
      if (timeline.length + 1 >= (samples.data?.length ?? 0)) setPlaying(false)
    } catch (failure) {
      if (!current.signal.aborted) {
        setError(failure instanceof Error ? failure.message : 'Replay inference failed.')
        setPlaying(false)
      }
    } finally {
      if (controller.current === current) {
        controller.current = null
        setRunning(false)
      }
    }
  }, [active, row, samples.data?.length, timeline.length])

  useEffect(() => {
    if (!playing || running || !ready) return
    const timer = window.setTimeout(() => { void step() }, interval)
    return () => window.clearTimeout(timer)
  }, [playing, running, ready, step, interval])

  useEffect(() => () => controller.current?.abort(), [])

  function reset() {
    controller.current?.abort()
    controller.current = null
    setPlaying(false)
    setRunning(false)
    setTimeline([])
    setError('')
  }

  return <>
    <PageHeading title="Historical Dataset Replay">Run inference on a fixed set of official test records and compare each output with its recorded label.</PageHeading>
    {models.error && <Alert message={models.error} retry={models.retry} />}
    {samples.error && <Alert message={samples.error} retry={samples.retry} />}
    {(models.loading || samples.loading) && <Loading />}
    <Panel title="Playback controls" note="The replay selects a balanced demonstration sample. The Model Comparison page shows evaluation over the official test partition.">
      <div className="toolbar">
        <ModelSelect models={trained} value={active?.id ?? ''} onChange={id => { reset(); setModel(id) }} />
        <label className="field"><span>Delay between records</span><select value={interval} onChange={event => setIntervalMs(Number(event.target.value))}>
          <option value="350">0.35 seconds</option><option value="900">0.9 seconds</option><option value="1800">1.8 seconds</option>
        </select></label>
      </div>
      <div className="actions">
        <button className="button primary" disabled={!ready && !playing} onClick={() => setPlaying(value => !value)}>{playing ? <Pause size={16} /> : <Play size={16} />}{playing ? 'Pause' : 'Play replay'}</button>
        <button className="button secondary" disabled={!ready || playing || running} onClick={() => void step()}><StepForward size={16} />Next record</button>
        <button className="button secondary" onClick={reset}><RotateCcw size={16} />Reset</button>
      </div>
      {error && <Alert message={error} />}
    </Panel>
    <div className="stat-grid lab-stats">
      {[['Processed', `${timeline.length} / ${samples.data?.length ?? '—'}`],
        ['Replay accuracy', timeline.length ? percent(correct / timeline.length) : '—'],
        ['False positives', falsePositives], ['Missed attacks', misses]].map(([label, value]) =>
        <div className="stat" key={label}><div><p>{label}</p><strong>{value}</strong></div></div>)}
    </div>
    <div className="two-grid">
      <Panel title="Replay timeline">
        {running && <p className="muted" role="status">Scoring test row {row?.index}…</p>}
        {!timeline.length && <Empty>{active ? 'Play or step to score held-out examples.' : 'Train a model to enable replay.'}</Empty>}
        {timeline.length > 0 && <div className="activity-list timeline">{[...timeline].reverse().map(item => {
          const match = item.label === item.ground_truth
          return <div key={item.replay_index}>
            {match ? <Check size={18} className="text-good" /> : <X size={18} className="text-error" />}
            <span>Test row {item.replay_index}<small>Ground truth {labelName(item.ground_truth!)}</small></span>
            <span className={`chip ${match ? 'green' : 'orange'}`}>Predicted {item.classification}</span>
          </div>
        })}</div>}
      </Panel>
      <Panel title={latest ? 'Latest inference' : 'Next record'} note={sample ? `Official test row ${sample.index}` : undefined}>
        {sample && <div className="tech-row">{['proto', 'service', 'state', 'dur', 'sbytes', 'dbytes'].map(key => <span className="chip" key={key}>
          {key} <strong>{sample.features[key] ?? '—'}</strong>
        </span>)}</div>}
        {latest ? <PredictionCard result={latest} /> : <Empty>Results appear as records are classified.</Empty>}
      </Panel>
    </div>
  </>
}
