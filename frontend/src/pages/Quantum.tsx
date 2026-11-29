import { useState } from 'react'
import { Atom, CircuitBoard, Cpu, Gauge } from 'lucide-react'
import { Alert, Loading, PageHeading, Panel } from '../components/UI'
import { useApi } from '../hooks/useApi'
import type { Circuit, Model } from '../types/api'
import { decimal } from '../utils/format'

const concepts = [
  ['Qubit', 'A two-level quantum system. Its state has complex amplitudes for the basis states |0⟩ and |1⟩.'],
  ['Quantum gate', 'A reversible operation on a quantum state. Here RY embeds an angle, Rot applies trainable rotations, and CNOT couples two wires.'],
  ['Superposition', 'A state with amplitudes on both basis states. An RY rotation can prepare this from |0⟩.'],
  ['Entanglement', 'A joint state that cannot be written as separate states for each qubit. CNOTs can create it after rotations.'],
  ['Variational circuit', 'A circuit with adjustable gate angles. Training uses the loss gradient to update those angles.'],
  ['Classical readout', 'One Pauli-Z expectation from each wire feeds a linear PyTorch layer. A sigmoid turns its logit into an attack score.'],
]

export function Quantum() {
  const [qubits, setQubits] = useState(4)
  const [depth, setDepth] = useState(2)
  const [model, setModel] = useState('')
  const models = useApi<Model[]>('/models')
  const trained = (models.data ?? []).filter(item => item.algorithm === 'vqc')
  const response = useApi<Circuit>(model ? `/quantum/circuit?model_id=${encodeURIComponent(model)}` : `/quantum/circuit?qubits=${qubits}&depth=${depth}`)
  const circuit = response.data
  return <>
    <PageHeading title="Quantum Lab">Inspect the PennyLane circuit and measure how its configured gates transform a sample angle vector.</PageHeading>
    <Panel title="Circuit configuration" className="lab-config">
      <div className="toolbar">
        <label className="field"><span>Weights</span><select value={model} onChange={event => setModel(event.target.value)}>
          <option value="">Untrained configuration</option>
          {trained.map(item => <option key={item.id} value={item.id}>Trained checkpoint · {item.run_id}</option>)}
        </select></label>
        <label className="field"><span>Qubits</span><select value={model ? circuit?.qubits ?? qubits : qubits} disabled={!!model} onChange={event => setQubits(Number(event.target.value))}>
          {[2, 4, 6].map(value => <option key={value}>{value}</option>)}
        </select></label>
        <label className="field"><span>Circuit depth</span><select value={model ? circuit?.depth ?? depth : depth} disabled={!!model} onChange={event => setDepth(Number(event.target.value))}>
          {[1, 2, 3].map(value => <option key={value}>{value}</option>)}
        </select></label>
      </div>
      {models.error && <Alert message={models.error} retry={models.retry} />}
    </Panel>
    {response.loading && <Loading />}
    {response.error && <Alert message={response.error} retry={response.retry} />}
    {circuit && <>
      <div className="stat-grid lab-stats">
        {[{ value: circuit.qubits, label: 'Qubits', Icon: Atom }, { value: circuit.depth, label: 'Entangling layers', Icon: CircuitBoard },
          { value: circuit.quantum_parameters, label: 'Quantum parameters', Icon: Cpu }, { value: circuit.classical_parameters, label: 'Readout parameters', Icon: Gauge }]
          .map(({ value, label, Icon }) => <div key={label} className="stat"><div className="stat-icon violet"><Icon size={18}/></div><div><p>{label}</p><strong>{value}</strong></div></div>)}
      </div>
      <Panel title="Circuit diagram" note={`${circuit.trained ? 'Trained checkpoint' : 'Untrained configuration · zero illustrative weights'} · ${circuit.simulator} · analytic expectations`}>
        <pre className="circuit" aria-label="PennyLane quantum circuit diagram">{circuit.diagram}</pre>
        <div className="tech-row">{[circuit.encoding, circuit.ansatz, `CNOT ranges ${circuit.ranges.join(', ')}`, circuit.measurement].map(label => <span className="chip" key={label}>{label}</span>)}</div>
      </Panel>
      <Panel title="Example measurements" note="PennyLane evaluates the circuit at fixed demonstration angles in radians.">
        <div className="table-scroll"><table><thead><tr><th>Wire</th><th>Input angle (rad)</th><th>Pauli-Z expectation</th></tr></thead><tbody>
          {circuit.example_angles.map((angle, index) => <tr key={index}><th scope="row">q{index}</th><td>{decimal(angle)}</td><td>{decimal(circuit.example_expectations[index])}</td></tr>)}
        </tbody></table></div>
      </Panel>
    </>}
    <Panel title="Circuit concepts">
      <div className="concepts">{concepts.map(([name, definition]) => <article key={name}><h3>{name}</h3><p>{definition}</p></article>)}</div>
    </Panel>
  </>
}
