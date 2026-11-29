import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bars, Lines } from '../components/Charts'
import { Alert, Empty, Loading, PageHeading, Panel } from '../components/UI'
import { useApi } from '../hooks/useApi'
import type { Experiment } from '../types/api'
import { count, decimal, percent, trackName } from '../utils/format'

function configurations(runs: Experiment[], reference: Experiment, variable: 'qubits' | 'depth') {
  const fixed = variable === 'qubits' ? 'depth' : 'qubits'
  const comparable = new Map<number, { name: string; value: number }>()
  const controls = ['training_index_sha256', 'validation_index_sha256', fixed, 'seed', 'batch_size', 'max_epochs', 'learning_rate', 'patience']
  for (const run of [reference, ...runs]) {
    const quantity = run.config[variable]
    const model = run.models.find(item => item.algorithm === 'vqc')
    if (model && quantity != null && !comparable.has(quantity) && run.track === 'matched' &&
      run.dataset_fingerprint === reference.dataset_fingerprint &&
      controls.every(key => run.config[key] === reference.config[key])) {
      comparable.set(quantity, { name: `${quantity}`, value: model.validation.f1 })
    }
  }
  return [...comparable].sort((a, b) => a[0] - b[0]).map(([, data]) => data)
}

export function Experiments() {
  const [params, setParams] = useSearchParams()
  const [secondId, setSecond] = useState('')
  const [modelId, setModel] = useState('')
  const response = useApi<Experiment[]>('/experiments')
  const runs = response.data ?? []
  const run = runs.find(item => item.id === params.get('run')) ?? runs.find(item => item.models.some(model => model.test && model.algorithm === 'vqc')) ?? runs[0]
  const secondary = runs.find(item => item.id === secondId && item.id !== run?.id)
  const selected = run?.models.find(model => model.id === modelId) ?? run?.models.find(model => model.algorithm === 'vqc') ?? run?.models[0]
  const reference = run?.models.some(model => model.algorithm === 'vqc') ? run : undefined
  return <>
    <PageHeading title="Experiment Workbench" action={<button className="button secondary" onClick={response.retry}>Refresh runs</button>}>
      Inspect saved runs, checkpoint histories, and the configuration that produced each benchmark.
    </PageHeading>
    {response.loading ? <Loading /> : response.error ? <Alert message={response.error} retry={response.retry} /> :
      !run ? <Panel><Empty>No saved experiments. Run a local training command to create one.</Empty></Panel> : <>
        <div className="toolbar">
          <label className="field"><span>Experiment</span><select value={run.id} onChange={event => setParams({ run: event.target.value })}>
            {runs.map(item => <option key={item.id} value={item.id}>{item.name} · {item.id.slice(-8)}</option>)}
          </select></label>
          <label className="field"><span>Compare with</span><select value={secondary?.id ?? ''} onChange={event => setSecond(event.target.value)}>
            <option value="">Single experiment</option>
            {runs.filter(item => item.id !== run.id).map(item => <option key={item.id} value={item.id}>{item.name} · {item.id.slice(-8)}</option>)}
          </select></label>
        </div>
        <div className={secondary ? 'two-grid' : ''}>{[run, ...(secondary ? [secondary] : [])].map(item =>
          <Panel key={item.id} title={item.name} note={`${trackName(item.track)} · ${new Date(item.created_at).toLocaleString()}`}>
            <dl className="key-values">
              <div><dt>Training / validation</dt><dd>{count(item.config.training_rows)} / {count(item.config.validation_rows)}</dd></div>
              <div><dt>Feature dimension</dt><dd>{count(item.config.selected_feature_count)}</dd></div>
              <div><dt>Qubits / depth</dt><dd>{count(item.config.qubits)} / {count(item.config.depth)}</dd></div>
              <div><dt>Seed / profile</dt><dd>{item.config.seed} / {item.config.profile}</dd></div>
              <div><dt>Preprocessing fit</dt><dd>{decimal(item.preprocessing_seconds, 2)} s</dd></div>
            </dl>
            <div className="table-scroll"><table><thead><tr><th>Algorithm</th><th>Epochs</th><th>Train s</th><th>Val F1</th><th>Test F1</th></tr></thead><tbody>
              {item.models.map(model => <tr key={model.id}><th scope="row">{model.name}</th><td>{count(model.epochs)}</td><td>{decimal(model.training_seconds, 2)}</td>
                <td>{percent(model.validation.f1)}</td><td>{model.test ? percent(model.test.f1) : 'Not yet evaluated'}</td></tr>)}
            </tbody></table></div>
          </Panel>)}</div>
        {selected && <Panel title="Model details" note={trackName(run.track)}>
          <label className="field"><span>Algorithm</span><select value={selected.id} onChange={event => setModel(event.target.value)}>
            {run.models.map(model => <option key={model.id} value={model.id}>{model.name}</option>)}
          </select></label>
          {selected.history?.length ? <>
            <div className="notice"><strong>Checkpoint epoch {selected.best_epoch}</strong>
              <span>Peak gradient norm {decimal(selected.peak_quantum_gradient, 5)} · Quantum weight change {decimal(selected.quantum_weight_delta, 5)}</span></div>
            <Lines xLabel="Epoch" yLabel="Weighted binary cross-entropy" series={[
              { name: 'Training loss', values: selected.history.map(epoch => ({ x: epoch.epoch, y: epoch.train_loss })) },
              { name: 'Validation loss', values: selected.history.map(epoch => ({ x: epoch.epoch, y: epoch.validation_loss })) },
            ]} />
            <details><summary>Validation metrics by epoch</summary>
              <table><thead><tr><th>Epoch</th><th>Validation loss</th><th>Validation F1</th></tr></thead><tbody>{selected.history.map(epoch =>
                <tr key={epoch.epoch}><th scope="row">{epoch.epoch}</th><td>{decimal(epoch.validation_loss)}</td><td>{percent(epoch.validation_f1)}</td></tr>)}</tbody></table>
            </details>
          </> : selected.importance && <>
            <h3>{selected.importance.method}</h3><p className="muted">{selected.importance.space}</p>
            <div className="table-scroll"><table><thead><tr><th>Predictor or component</th><th>Importance</th></tr></thead><tbody>
              {selected.importance.values.map(item => <tr key={item.feature}><th scope="row">{item.feature}</th><td>{decimal(item.importance, 5)}</td></tr>)}
            </tbody></table></div>
          </>}
          <details><summary>Run configuration and package versions</summary><pre className="code-block">{JSON.stringify({
            dataset: run.dataset_fingerprint, ...run.config, algorithm: selected.configuration, versions: run.versions,
          }, null, 2)}</pre></details>
        </Panel>}
        {reference && <div className="two-grid">{(['qubits', 'depth'] as const).map(key => {
          const points = configurations(runs, reference, key)
          return <Panel key={key} title={key === 'qubits' ? 'Qubit count vs. F1' : 'Circuit depth vs. F1'} note="Matched features · validation · same sampled records">
            {points.length > 1 ? <Bars data={points} format={percent} /> : <Empty>Save a second run with the same settings and vary {key === 'qubits' ? 'qubit count' : 'circuit depth'}.</Empty>}
          </Panel>
        })}</div>}
      </>}
  </>
}
