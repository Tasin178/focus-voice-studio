# Scientific Evidence and Sound Safety

Review date: 2027-01-01. This is a product evidence review, not medical advice.

## Findings and product decisions

### White and pink noise
A 2024 systematic review/meta-analysis (13 studies, N=335) found a small positive effect on laboratory task performance in youth with ADHD/elevated attention symptoms (Hedges' g=0.249; 95% CI 0.135–0.363). In non-ADHD comparison groups (11 studies, N=335), the pooled effect was small and negative (g=-0.212; 95% CI -0.355 to -0.069). No eligible brown-noise studies were identified. Effects are population- and task-dependent; do not generalize to everyone.
Sources: https://pubmed.ncbi.nlm.nih.gov/38428577/ and https://pmc.ncbi.nlm.nih.gov/articles/PMC11283987/

Decision: white and pink noise are core optional masking presets, not universal focus enhancers. Do not ask users to disclose a diagnosis.

### Brown noise
Popular online, but the cited meta-analysis found no eligible studies. Decision: offer as an experimental/preference preset only. Never market it as scientifically superior.

### Speech and irrelevant sound
Intelligible speech can compete with verbal working memory and reading. Effects depend on task, speech properties, and individual differences. Adding masking sound can also become distracting.
Decision: speech-shaped masking is a later experimental feature; do not promise it blocks conversations or improves performance for everyone.

### Natural sound masking
A 2026 simulated open-plan office study (N=36) examined natural sounds filtered to resemble a speech spectrum and reported improvements in soundscape pleasantness and some self-reported workload measures. This is promising but context-specific; it is not proof of improved student learning.
Source: https://www.sciencedirect.com/science/article/pii/S0003682X26000472

Decision: rain, water, forest, wind, and speech-shaped natural sounds are optional preference-based ambience, not proven cognitive enhancers. Silence remains a first-class choice.

### Broader 2026 review
A 2026 scoping review of school-age children describes mixed findings: steady noise may facilitate some short-term performance, while phonological information and attentional demands can impair memory and complex tasks. Individual differences matter.
Source: https://doi.org/10.3390/future4040033

## Personal comparison experiment (future feature)
Compare silence and a few sound conditions in repeated sessions; randomize/counterbalance order where feasible; keep task difficulty, duration, and comfortable listening level similar; collect perceived distraction/comfort separately from optional objective task results; repeat across days. Show uncertainty. No diagnosis or medical inference. Do not record microphone audio or biometrics.

## DSP definitions and validation
- White: approximately flat power spectral density (PSD) per Hz.
- Pink: PSD proportional to 1/f; approximately -3 dB/octave.
- Brown/red: PSD proportional to 1/f^2; approximately -6 dB/octave.

Validate using Welch PSD estimation and log-log regression over a documented frequency band. Expected PSD slopes: white 0, pink -10 dB/decade, brown -20 dB/decade. Document transition bands and tolerances. Test RMS/peak, DC offset, clipping, discontinuities, fade behavior, seeded determinism, and long-duration stability. Brown generator must avoid unbounded drift.

## Hearing safety
WHO safe-listening guidance gives 80 dB for up to 40 hours/week as an example exposure reference and recommends keeping volume down and average headphone exposure below 80 dB.
Source: https://www.who.int/news-room/questions-and-answers/item/deafness-and-hearing-loss-safe-listening

A software slider cannot infer ear-level SPL without calibrated hardware. Never label slider percentages as dB or claim measured hearing safety. Use conservative default gain, smooth fades, no automatic volume escalation, comfortable-volume guidance, and no sudden loud alerts. A digital peak guard prevents clipping; it is not a calibrated hearing-protection limiter.

## Claims policy
Allowed: “Adjustable background sound may help mask some environmental distractions”; “individual responses vary”; “compare sounds and choose what feels comfortable.”
Forbidden: “scientifically proven to boost focus for everyone”; “eliminates noise”; ADHD treatment claims; “brown noise is best”; “clinically optimized” without relevant clinical validation.

Re-review new evidence before each major release, assessing population, task, control, sample size, preregistration, replication, and conflicts.
