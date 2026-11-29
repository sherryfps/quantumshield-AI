import assert from 'node:assert/strict'

const origin = process.env.QS_FRONTEND_URL ?? 'http://127.0.0.1:5173'

async function api(path, body) {
  const options = body instanceof FormData
    ? { method: 'POST', body }
    : body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}
  const response = await fetch(`${origin}/api${path}`, options)
  assert.ok(response.ok, `${path} returned HTTP ${response.status}: ${!response.ok ? await response.text() : ''}`)
  return response.json()
}

const web = await fetch(origin)
assert.ok(web.ok)
assert.match(await web.text(), /QuantumShield AI/)
const [health, dataset, models, schema] = await Promise.all([
  api('/health'), api('/dataset/summary'), api('/models'), api('/features'),
])
assert.equal(health.status, 'ok')
assert.equal(health.service, 'quantumshield-ai')
assert.equal(dataset.status, 'ready')
assert.equal(dataset.total_records, dataset.training.records + dataset.testing.records)
const model = models.find(item => item.algorithm === 'vqc' && item.evaluated)
assert.ok(model, 'Train and evaluate a matched VQC before running the live check.')

const [sample] = await api('/replay/samples?count=2')
const payload = { model_id: model.id }
const replay = await api('/predict', { ...payload, replay_index: sample.index })
const manual = await api('/predict', { ...payload, features: sample.features })
assert.equal(replay.ground_truth, sample.label)
assert.equal(manual.ground_truth, null)
assert.ok(Math.abs(replay.score - manual.score) < 1e-6)

const names = [...schema.categorical, ...schema.numeric]
const row = names.map(name => sample.features[name] ?? '').join(',')
const form = new FormData()
form.set('model_id', model.id)
form.set('file', new Blob([`${names.join(',')}\n${row}\n${row}\n`], { type: 'text/csv' }), 'test-records.csv')
const batch = await api('/predict/batch/csv', form)
assert.equal(batch.count, 2)
assert.ok(Math.abs(batch.predictions[0].score - replay.score) < 1e-6)

const [run] = await api(`/metrics?run_id=${model.run_id}`)
const checkpoint = run.models.find(item => item.id === model.id)
assert.equal(checkpoint.test.records, dataset.testing.records)
assert.equal(run.dataset_fingerprint, dataset.fingerprint)
const circuit = await api(`/quantum/circuit?model_id=${encodeURIComponent(model.id)}`)
assert.ok(circuit.trained)
assert.equal(circuit.qubits, run.config.qubits)
assert.match(circuit.diagram, /RY/)

console.log(`Live check passed for ${dataset.total_records.toLocaleString('en-US')} local records and ${checkpoint.test.records.toLocaleString('en-US')} evaluated test rows.`)
console.log('Vite proxy, FastAPI, saved metrics, trained circuit, replay, manual prediction and CSV batch all verified.')
