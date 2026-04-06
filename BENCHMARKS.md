# Benchmarks

All numbers measured with [`gpt-tokenizer`](https://github.com/niieani/gpt-tokenizer)
against the `o200k_base` tokenizer (Claude Opus/Sonnet, GPT-4o/5).
Reproduce with:

```bash
node scripts/bench.js
```

## v0.1 results (5 realistic agent planning documents)

| File | Original tokens | Encoded tokens | Ratio | Saved | Verdict |
|---|---:|---:|---:|---:|---|
| `01_gsd_phase_plan.md`  | 424  | 314  | 1.35x  | 110 | ok |
| `02_forge_frontier.md`  | 407  | 329  | 1.24x  | 78  | ok |
| `03_a2a_handoff.md`     | 493  | 404  | 1.22x  | 89  | ok |
| `04_state_log.md`       | 334  | 271  | 1.23x  | 63  | ok |
| `05_long_plan.md`       | 857  | 651  | 1.32x  | 206 | ok |
| **TOTAL**               | **2515** | **1969** | **1.28x** | **546** | — |

**Mean reduction: 21.7%**. Zero structural failures (all code blocks, file
paths, URLs preserved byte-for-byte). Zero gate refusals. Range 1.22x – 1.35x.

## Sample inputs

The five inputs cover the realistic shapes of agent state files:

1. **GSD phase plan** — verbose multi-section plan with goal, background, numbered steps, acceptance criteria, notes. Highest hedging density, biggest win.
2. **Forge frontier** — task list with dependencies and rationale.
3. **A2A handoff** — research-agent → implementation-agent transfer with context, findings, and instructions.
4. **State log** — single-iteration agent self-memo (what I just did / what's next / blockers).
5. **Long migration plan** — 850-token multi-phase database migration plan.

See [`examples/`](./examples) for the originals and `.mt` encoded versions.

## How this compares

| Method | Compression | Saves input tokens? | Cross-model? | Comprehension safety |
|---|---:|---|---|---|
| **Monotoken v0.1** | **1.22x – 1.35x** | yes | yes | structural gate, encoder is deterministic |
| Caveman | 1.7x – 7.7x (output only) | no | yes | model-side, self-reported |
| LLMLingua | 2x – 20x | yes | yes | LLM-based, real comprehension drops on reasoning at >5x |
| Gist Tokens | 26x | yes | **no** (model-internal) | requires same model |
| TOON (vs JSON) | 1.3x – 1.6x on tabular state | yes | yes | proven, structural |
| 500xCompressor | 480x | yes | **no** (soft K/V) | requires same model |

The honest framing: Monotoken v0.1 is **the deterministic, transmissible
end of the spectrum**. It will not match LLMLingua's raw ratio. It also
needs zero LLM calls, can run synchronously inside a hook with no API key,
and never silently mangles code or paths. For long-running loops where the
same plan/state file is re-read every iteration, a flat 22% input-token
reduction multiplied across hundreds of reads is meaningful.

## What's measured vs. not measured

**Measured:**
- Token count via real `o200k_base` tokenizer
- Structural preservation of code blocks, inline code, URLs, file paths, version numbers
- Determinism (encoder is pure-function over its lexicon)

**Not yet measured:**
- **Round-trip LLM comprehension.** The right test is: give the encoded version to a fresh LLM and ask it to execute the next step; compare to the answer it gives on the original. This requires API keys and is the v0.2 priority. The current encoder is conservative enough (preserves nouns, verbs, identifiers, code) that comprehension *should* hold, but "should" is not "measured."
- **Cross-tokenizer behavior.** The lexicon is built for `o200k_base`. On Llama and Gemini tokenizers the wins will be smaller because the chosen abbreviations may split into 2 tokens. Regenerate the lexicon with `build_lexicon.js` against a different tokenizer for those models.
- **Stacked compression.** Monotoken + TOON for tabular state should multiply. Not yet benchmarked.

## Why not bigger?

The five test inputs are *already* fairly tight (they were written by a
human trying to be clear, not by an LLM padding the context). On real
LLM-generated agent plans — which tend to include phrases like "I would
suggest that we should consider implementing..." — the ratio rises. The
verbose GSD plan (input 1) hits 1.35x and is the most representative of
that case.

The hard ceiling for a deterministic encoder that preserves comprehension
is roughly 1.5x – 2.0x. To go further you have to either (a) use an LLM
in the loop (LLMLingua), (b) use soft tokens (Gist), or (c) restructure
the format (TOON for tables). v0.2 should integrate (c).

## Reproduce

```bash
git clone https://github.com/LucasDuys/monotoken
cd monotoken
npm install
node scripts/build_lexicon.js   # one-time, ~5s
node scripts/bench.js           # runs the table above
```
