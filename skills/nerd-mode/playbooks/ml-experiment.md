# Playbook: ML & Thesis Experiment

Goal: Produce trustworthy, reproducible ML results, figures, and tables with
zero dataset mix-ups, leakage, or broken equations.

## Steps
1. **Sanity-check data & splits first.**
   - Verify exact dataset path, class counts, label mapping, missing-value
     handling, and train/val/test or k-fold split boundaries (zero data
     leakage!).
   - Confirm whether you are running in Windows or WSL and which Python/CUDA
     environment is active (`which python`, GPU availability).
2. **Pin baseline & config.**
   - Record random seeds, hyperparameters, model version, and baseline metrics
     before modifying architecture or training code.
   - Keep runs observable: log epoch metrics, save checkpoints, and handle OOM
     cleanly.
3. **Run focused smoke test before full training.**
   - Run 1 epoch or a tiny subset to verify forward/backward pass, loss
     decreases, metric calculation, and checkpoint/figure export before
     launching a long multi-fold run.
4. **Inspect outputs & artifacts (`prove-it-works`).**
   - Verify generated plots/learning curves/confusion matrices actually exist,
     are non-empty, and match the expected models/axes.
   - For `.docx` / LaTeX / papers: verify equations, fractions, citations, and
     formatting match the reference template (no raw `^`, broken fractions, or
     missing metrics). Pair with `humanizer` for prose and
     `academic-research-skills` for paper review.
