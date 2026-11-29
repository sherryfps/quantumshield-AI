import { useState } from 'react'
import { Bars, Lines } from '../components/Charts'
import { Alert, Empty, Loading, PageHeading, Panel } from '../components/UI'
import { useApi } from '../hooks/useApi'
import type { Experiment, ExperimentModel, Track } from '../types/api'
import { count, decimal, percent, trackName } from '../utils/format'

export const shortName = (model: ExperimentModel) =>
  ({ logistic: 'Logistic', forest: 'Random Forest', svm: 'SVM', vqc: 'Quantum VQC' })[model.algorithm] ?? model.name

const metricLabels = {
  f1: 'F1 score', accuracy: 'Accuracy', precision: 'Precision', recall: 'Recall',
  balanced_accuracy: 'Balanced accuracy', roc_auc: 'ROC-AUC', pr_auc: 'PR-AUC',
  fpr: 'False-positive rate', fnr: 'False-negative rate', fp: 'False-positive count',
  training_seconds: 'Training time', inference_ms: 'Median inference latency',
} as const
type Metric = keyof typeof metricLabels

export function Comparison() {
  const [track, setTrack] = useState<Track>('matched')
  const [choice, setChoice] = useState('')
  const [metric, setMetric] = useState<Metric>('f1')
  const [independent, setIndependent] = useState(false)
  const response = useApi<Experiment[]>(`/metrics?track=${track}`)
  const runs = (response.data ?? []).filter(run => run.models.some(model => model.test))
  const run = runs.find(item => item.id === choice) ?? runs.find(item => item.models.length > 1) ?? runs[0]
  const getMetrics = (model: ExperimentModel) => independent ? model.test_without_training_duplicates : model.test
  const models = run?.models.filter(model => getMetrics(model)) ?? []
  const chart = models.flatMap(model => {
    const value = metric === 'inference_ms' || metric === 'training_seconds' ? model[metric]
      : metric === 'fp' ? getMetrics(model)?.confusion[0][1] : getMetrics(model)?.[metric]
    return value == null ? [] : [{ name: shortName(model), value, color: model.algorithm === 'vqc' ? '#ad92f7' : '#51d9e8' }]
  })
  const format = metric === 'training_seconds' ? (value: number) => `${decimal(value, 2)} s`
    : metric === 'inference_ms' ? (value: number) => `${decimal(value, 2)} ms`
    : metric === 'fp' ? count : percent
  const best = [...models].sort((a, b) => getMetrics(b)!.f1 - getMetrics(a)!.f1)[0]
  const quantum = models.find(model => model.algorithm === 'vqc')
  const scope = independent ? 'Official test excluding training overlaps' : 'Official test'
  return <>
    <PageHeading title="Model Comparison">Compare models fitted on the same records and feature representation within each run.</PageHeading>
    <div className="toolbar">
      <div className="segmented" aria-label="Benchmark track">
        <button aria-pressed={track === 'matched'} onClick={() => setTrack('matched')}>Matched features</button>
        <button aria-pressed={track === 'full'} onClick={() => setTrack('full')}>Full features</button>
      </div>
      {runs.length > 0 && <label className="field"><span>Experiment</span><select value={run?.id} onChange={event => setChoice(event.target.value)}>
        {runs.map(item => <option key={item.id} value={item.id}>{item.name} · {item.id.slice(-8)}</option>)}
      </select></label>}
      <label className="field"><span>Test records</span><select value={independent ? 'independent' : 'official'} onChange={event => setIndependent(event.target.value === 'independent')}>
        <option value="official">Official test</option><option value="independent">Exclude training overlaps</option>
      </select></label>
    </div>
    {response.loading ? <Loading /> : response.error ? <Alert message={response.error} retry={response.retry} /> :
      !run || !models.length ? <Panel><Empty>No evaluated models for this selection.</Empty></Panel> : <>
        <div className="notice">
          <strong>{trackName(track)} · {scope}</strong><span>{count(run.config.training_rows)} training rows · {count(run.config.selected_feature_count)} transformed features · {count(getMetrics(models[0])!.records)} scored test rows</span>
        </div>
        <div className="two-grid">
          <Panel title={metricLabels[metric]} note={`${trackName(track)} · ${scope}`}>
            <label className="field compact"><span>Chart metric</span><select value={metric} onChange={event => setMetric(event.target.value as Metric)}>
              {Object.entries(metricLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select></label>
            <Bars data={chart} format={format} horizontal />
          </Panel>
          <Panel title="Results summary" note={`${trackName(track)} · ${scope}`}>
            <div className="result-focus"><strong>{percent(getMetrics(best)!.f1)}</strong><span>{best.name} · highest F1 in this run</span></div>
            <p className="muted">Attack recall was {percent(getMetrics(best)!.recall)} with a false-positive rate of {percent(getMetrics(best)!.fpr)}.</p>
            {quantum && <p className="muted">VQC achieved {percent(getMetrics(quantum)!.accuracy)} accuracy and {percent(getMetrics(quantum)!.f1)} F1 on these records.</p>}
          </Panel>
        </div>
        <Panel title="Evaluation metrics" note={`${trackName(track)} · ${scope}`}>
          <div className="table-scroll"><table><thead><tr><th>Model</th><th>Accuracy</th><th>Precision</th><th>Recall</th><th>F1</th><th>Balanced acc.</th><th>ROC-AUC</th><th>PR-AUC</th><th>FPR</th><th>FNR</th><th>Train s</th><th>Median ms</th></tr></thead>
            <tbody>{models.map(model => {
              const values = getMetrics(model)!
              return <tr key={model.id}><th scope="row">{model.name}</th>
                {[values.accuracy, values.precision, values.recall, values.f1, values.balanced_accuracy, values.roc_auc, values.pr_auc, values.fpr, values.fnr].map((value, index) => <td key={index}>{percent(value)}</td>)}
                <td>{decimal(model.training_seconds, 2)}</td><td>{decimal(model.inference_ms, 2)}</td></tr>
            })}</tbody></table></div>
        </Panel>
        <Panel title="Confusion matrices" note={`${trackName(track)} · ${scope} · rows are actual labels`}>
          <div className="matrix-grid">{models.map(model => <div className="matrix-card" key={model.id}>
            <h3>{shortName(model)}</h3><table><caption className="sr-only">Confusion matrix for {model.name}</caption>
              <thead><tr><th /><th>Pred. normal</th><th>Pred. attack</th></tr></thead><tbody>
                {getMetrics(model)!.confusion.map((row, index) => <tr key={index}><th scope="row">{index ? 'Attack' : 'Normal'}</th>
                  {row.map((value, column) => <td className={column === index ? 'matrix-good' : 'matrix-error'} key={column}>{count(value)}</td>)}</tr>)}
              </tbody></table>
          </div>)}</div>
        </Panel>
        {!independent && <div className="two-grid">
          {(['roc', 'pr'] as const).map(key => <Panel key={key} title={key === 'roc' ? 'ROC curves' : 'Precision–recall curves'} note={`${trackName(track)} · Official test`}>
            <Lines unitRange xLabel={key === 'roc' ? 'False-positive rate' : 'Recall'} yLabel={key === 'roc' ? 'True-positive rate' : 'Precision'}
              series={models.map(model => ({ name: shortName(model), values: (model.test?.[key] ?? []).map(([x, y]) => ({ x, y })) }))} />
          </Panel>)}
        </div>}
      </>}
  </>
}
