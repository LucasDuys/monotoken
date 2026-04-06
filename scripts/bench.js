#!/usr/bin/env node
// bench.js — run encode + measure on all examples/, print a markdown table.
const fs = require('fs');
const path = require('path');
const { encode } = require('./encode.js');
const { measure } = require('./measure.js');

const DIR = path.join(__dirname, '..', 'examples');
const files = fs.readdirSync(DIR).filter(f => f.endsWith('.md')).sort();

const rows = [];
let totalIn = 0, totalOut = 0;
for (const f of files) {
  const full = path.join(DIR, f);
  const orig = fs.readFileSync(full, 'utf8');
  const enc = encode(orig);
  const m = measure(orig, enc);
  rows.push({ file: f, ...m });
  totalIn += m.original_tokens;
  totalOut += m.encoded_tokens;
  // Save the encoded version next to the original.
  fs.writeFileSync(full + '.mt', enc);
}

console.log('| File | Original tokens | Encoded tokens | Ratio | Saved | Verdict |');
console.log('|---|---:|---:|---:|---:|---|');
for (const r of rows) {
  console.log(`| \`${r.file}\` | ${r.original_tokens} | ${r.encoded_tokens} | ${r.ratio}x | ${r.saved_tokens} | ${r.verdict} |`);
}
console.log(`| **TOTAL** | **${totalIn}** | **${totalOut}** | **${(totalIn/totalOut).toFixed(3)}x** | **${totalIn - totalOut}** | — |`);
console.log(`\nMean reduction: ${(100 * (1 - totalOut/totalIn)).toFixed(1)}%`);
