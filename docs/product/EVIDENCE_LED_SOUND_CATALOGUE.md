# Evidence-led sound catalogue and T_Engine roadmap

Date: 2027-01-01  
Status: product/engineering direction for the testing branch

## Product principle

The catalogue is not a pile of trendy labels. Each source family must have a reason to exist, a clear description of what it sounds like, honest evidence notes, and controls that let listeners discover their own preference. The app must preserve silence as a first-class option. No sound is promised to improve focus for every person.

The product has two experiences:
- **Quick Listen:** low-friction curated starting points with safe defaults.
- **Sound Lab:** full T_Engine access to sources, frequencies, spectral shaping, layers, effects, routing, automation, analysis, and portable presets.

T_Engine is a reusable audio product in its own right. Focus Voice is one client of it.

## Evidence-to-catalogue decisions

### A. Core / curated starting points

| Family | Why it belongs | Evidence and caveats | Product treatment |
|---|---|---|---|
| Silence | Some people perform best without added sound; sound can impair performance. | White/pink noise had a small negative pooled effect in non-ADHD comparison groups in the 2024 ADHD meta-analysis. | Always available; never frame as an inferior choice. |
| White noise | Broadband masking; technically flat power spectral density per Hz. | Small positive pooled effect on laboratory attention tasks in youth with ADHD/elevated symptoms; negative pooled effect in comparison groups. | Core optional source; low default level, user-controlled. |
| Pink noise | Broadband masking with less high-frequency power than white noise; approximately equal power per octave. | Included in the same 2024 meta-analysis; evidence remains population- and task-dependent. | Core optional source; expose spectral profile and level. |
| Brown/red noise | Lower-frequency-weighted broadband sound; approximately -6 dB/octave PSD slope. | No eligible brown-noise studies in the 2024 ADHD meta-analysis. Popularity is not evidence. | Optional preference/experimental profile, explicitly not a proven focus aid. |
| Rain / steady water | Natural ambience and a potentially useful masking texture; continuous, broadband-like recordings can be less tonal than a pure oscillator. | 2024 natural-sound meta-analysis (15 studies, 1,285 participants) reported anxiety/physiological recovery signals, but cognitive restoration was inconsistent and heterogeneous. | Curated ambience for preference/comfort and masking; do not claim direct focus improvement. |
| Flowing water / waves | Natural soundscape variety and gentle temporal structure. | Natural-soundscape reviews report positive affective/physiological outcomes, with context and source differences. | Optional ambience, multiple recordings/variants, smooth looping. |
| Wind / leaves / birdsong | Natural soundscape with distinct acoustic texture and semantic associations. | Reviews support restorative/affective potential; evidence is not a general proof of better task performance. | Optional ambience and break/recovery context; allow each element to be mixed separately. |

### B. Sound Lab / advanced and experimental

| Family or control | Reason to implement | Evidence label |
|---|---|---|
| Continuous spectral tilt | More useful than a fixed list of named noise colours. Let users shape the energy balance between lows, mids and highs and inspect the resulting spectrum. | Acoustic/DSP control; no universal focus effect implied. |
| Parametric tone / oscillator | Gives real control over frequency (Hz), waveform, amplitude, phase and envelope; useful for sound design, testing, and user-created textures. | A configurable sound source, not a therapeutic frequency. |
| Multi-tone / harmonic layers | Lets users create drones, intervals, harmonics and subtle tonal beds. | Preference and creative sound design; no default cognitive claims. |
| Amplitude modulation / pulses | Useful for rhythmic textures and later beat experiments. | Experimental; do not call it brainwave entrainment as an established outcome. |
| Binaural beats | Technically meaningful stereo stimulus: distinct carrier frequencies delivered separately to each ear. | Research is mixed. A 2023 systematic review of 14 studies found 5 supportive, 8 contradictory and 1 mixed for EEG entrainment. A 2026 scoping review of 45 studies also reported mixed outcomes. Optional experiment only; headphones required; no focus promise. |
| Monaural / isochronic modulation | Additional modulation modes for research and creative control. | Sparse and heterogeneous evidence; isochronic tones were represented by very few studies in the 2026 scoping review. Experimental only. |
| Blue / violet / grey noise | Useful spectral-design profiles and audio engineering exploration. | Mathematical/acoustic definitions do not imply human-performance benefits. Keep in Sound Lab, not marketed as focus interventions. |
| Cafe / room / crowd ambience | Some listeners prefer social environmental textures; speech can also compete with verbal working memory and reading. | Preference-driven; no universal benefit. Offer low-intelligibility / diffuse variants only after careful listening tests. |
| Fire / mechanical hum / transport ambience | Creative environmental textures and masking alternatives. | No direct evidence that these improve focus. Add only when the sound library has a real user need and high-quality licensed assets. |

### C. Do not ship as science-backed presets

- Do not market 432 Hz, 528 Hz, “DNA repair”, Schumann resonance, or similar numerology-based frequency claims as scientifically established.
- Do not label theta/alpha/beta/gamma frequencies as guaranteed states that a listener's brain will enter.
- Do not claim that brown noise is superior, that all natural sounds improve concentration, or that a given sound treats ADHD, insomnia, anxiety, or any condition.
- Do not add a sound solely because it is trending on social media.

## Evidence summary

1. **White/pink noise and attention (2024).** Nigg et al., Journal of the American Academy of Child & Adolescent Psychiatry, 63(8), 778–788. Systematic review/meta-analysis: ADHD/elevated-symptom youth, 13 studies / N=335, small positive task effect (g=0.249; 95% CI 0.135–0.363); non-ADHD comparison groups, 11 studies / N=335, small negative effect (g=-0.212; 95% CI -0.355 to -0.069). No brown-noise studies. [PubMed](https://pubmed.ncbi.nlm.nih.gov/38428577/) · [Full text](https://pmc.ncbi.nlm.nih.gov/articles/PMC11283987/) · DOI: 10.1016/j.jaac.2023.12.014.
2. **Auditory stimulation and arousal/cognition (2024).** Chee et al., systematic review of 31 studies. Evidence for music, noise and binaural beats on autonomic arousal in relation to cognitive performance was mixed or insufficient; mediation was often not tested. [PubMed](https://pubmed.ncbi.nlm.nih.gov/38458383/) · DOI: 10.1016/j.ijpsycho.2024.112328.
3. **Natural sounds and recovery (2024).** Zhu et al., Science of the Total Environment. Meta-analysis of 15 studies / 1,285 participants reported reductions in anxiety and some physiological measures; cognitive performance findings were not consistent and heterogeneity was substantial. [PubMed](https://pubmed.ncbi.nlm.nih.gov/38373459/) · DOI: 10.1016/j.scitotenv.2024.171052.
4. **Natural sounds versus quiet (2024).** Fan & Baharum, Stress. Meta-analysis reported differences in heart rate, blood pressure and respiratory rate, but no significant difference in perceived stress or some other outcomes. [PubMed](https://pubmed.ncbi.nlm.nih.gov/39285764/) · DOI: 10.1080/10253890.2024.2402519.
5. **Binaural-beat entrainment (2023).** Ingendoh et al., PLOS ONE. Systematic review of 14 studies: 5 aligned with entrainment, 8 contradicted it, 1 mixed; implementations and EEG methods were heterogeneous. [PubMed](https://pubmed.ncbi.nlm.nih.gov/37205669/) · [Full text](https://pmc.ncbi.nlm.nih.gov/articles/PMC10198548/) · DOI: 10.1371/journal.pone.0286023.
6. **Binaural beats, attention and EEG (2025).** Melnichuk et al., Scientific Reports. Randomized 16-condition study, N=80; some gamma-beat parameters improved general attention but did not reduce vigilance decrement. EEG entrainment varied with parameters. [Article](https://www.nature.com/articles/s41598-025-88517-z) · DOI: 10.1038/s41598-025-88517-z.
7. **Auditory beats, cognition and anxiety (2018).** Garcia-Argibay et al., meta-analysis of 22 studies / 35 effect sizes reported an overall medium effect (g=0.45), but later reviews note inconsistent entrainment and heterogeneous methods. [PubMed](https://pubmed.ncbi.nlm.nih.gov/30073406/) · DOI: 10.1007/s00426-018-1066-8.
8. **Personalized soundscapes (2022).** Haruvi et al. reported personalized soundscapes increased measured focus over silence during participants' preferred tasks (p=0.008), while music playlists did not; interpret cautiously because the study context and measurement approach are specific. [Article](https://www.frontiersin.org/journals/computational-neuroscience/articles/10.3389/fncom.2021.760561/full) · DOI: 10.3389/fncom.2021.760561.
9. **Soundscape evidence (2024).** Kong & Han reviewed 25 experiments / 1,950 participants; subjective and physiological responses were associated, but risk of bias was high and findings require cautious interpretation. [PubMed](https://pubmed.ncbi.nlm.nih.gov/38582113/) · DOI: 10.1016/j.scitotenv.2024.172197.
10. **Safe listening.** WHO notes risk depends on sound level, duration and exposure frequency; 80 dB for up to 40 hours/week is an example reference, not a software-slider calibration. [WHO guidance](https://www.who.int/news-room/questions-and-answers/item/deafness-and-hearing-loss-safe-listening).

The complete Consensus synthesis, with its paper-linked quotations and references, is stored at [CONSENSUS_AUDIO_EVIDENCE_2027-01-01.md](../research/CONSENSUS_AUDIO_EVIDENCE_2027-01-01.md).

## Engineering direction: T_Engine

T_Engine should be source-agnostic and independently reusable. A sound source is not a UI preset. It is a typed generator or local asset that produces a stream/buffer with metadata, capabilities and lifecycle.

### Source contract (target)

- id, kind, label, description, evidenceClass
- create(options, context) -> source instance
- source instance: start, stop, dispose, setParameter, getSnapshot
- declared parameters with units, ranges, defaults, smoothing and validation
- capability flags: mono/stereo, deterministic seed, loopable, live generator, sample playback, automation support
- explicit CPU/memory estimates where measured, never guessed

### Graph model (target)

Source -> Layer -> Insert Processors -> Send/Bus -> Master Output

- Layers: add/remove/rename/duplicate/reorder/solo/mute, gain, pan, fades, loop, start/stop.
- Sources: seeded noise, continuous noise with spectral tilt, oscillators, multi-oscillator/harmonic sources, modulation sources, local sample playback, licensed ambience.
- Processors: filter, EQ, dynamics, saturation, modulation, delay/reverb; each processor has a typed contract and validated parameters.
- Automation: parameter lanes, keyframes/curves, transport clock, deterministic scheduling.
- Presets: portable JSON schema, versioned, validated, import/export, no hidden executable content.
- Analysis: waveform, spectrum/PSD, peak/RMS, clipping, active graph, CPU and latency diagnostics.
- Render path: real-time Web Audio now; AudioWorklet for DSP where profiling justifies it; native adapters can implement the same engine contracts.

### Implementation sequence

1. **Now — source primitives:** typed procedural oscillator and multi-tone generator (initial implementation added in this branch); expose them through the T_Engine public entry points and add validation/tests.
2. **Next — continuous noise shaping:** make spectral slope/tilt and cutoff parameters first-class; validate the generated spectrum using Welch PSD and published tolerances.
3. **Then — soundscape assets:** curate a small, high-quality, license-cleared set of rain, water, wind, birds and neutral room ambience. Store attribution/license/source metadata and test seamless loops.
4. **Then — true layer graph:** user-defined layer IDs, source replacement, routing, solo/mute, per-layer processors and automation.
5. **Then — custom studio UX:** searchable source browser, parameter inspector, graph view, meters, spectrum and saveable scenes.
6. **Later — experimental beat sources:** binaural/monaural/isochronic modes behind an explicit experimental label, with stereo routing and headphone guidance; never infer or promise brain states.
7. **Release parity:** Focus Voice UI, standalone T_Engine studio HTML, main standalone Focus Voice HTML, Windows and Android builds share the same tested engine behavior.

## Validation and safety gates

- Deterministic seeded generators; reject NaN/Infinity and invalid frequency/rate/duration.
- Anti-aliasing or documented band-limiting for non-sine waveforms; never silently permit above-Nyquist tones.
- Smooth gain/frequency changes; avoid clicks at start/stop and parameter changes.
- Welch PSD tests for noise spectra, frequency-domain tests for oscillator pitch, RMS/peak and clipping tests.
- Test long-running playback, memory/CPU, suspend/resume, loop boundaries, and browser/native parity.
- Keep default gain conservative; never auto-increase output. A digital peak limiter is not a calibrated hearing-safety limiter.
- No microphone, biometric, diagnosis or task-content collection is needed for personalization. Prefer local user ratings and optional local session comparisons.

## User-facing language

Use labels such as “steady broadband”, “low-weighted broadband”, “rain”, “flowing water”, “birds and wind”, “tone generator”, and “experimental binaural beat”. Explain sound character and controls. Avoid “focus frequency”, “brainwave reset”, “ADHD sound treatment”, “clinically optimized”, or guaranteed outcomes.