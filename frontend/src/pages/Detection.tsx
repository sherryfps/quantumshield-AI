import { useState } from 'react'
import { FileUp, RadioTower, ScanLine, SlidersHorizontal } from 'lucide-react'
import { Alert, Empty, Loading, ModelSelect, PageHeading, Panel } from '../components/UI'
import { PredictionCard } from '../components/PredictionCard'
import { useApi } from '../hooks/useApi'
import { post, request } from '../services/api'
import type { FeatureSchema, Model, Prediction, ReplaySample } from '../types/api'
import { count, decimal, readTraffic } from '../utils/format'

const modes = [{ key: 'record', label: 'Test record', Icon: RadioTower },
  { key: 'manual', label: 'Manual entry', Icon: SlidersHorizontal }, { key: 'csv', label: 'CSV upload', Icon: FileUp }] as const
type Mode = typeof modes[number]['key']

export function Detection() {
  const [modelId, setModel] = useState('')
  const [mode, setMode] = useState<Mode>('record')
  const [record, setRecord] = useState<string | null>(null)
  const [manual, setManual] = useState<Record<string, string>>({})
  const [file, setFile] = useState<File | null>(null)
  const [results, setResults] = useState<Prediction[]>([])
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)
  const models = useApi<Model[]>('/models')
  const samples = useApi<ReplaySample[]>('/replay/samples?count=16')
  const fields = useApi<FeatureSchema>('/features')
  const trained = models.data ?? []
  const active = trained.find(item => item.id === modelId) ?? trained.find(item => item.algorithm === 'vqc' && item.evaluated) ?? trained[0]
  const sample = samples.data?.find(item => String(item.index) === record) ?? samples.data?.[0]
  const index = record ?? String(sample?.index ?? '')
  const schema = fields.data

  function resetOutcome() {
    setResults([])
    setError('')
  }

  async function classify(event: React.FormEvent) {
    event.preventDefault()
    if (working || !active) return
    resetOutcome()
    setWorking(true)
    try {
      if (mode === 'csv') {
        if (!file || !schema) throw new Error('Choose a compatible CSV file.')
        if (!file.name.toLowerCase().endsWith('.csv') || file.size > schema.max_upload_bytes) {
          throw new Error(`Choose a .csv file up to ${count(schema.max_upload_bytes / 1024)} KiB.`)
        }
        const form = new FormData()
        form.set('model_id', active.id)
        form.set('file', file)
        const batch = await request<{ count: number; predictions: Prediction[] }>('/predict/batch/csv', { method: 'POST', body: form })
        setResults(batch.predictions)
      } else {
        if (mode === 'record' && (!/^\d+$/.test(index) || !Number.isSafeInteger(Number(index)))) {
          throw new Error('Enter a valid zero-based test row index.')
        }
        if (mode === 'manual' && !schema) throw new Error('The feature schema is unavailable.')
        const payload = mode === 'record' ? { replay_index: Number(index) } : { features: readTraffic(manual, schema!) }
        setResults([await post<Prediction>('/predict', { model_id: active.id, ...payload })])
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Classification failed.')
    } finally {
      setWorking(false)
    }
  }

  function exportCsv() {
    if (!schema) return
    const names = [...schema.categorical, ...schema.numeric]
    const row = sample ? '\r\n' + names.map(name => JSON.stringify(sample.features[name] ?? '').replace(/^""$/, '')).join(',') : ''
    const url = URL.createObjectURL(new Blob([names.join(',') + row + '\r\n'], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = sample ? 'unsw-nb15-test-record.csv' : 'quantumshield-predictors.csv'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return <>
    <PageHeading title="Network Threat Detection">Classify an official test record, a manually entered network flow, or a batch of compatible CSV rows.</PageHeading>
    {models.loading && <Loading />}
    {models.error && <Alert message={models.error} retry={models.retry} />}
    {!models.loading && !models.error && !active && <Empty>Train a model locally, then refresh this page to enable predictions.</Empty>}
    <div className="detection-grid">
      <Panel title="Traffic input" note="Choose the trained classifier and input source.">
        <form onSubmit={classify} noValidate>
          <fieldset disabled={working}>
            <ModelSelect models={trained} value={active?.id ?? ''} onChange={id => { setModel(id); resetOutcome() }} />
            <div className="segmented modes" aria-label="Input source">
              {modes.map(({ key, label, Icon }) => <button key={key} type="button" aria-pressed={mode === key} onClick={() => { setMode(key); resetOutcome() }}>
                <Icon size={16} />{label}
              </button>)}
            </div>
            {mode === 'record' && <div className="form-section">
              {samples.error && <Alert message={samples.error} retry={samples.retry} />}
              {!!samples.data?.length && <label className="field"><span>Browse held-out examples</span>
                <select value={samples.data.some(item => String(item.index) === index) ? index : ''}
                  onChange={event => setRecord(event.target.value)}>
                  <option value="" disabled>Custom row index</option>
                  {samples.data.map(item => <option key={item.index} value={item.index}>Row {item.index} · {item.features.proto} · {item.features.service}</option>)}
                </select></label>}
              <label className="field"><span>Test row index (zero-based)</span>
                <input inputMode="numeric" value={index} onChange={event => setRecord(event.target.value)} /></label>
            </div>}
            {mode === 'manual' && <div className="form-section">
              {fields.loading && <Loading />}
              {fields.error && <Alert message={fields.error} retry={fields.retry} />}
              {schema && <>
                <p className="muted">Enter values in the original dataset units. The fitted pipeline imputes blanks.</p>
                {sample && <button type="button" className="button secondary small" onClick={() => setManual(Object.fromEntries(Object.entries(sample.features).map(([name, value]) => [name, String(value ?? '')])))}>
                  Fill using a test example
                </button>}
                <div className="feature-grid">
                  {[...schema.categorical, ...schema.numeric].map(name => <label className="field" key={name}>
                    <span>{name}</span><input inputMode={schema.numeric.includes(name) ? 'decimal' : 'text'}
                      value={manual[name] ?? ''} onChange={event => setManual({ ...manual, [name]: event.target.value })} />
                  </label>)}
                </div>
              </>}
            </div>}
            {mode === 'csv' && <div className="form-section">
              {fields.error && <Alert message={fields.error} retry={fields.retry} />}
              <p className="muted">Include every predictor header. Remove ID and target columns. Max {schema?.max_batch ?? 128} rows.</p>
              <label className="field"><span>Traffic CSV</span><input type="file" accept=".csv,text/csv" onChange={event => setFile(event.target.files?.[0] ?? null)} /></label>
              {file && <span className="muted">{file.name}</span>}
              <button type="button" disabled={!schema} className="button secondary small" onClick={exportCsv}>
                {sample ? 'Download example CSV' : 'Download CSV header'}
              </button>
            </div>}
            <button className="button primary" type="submit" disabled={!active}><ScanLine size={18} />{working ? 'Classifying…' : 'Classify traffic'}</button>
          </fieldset>
        </form>
      </Panel>
      <Panel title="Classification output">
        {error && <Alert message={error} />}
        {working && <div role="status" className="empty">Running model inference…</div>}
        {!results.length && !working && !error && <Empty>Submit traffic to see the model output.</Empty>}
        {results.length === 1 && <PredictionCard result={results[0]} />}
        {results.length > 1 && <>
          <p className="muted">{count(results.length)} rows classified with {results[0].algorithm}. Timings are batch averages.</p>
          <div className="table-scroll tall"><table><thead><tr><th>CSV row</th><th>Prediction</th><th>{results[0].score_kind}</th><th>Imputed</th><th>Avg ms</th></tr></thead>
            <tbody>{results.map((item, row) => <tr key={row}><th scope="row">{row + 2}</th><td>{item.classification}</td>
              <td>{decimal(item.score, 5)}</td><td>{item.imputed_features.length}</td><td>{decimal(item.inference_ms, 2)}</td></tr>)}</tbody></table></div>
        </>}
      </Panel>
    </div>
  </>
}
