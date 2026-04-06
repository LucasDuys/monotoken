# Monotoken

> A deterministic, tokenizer-aware encoder that compresses LLM agent
> planning and state files by ~20-35% — without ever calling an LLM,
> without breaking code, and without changing the user experience.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)](#requirements)
[![Tokenizer](https://img.shields.io/badge/tokenizer-o200k__base-purple.svg)](#how-it-works)
[![Status](https://img.shields.io/badge/status-v0.1%20experimental-orange.svg)](#status)

Monotoken is a [Claude Code skill](https://docs.claude.com/en/docs/claude-code/skills)
**plus** a small Node toolkit. It targets one specific problem:

> **Long-running autonomous agent loops re-read the same plan and state files on
> every iteration. Those files are usually verbose English. The token cost
> compounds.**

Monotoken sits at the file I/O boundary, encodes plan/state files into
a denser-but-still-readable form when they're written, and leaves
everything else (user-facing output, code, security warnings, one-shot
prompts) completely untouched.

---

## Why this exists

Existing approaches to LLM token compression pick exactly one of:

| Approach | Saves input tokens | Cross-model | No LLM in the loop | Doesn't mangle code |
|---|:-:|:-:|:-:|:-:|
| **Caveman** (terse-output prompt) | no | yes | yes | yes |
| **LLMLingua** (LLM-based pruning) | yes | yes | **no** | mostly |
| **Gist / ICAE** (soft tokens) | yes | **no** | yes | yes |
| **TOON** (JSON replacement) | yes | yes | yes | yes |
| **Monotoken** | **yes** | **yes** | **yes** | **yes** |

The cost of being in all four columns is that Monotoken's compression
ratio is modest (1.2x–1.35x in v0.1) compared to LLM-based methods.
The benefit is that it runs synchronously inside a `PostToolUse` hook
with no API key, no latency, and no risk of corrupting a file path.

---

## What it does, in 30 seconds

1. You configure a `PostToolUse` hook in `~/.claude/settings.json` that
   runs `scripts/hook.js` after every `Write` tool call.
2. The hook checks an allowlist (`**/PLAN.md`, `**/STATE.md`,
   `**/frontier.json`, `**/.planning/**/*.md`, `**/.forge/**/*.md`).
   Anything outside the allowlist passes through untouched.
3. For matching files, the encoder:
   - Preserves fenced code, inline code, URLs, file paths, and version numbers **byte-for-byte**.
   - Drops articles, fillers, hedging phrases (`we need to`, `make sure that`, `in order to`, etc.).
   - Substitutes verbose phrases for shorter (often single-token) equivalents.
   - Reformats numbered/bulleted lists for density.
4. The `measure.js` safety gate refuses to write the encoded version if
   the compression ratio is implausibly high (>8x — probably broke
   something), implausibly low (<1.1x — not worth it), or any preserved
   element changed. On refusal, the original file is left in place.
5. The next time the agent reads that file, it gets the encoded version.
   The agent doesn't need to know Monotoken exists.

**User experience is unchanged everywhere except inside the allowlisted
planning files.**

---

## Benchmarks (v0.1)

5 realistic agent-planning documents, measured against `o200k_base`
(the tokenizer used by Claude Opus/Sonnet and GPT-4o/5):

| File | Original | Encoded | Ratio | Saved |
|---|---:|---:|---:|---:|
| GSD phase plan         | 424  | 314  | **1.35x** | 110 |
| Forge frontier         | 407  | 329  | 1.24x     | 78  |
| A2A handoff            | 493  | 404  | 1.22x     | 89  |
| Agent state log        | 334  | 271  | 1.23x     | 63  |
| DB migration plan      | 857  | 651  | 1.32x     | 206 |
| **Total**              | **2515** | **1969** | **1.28x** | **546** |

**Mean reduction: 21.7%.** Zero structural failures. Full methodology and
honest "what's not measured" discussion in [BENCHMARKS.md](BENCHMARKS.md).

---

## Quickstart

### Requirements
- Node 18+
- [Claude Code](https://docs.claude.com/en/docs/claude-code/overview) (optional — the CLI tools work standalone)

### Install as a Claude Code skill

```bash
git clone https://github.com/LucasDuys/monotoken ~/.claude/skills/monotoken
cd ~/.claude/skills/monotoken
npm install
node scripts/build_lexicon.js   # one-time, ~5 seconds
node scripts/bench.js           # verify it works
```

That's it. The skill is now visible to Claude Code and will be invoked
when planning files are being written. To enable the **automatic**
hook-based encoding (recommended), add this to `~/.claude/settings.json`:

```json
{
  "hooks": {
    "PostToolUse": [{
      "matcher": "Write",
      "hooks": [{
        "type": "command",
        "command": "node ~/.claude/skills/monotoken/scripts/hook.js"
      }]
    }]
  }
}
```

On Windows, use the absolute path:
`node C:/Users/YOU/.claude/skills/monotoken/scripts/hook.js`.

### Use it manually

```bash
# Encode a planning doc, write alongside as PLAN.md.mt
node scripts/encode.js path/to/PLAN.md

# Encode in place
node scripts/encode.js path/to/PLAN.md --in-place

# Pipe through stdin
cat PLAN.md | node scripts/encode.js --stdin > PLAN.mt

# Measure token delta + safety verdict
node scripts/measure.js path/to/PLAN.md

# Best-effort decode for human reading
node scripts/decode.js path/to/PLAN.md.mt
```

### Disable temporarily

```bash
MONOTOKEN_DISABLE=1 claude
```

### Customize the allowlist

```bash
MONOTOKEN_PATTERNS="**/notes/**.md,**/*.plan.md" claude
```

---

## How it works

Monotoken is a small, deterministic pipeline:

```
input.md
  │
  ├─► segment ──► [code block] ─────────┐
  │              [inline code] ─────────┤
  │              [file path / URL] ─────┤
  │              [# comment line] ──────┤
  │              [prose]                │
  │                  │                  │
  │                  ▼                  │
  │           mask inline tokens        │
  │                  │                  │
  │                  ▼                  │
  │           lowercase prose           │
  │                  │                  │
  │                  ▼                  │
  │     phrase substitutions (longest   │
  │     first, ~150 phrases)            │
  │                  │                  │
  │                  ▼                  │
  │     filler removal (~120 patterns)  │
  │                  │                  │
  │                  ▼                  │
  │     list reflow (- foo → 1 foo)     │
  │                  │                  │
  │                  ▼                  │
  │           collapse whitespace       │
  │                  │                  │
  │                  ▼                  │
  │           unmask inline tokens      │
  │                  │                  │
  │                  ▼                  │
  └──────────► reassemble ◄─────────────┘
                     │
                     ▼
                  output.mt
                     │
                     ▼
              measure.js gate
            (ratio + structural)
                     │
              ┌──────┴──────┐
              ▼             ▼
            write        keep original
```

The lexicon (`lexicon/o200k.txt`) is built once by enumerating every
token id in `o200k_base` and keeping the strings that round-trip as
exactly one token. The encoder doesn't actually consult this file at
runtime (the substitution map in `lexicon/phrases.json` is the runtime
input), but the lexicon is the ground truth used to verify that
substitutions are tokenizer-cheap.

### What's preserved verbatim

- ` ```fenced code blocks``` `
- `` `inline code` ``
- `https://urls`
- `path/to/file.ts`, `C:\paths\too`
- Version numbers (`v1.2.3`)
- `CamelCase`, `snake_case`, `ALL_CAPS` identifiers
- Lines starting with `#` (markdown headings and English-escape comments)

### What's compressed

- Articles (`a`, `an`, `the`)
- Filler phrases (`just`, `really`, `basically`, `kind of`)
- Hedging (`I think`, `it might be worth`, `we would like to`)
- Verbose phrases collapsed to abbreviations (`database` → `db`, `configuration` → `config`)
- Whitespace and list decoration

---

## Integration recipes

### GSD (Get Shit Done) planning

Monotoken's allowlist already matches `.planning/**/*.md`. No additional
configuration needed — `PLAN.md`, `STATE.md`, and per-phase plans get
encoded automatically when GSD writes them.

### Forge

Frontier files matching `.forge/**/*.md` are auto-encoded. The
`forge-executor` agent reads the encoded form on each iteration with no
changes to Forge itself.

### Subagent A2A handoffs

Two patterns:

1. **In-prompt handoff** — write the handoff to a temp file matching the
   allowlist, the hook encodes it, the subagent reads the file.
2. **Returned-state handoff** — when a subagent returns state for the
   parent to act on, persist it to `STATE.md` and let Monotoken handle
   the rest.

### Long-running loops (ralph-loop, autonomous Forge)

This is where Monotoken pays for itself. A 22% reduction on a 4000-token
state file that's re-read every iteration of a 100-iteration loop is
~88,000 tokens saved per loop run.

---

## Limitations

- **v0.1 ratio is modest.** 1.2x–1.35x. Bigger wins require an LLM in
  the loop (LLMLingua) or a structured replacement format (TOON for
  tabular state). v0.2 will integrate TOON.
- **English-only lexicon.** Phrase substitutions are English. Non-English
  plans get only filler-removal benefits.
- **Tokenizer-tuned.** The lexicon is built for `o200k_base`. Other
  tokenizers get smaller wins. Regenerate with `build_lexicon.js` for
  Llama, Gemini, etc.
- **Round-trip LLM comprehension is not yet measured.** The structural
  gate ensures code/paths survive, but a full "ask a fresh LLM to execute
  the encoded plan" benchmark is v0.2 work and requires API keys. See
  [BENCHMARKS.md](BENCHMARKS.md#whats-measured-vs-not-measured).
- **Lossy by design.** `decode.js` is best-effort; the encoder drops
  fillers permanently. Always keep the original in version control.

---

## Status

**v0.1 — experimental.** Encoder + measurement + hook are working and
benchmarked. Round-trip comprehension testing, TOON integration,
multi-tokenizer lexicons, and an end-to-end loop benchmark are on the
v0.2 roadmap.

This started as an experiment exploring whether the
["Caveman" Claude Code skill](https://github.com/JuliusBrussee/caveman)
could be made deterministic, transmissible across agents, and safe
inside hooks. See the [original idea writeup](#background-reading) for
the full reasoning.

## Roadmap

- [ ] Round-trip LLM comprehension benchmark (Claude + GPT-4o + Llama)
- [ ] TOON integration for tabular state files
- [ ] Lexicons for `cl100k_base`, Llama, Gemini, Mistral tokenizers
- [ ] Real-world end-to-end benchmark inside a Forge or GSD loop
- [ ] Optional aggressive mode that uses an LLM to compress further (LLMLingua-style)
- [ ] Stats hook that logs cumulative tokens saved across a session

## Background reading

- [Caveman](https://github.com/JuliusBrussee/caveman) — the prompt-only inspiration that this experiment generalizes
- [LLMLingua](https://arxiv.org/abs/2310.05736) — LLM-based prompt compression
- [Gist Tokens](https://arxiv.org/abs/2304.08467) — soft-token compression
- [TOON](https://github.com/toon-format/toon) — token-oriented object notation
- [500xCompressor](https://arxiv.org/html/2408.03094v1) — extreme soft-token compression

## Contributing

Issues and PRs welcome. The two areas where help is most valuable:

1. **More phrase substitutions.** Edit `lexicon/phrases.json` and make
   sure your additions are 1-token in `o200k_base` (use `build_lexicon.js`
   to verify).
2. **Real-world benchmark inputs.** Anonymized planning docs from real
   agent loops would significantly improve the benchmark suite.

## License

[MIT](LICENSE)
