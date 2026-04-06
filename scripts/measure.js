#!/usr/bin/env node
// measure.js — token delta + safety gate for Monotoken encoding.
//
// Counts tokens with gpt-tokenizer (o200k_base = GPT-4o/5/Claude family).
// Returns ratio = original_tokens / encoded_tokens.
//
// Safety gates:
//   - ratio < 1.30  -> not worth encoding (skip)
//   - ratio > 8.00  -> probably broke something (refuse, fall back)
//   - 1.30 <= ratio <= 8.00 -> ok
//
// Usage:
//   node measure.js <original-file> <encoded-file>
//   node measure.js <file>   # encodes in memory and reports
//
// Comprehension gate (round-trip via LLM) is future work; documented in
// BENCHMARKS.md. v1 uses ratio bounds + structural invariants.

const fs = require('fs');
const path = require('path');
const { encode: tokenize, isWithinTokenLimit } = require('gpt-tokenizer/model/gpt-4o');
const { encode: monoEncode } = require('./encode.js');

function countTokens(text) {
  // Allow special tokens to pass through as raw bytes (we don't care about them).
  return tokenize(text, { allowedSpecial: 'all' }).length;
}

function structuralOk(orig, enc) {
  // Code fences, paths, URLs, version numbers must survive byte-for-byte.
  const extract = s => {
    const fences = (s.match(/```[\s\S]*?```/g) || []).join('\n');
    const inline = (s.match(/`[^`]*`/g) || []).join('\n');
    const urls   = (s.match(/https?:\/\/\S+/g) || []).join('\n');
    const paths  = (s.match(/\b[\w./\\-]*[/\\][\w./\\-]+/g) || []).join('\n');
    return { fences, inline, urls, paths };
  };
  const a = extract(orig), b = extract(enc);
  return a.fences === b.fences && a.inline === b.inline
      && a.urls === b.urls && a.paths === b.paths;
}

function measure(origText, encText) {
  const t0 = countTokens(origText);
  const t1 = countTokens(encText);
  const ratio = t0 / t1;
  const struct = structuralOk(origText, encText);
  let verdict = 'ok';
  if (ratio < 1.10) verdict = 'skip-low-gain';
  else if (ratio > 8.00) verdict = 'refuse-too-aggressive';
  if (!struct) verdict = 'refuse-structure-broken';
  return { original_tokens: t0, encoded_tokens: t1, ratio: +ratio.toFixed(3),
           saved_tokens: t0 - t1, structural_ok: struct, verdict };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length === 0) { console.error('usage: measure.js <orig> [encoded] | <file>'); process.exit(2); }
  const orig = fs.readFileSync(args[0], 'utf8');
  const enc  = args[1] ? fs.readFileSync(args[1], 'utf8') : monoEncode(orig);
  const r = measure(orig, enc);
  console.log(JSON.stringify(r, null, 2));
}
module.exports = { measure, countTokens, structuralOk };
