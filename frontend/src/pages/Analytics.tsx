import { useState } from 'react'
import { Bars } from '../components/Charts'
import { Alert, Empty, Loading, PageHeading, Panel } from '../components/UI'
import { useApi } from '../hooks/useApi'
import type { Dataset, Experiment } from '../types/api'
import { count, decimal, percent, trackName } from '../utils/format'

export function Analytics() {
  const [split, setSplit] = useState<'training' | 'testing'>('testing')
  const [modelId, setModelId] = useState('')
  const dataset = useApi<Dataset>('/dataset/summary')
  const results = useApi<Experiment[]>('/metrics')
  const partition = dataset.data?.[split]
  const categories = Object.entries(partition?.attacks ?? {}).filter(([name]) => name.toLowerCase() !== 'normal')
    .sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value, color: '#53ceee' }))
  const correlation = Object.keys(partition?.correlations ?? {})
  const models = (results.data ?? []).flatMap(run => run.models.filter(model => model.errors_by_category).map(model => ({ model, run })))
  const selected = models.find(item => item.model.id === modelId) ?? models[0]
  return <>
    <PageHeading title="Attack Analytics">Explore the traffic composition, predictor statistics, and category-level errors in saved test evaluations.</PageHeading>
    <div className="segmented" aria-label="Dataset partition">
      <button onClick={() => setSplit('training')} aria-pressed={split === 'training'}>Official training</button>
      <button onClick={() => setSplit('testing')} aria-pressed={split === 'testing'}>Official test</button>
    </div>
    {dataset.loading && <Loading />}
    {dataset.error && <Alert message={dataset.error} retry={dataset.retry} />}
    {dataset.data?.status === 'unavailable' && <Empty>{dataset.data.message}</Empty>}
    {partition && <>
      <div className="two-grid">
        <Panel title="Binary label distribution" note={partition.file}>
          <Bars horizontal data={[
            { name: 'Normal', value: partition.labels['0'] ?? 0, color: '#63e2b3' },
            { name: 'Attack', value: partition.labels['1'] ?? 0, color: '#f5ad80' },
          ]} />
        </Panel>
        <Panel title="Attack categories" note={partition.file}>
          {categories.length ? <Bars data={categories} horizontal /> : <Empty>Attack categories are unavailable in this partition.</Empty>}
        </Panel>
      </div>
      <Panel title="Numeric feature statistics" note="Summaries use the selected partition's original predictor units.">
        <div className="table-scroll tall"><table><thead><tr><th>Feature</th><th>Valid values</th><th>Missing</th><th>Non-numeric</th><th>Infinite</th><th>Mean</th><th>Median</th><th>Std dev</th><th>Min</th><th>Max</th></tr></thead>
          <tbody>{Object.entries(partition.numeric_summary).map(([name, stats]) => <tr key={name}>
            <th scope="row"><code>{name}</code></th><td>{count(stats.count)}</td><td>{count(partition.missing[name])}</td><td>{count(partition.invalid_numeric[name])}</td><td>{count(partition.infinite_numeric[name])}</td>
            {[stats.mean, stats.median, stats.std, stats.min, stats.max].map((value, index) => <td key={index}>{decimal(value, 3)}</td>)}
          </tr>)}</tbody></table></div>
      </Panel>
      <Panel title="Feature correlations" note="Pearson correlation for selected numeric predictors">
        <div className="table-scroll"><table className="heatmap"><thead><tr><th>Predictor</th>{correlation.map(name => <th key={name}>{name}</th>)}</tr></thead>
          <tbody>{correlation.map(name => <tr key={name}><th scope="row">{name}</th>{correlation.map(column => {
            const value = partition.correlations[name][column]
            const intensity = Math.abs(value ?? 0) * .28
            return <td key={column} style={{ backgroundColor: value != null && value < 0 ? `rgba(166,133,249,${intensity})` : `rgba(67,207,231,${intensity})` }}>{decimal(value, 2)}</td>
          })}</tr>)}</tbody></table></div>
      </Panel>
    </>}
    <Panel title="Misclassification by category" note="Official test · categories come from the dataset ground truth.">
      {results.loading && <Loading />}
      {results.error && <Alert message={results.error} retry={results.retry} />}
      {!results.loading && !results.error && !selected && <Empty>No evaluated category-level errors are available.</Empty>}
      {selected && <>
        <label className="field"><span>Evaluated model</span><select value={selected.model.id} onChange={event => setModelId(event.target.value)}>
          {models.map(({ model, run }) => <option value={model.id} key={model.id}>{model.name} · {trackName(run.track)} · {run.id.slice(-8)}</option>)}
        </select></label>
        <div className="table-scroll"><table><thead><tr><th>Actual category</th><th>Rows</th><th>Binary errors</th><th>Error rate</th></tr></thead>
          <tbody>{selected.model.errors_by_category!.map(row => <tr key={row.category}><th scope="row">{row.category}</th>
            <td>{count(row.total)}</td><td>{count(row.errors)}</td><td>{percent(row.errors / row.total)}</td></tr>)}</tbody></table></div>
      </>}
    </Panel>
  </>
}
