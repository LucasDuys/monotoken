#!/usr/bin/env node
// build_lexicon.js — enumerate single-token English words for o200k_base.
// Output: lexicon/o200k.txt (one word per line, sorted, deduped).
//
// Usage: node scripts/build_lexicon.js

const { encode, decode } = require('gpt-tokenizer/model/gpt-4o');
const fs = require('fs');
const path = require('path');

// gpt-tokenizer doesn't expose a public n_vocab, but o200k_base = 200,019 tokens.
// We brute-force decode each id and check round-trip.
const N_VOCAB = 200019;

const single = [];
for (let id = 0; id < N_VOCAB; id++) {
  let s;
  try { s = decode([id]); } catch { continue; }
  if (!s) continue;
  // Strip leading space (BPE prefix-space convention) for matching.
  const stripped = s.replace(/^[ \t]+/, '');
  if (!stripped) continue;
  // Must be ASCII printable.
  if (!/^[\x20-\x7e]+$/.test(stripped)) continue;
  // Must round-trip as a single token in either form (with or without leading space).
  let enc1 = null, enc2 = null;
  try { enc1 = encode(stripped); } catch {}
  try { enc2 = encode(' ' + stripped); } catch {}
  if ((enc1 && enc1.length === 1) || (enc2 && enc2.length === 1)) single.push(stripped);
}

// Filter to a useful working lexicon: lowercase alphabetic, length 2-12.
const useful = [...new Set(
  single
    .map(w => w.toLowerCase())
    .filter(w => /^[a-z]+$/.test(w))
    .filter(w => w.length >= 2 && w.length <= 12)
)].sort();

const outPath = path.join(__dirname, '..', 'lexicon', 'o200k.txt');
fs.writeFileSync(outPath, useful.join('\n') + '\n');
console.log(`wrote ${useful.length} single-token words -> ${outPath}`);
console.log(`sample: ${useful.slice(0, 30).join(', ')}`);
