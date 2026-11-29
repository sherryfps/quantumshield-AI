import { ShieldAlert, ShieldCheck } from 'lucide-react'
import type { Prediction } from '../types/api'
import { decimal, labelName, trackName } from '../utils/format'

export function PredictionCard({ result }: { result: Prediction }) {
  const Icon = result.label === 1 ? ShieldAlert : ShieldCheck
  return <article className="prediction-card">
    <div className="prediction-title"><div className={`stat-icon ${result.label === 1 ? 'orange' : 'green'}`}><Icon size={22} /></div>
      <div><span>Model prediction</span><h3>{result.classification}</h3></div>
    </div>
    <dl className="key-values">
      <div><dt>Algorithm</dt><dd>{result.algorithm} · {trackName(result.track)}</dd></div>
      <div><dt>{result.score_kind}</dt><dd>{decimal(result.score, 5)}</dd></div>
      <div><dt>Attack threshold</dt><dd>{decimal(result.threshold, 2)}</dd></div>
      <div><dt>Inference ({result.timing_scope})</dt><dd>{decimal(result.inference_ms, 2)} ms</dd></div>
      <div><dt>Imputed input fields</dt><dd>{result.imputed_features.length}</dd></div>
    </dl>
    {!!result.imputed_features.length && <details><summary>View imputed fields</summary><p>{result.imputed_features.join(', ')}</p></details>}
    {result.ground_truth != null && <div className="truth"><span>Dataset ground truth · test row {result.replay_index}</span>
      <strong>{labelName(result.ground_truth)}{result.ground_truth_category && ` · ${result.ground_truth_category}`}</strong>
    </div>}
  </article>
}
