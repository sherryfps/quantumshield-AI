import { Link } from 'react-router-dom'
import { PageHeading, Panel } from '../components/UI'

export function About() {
  return <>
    <PageHeading title="About the Research">Hybrid Quantum–Classical Network Intrusion Detection</PageHeading>
    <Panel title="Research question">
      <p>Can a hybrid quantum–classical classifier achieve competitive network intrusion detection performance when conventional models use the same features and data splits?</p>
      <p>QuantumShield AI measures binary attack detection, investigates circuit width and depth, and reports the trade-offs between attack recall, false positives, and runtime.</p>
    </Panel>
    <div className="two-grid">
      <Panel title="Data and evaluation">
        <p>UNSW-NB15 supplies the official training and test CSVs. Validation comes from training-only predictor groups. The primary test covers the complete official partition, and a second analysis removes rows with matching training predictors.</p>
        <p>Attack categories are used for dataset summaries and error analysis. Model outputs are binary.</p>
        <Link className="panel-link" to="/comparison">View measured results</Link>
      </Panel>
      <Panel title="Models">
        <p>The default VQC sends four training-fitted SVD components through RY encoding, two StronglyEntanglingLayers, and four Pauli-Z measurements. A PyTorch readout learns the binary decision.</p>
        <p>Logistic regression, Random Forest, and an SVM benchmark the same reduced features. The full-feature track evaluates classical models with a separate preprocessing representation.</p>
        <Link className="panel-link" to="/quantum">Inspect the implemented circuit</Link>
      </Panel>
    </div>
    <Panel title="Limitations and future work">
      <p>Exact state-vector simulation grows exponentially with circuit width. Results depend on UNSW-NB15 traffic distributions, the split, and the selected input features. Repeated predictors and rare categories complicate generalization.</p>
      <p>Future work could validate across newer labeled traffic, repeat training across seeds, assess calibration and threshold costs, and compare noise-aware simulation with real quantum hardware.</p>
    </Panel>
    <Panel title="References">
      <ul className="references">
        <li><a href="https://research.unsw.edu.au/projects/unsw-nb15-dataset">UNSW Research · UNSW-NB15 dataset</a></li>
        <li><a href="https://www.nature.com/articles/s41586-019-0980-2">Havlíček et al. · Supervised learning with quantum-enhanced feature spaces</a></li>
        <li><a href="https://arxiv.org/abs/1804.00633">Schuld et al. · Circuit-centric quantum classifiers</a></li>
        <li><a href="https://docs.pennylane.ai/en/stable/code/api/pennylane.qnn.TorchLayer.html">PennyLane · TorchLayer documentation</a></li>
      </ul>
    </Panel>
  </>
}
