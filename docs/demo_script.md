# Five-minute faculty demonstration

Before the demonstration, start both services from the project root with `.\dev.ps1`. Keep the browser on the Overview page and have the [measured results](results.md) and [algorithm source](../backend/app/quantum/circuit.py) ready. Use the delivered checkpoint artifacts so the presentation starts immediately.

| Time | Action | What to say |
| --- | --- | --- |
| 0:00–0:40 | Open Overview. Point to counts and the test attack distribution. | “The research tests a hybrid quantum classifier on official UNSW-NB15 flow records. It predicts normal or attack. Recorded categories help us analyze the errors.” |
| 0:40–1:35 | Open Quantum Lab. Select the trained `af5e8d99` checkpoint. Scroll to measurements. | “The actual QNode encodes four angles with RY, applies two trainable entangling layers, and sends four Z expectations to PyTorch.” |
| 1:35–2:15 | Open Experiment Workbench. Show the checkpoint, loss history and width/depth charts. | “The saved checkpoint came from epoch 8. A nonzero gradient reached the quantum weights and the saved weights moved. The width and depth charts use validation rows.” |
| 2:15–3:05 | Open Threat Detection. Select the evaluated VQC and classify one official test row. | “This applies the fitted transformation and learned weights. The score is uncalibrated. The recorded dataset label is shown separately.” |
| 3:05–3:45 | Open Historical Replay. Press Next record two or three times. | “Each step performs a real inference on an official held-out record. The timeline exposes both correct decisions and mistakes.” |
| 3:45–4:40 | Open Model Comparison. Show F1, switch to false-positive rate, then exclude overlaps. Briefly show the full-feature track. | “The VQC reached 0.8003 F1 on the complete official test. The matched Random Forest reached 0.8409. The VQC false-positive rate was 51.22%. The overlap filter shows how results change when repeated training predictors are removed.” |
| 4:40–5:00 | Open the limitations or results page to close. | “The experiment demonstrates trainable quantum gates and usable inference on a CPU simulator. A stronger study would repeat the comparison on more seeds and evaluate false alarm trade-offs on newer traffic.” |

If the app is unavailable, open the generated `metrics.png`, `confusion.png`, `training.png`, and `curves.html` from the matched experiment under `experiments/plots/` and present the saved measurements.
