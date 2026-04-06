#!/usr/bin/env node
// encode.js — deterministic English -> Monotoken encoder.
//
// Usage:
//   node encode.js <input-file>             # writes <input>.mt
//   node encode.js <input-file> --in-place  # overwrites input
//   node encode.js --stdin                  # read stdin, write stdout
//
// Pipeline:
//  1. Split into segments. Fenced code blocks, indented code (>=4 spaces),
//     inline `code`, file paths, URLs, and lines starting with `#` are
//     PRESERVED VERBATIM.
//  2. For prose segments: lowercase non-identifier words, apply phrase
//     substitutions (longest-first), strip filler words/phrases, collapse
//     whitespace, drop empty lines.
//  3. Reformat numbered/bulleted step lines to `<id> <rest>` shape.

const fs = require('fs');
const path = require('path');

const PHRASES = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'lexicon', 'phrases.json'), 'utf8'));
delete PHRASES._comment;

const FILLERS = fs.readFileSync(
  path.join(__dirname, '..', 'lexicon', 'fillers.txt'), 'utf8')
  .split('\n').map(s => s.trim()).filter(Boolean);

// Sort phrases longest-first so multi-word matches win.
const PHRASE_KEYS = Object.keys(PHRASES).sort((a, b) => b.length - a.length);
const FILLER_KEYS = FILLERS.slice().sort((a, b) => b.length - a.length);

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Build word-boundary regex for a phrase. Spaces match any whitespace.
function phraseRegex(phrase) {
  const parts = phrase.split(/\s+/).map(escapeRegex).join('\\s+');
  return new RegExp(`\\b${parts}\\b`, 'gi');
}

const PHRASE_PATTERNS = PHRASE_KEYS.map(k => [phraseRegex(k), PHRASES[k]]);
const FILLER_PATTERNS = FILLER_KEYS.map(k => phraseRegex(k));

// --- segmenting ---
// Returns array of {kind, text} where kind is 'code'|'preserve'|'prose'.
function segment(input) {
  const lines = input.split(/\r?\n/);
  const out = [];
  let i = 0;
  let buf = [];
  const flushProse = () => { if (buf.length) { out.push({ kind: 'prose', text: buf.join('\n') }); buf = []; } };

  while (i < lines.length) {
    const line = lines[i];
    // Fenced code block
    if (/^\s*```/.test(line)) {
      flushProse();
      const start = i;
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i])) i++;
      if (i < lines.length) i++; // include closing fence
      out.push({ kind: 'code', text: lines.slice(start, i).join('\n') });
      continue;
    }
    // Indented code (4+ spaces)
    if (/^ {4,}\S/.test(line)) {
      flushProse();
      const start = i;
      while (i < lines.length && (/^ {4,}\S/.test(lines[i]) || lines[i].trim() === '')) i++;
      out.push({ kind: 'code', text: lines.slice(start, i).join('\n') });
      continue;
    }
    // Comment / English-escape line: starts with # (markdown heading or escape)
    if (/^\s*#/.test(line)) {
      flushProse();
      out.push({ kind: 'preserve', text: line });
      i++;
      continue;
    }
    buf.push(line);
    i++;
  }
  flushProse();
  return out;
}

// --- prose encoding ---

// Mask inline `code`, file paths, URLs, version numbers — anything we should
// not lowercase or substitute through.
function maskInline(text) {
  const masks = [];
  const mask = (s) => {
    const id = `\u0001${masks.length}\u0002`;
    masks.push(s);
    return id;
  };
  // inline code
  text = text.replace(/`[^`]*`/g, m => mask(m));
  // URLs
  text = text.replace(/https?:\/\/\S+/g, m => mask(m));
  // file paths (with / or \), or .ext suffix tokens
  text = text.replace(/\b[\w./\\-]*[/\\][\w./\\-]+/g, m => mask(m));
  text = text.replace(/\b[\w-]+\.(?:js|ts|tsx|jsx|py|md|json|yml|yaml|toml|sh|rs|go|java|cpp|c|h|html|css|sql|env)\b/gi, m => mask(m));
  // versions like v1.2.3
  text = text.replace(/\bv?\d+\.\d+(?:\.\d+)?\b/g, m => mask(m));
  // CamelCase identifiers, snake_case, ALL_CAPS
  text = text.replace(/\b(?:[A-Z][a-z]+){2,}\b/g, m => mask(m));
  text = text.replace(/\b[a-z]+(?:_[a-z]+)+\b/g, m => mask(m));
  text = text.replace(/\b[A-Z][A-Z0-9_]{2,}\b/g, m => mask(m));
  return { text, masks };
}

function unmask(text, masks) {
  return text.replace(/\u0001(\d+)\u0002/g, (_, i) => masks[+i]);
}

function encodeProse(text) {
  const { text: masked, masks } = maskInline(text);
  let s = masked;
  // Lowercase only non-masked alphabetic runs.
  s = s.replace(/[A-Za-z]+/g, w => w.toLowerCase());
  // Apply phrase substitutions (longest-first).
  for (const [re, rep] of PHRASE_PATTERNS) {
    s = s.replace(re, rep);
  }
  // Strip fillers.
  for (const re of FILLER_PATTERNS) {
    s = s.replace(re, '');
  }
  // Reformat list items: "- foo" / "* foo" / "1. foo" -> "1 foo"
  s = s.split('\n').map(line => {
    const m = line.match(/^(\s*)(?:[-*]|\d+[.)])\s+(.*)$/);
    return m ? `${m[1]}${m[2]}` : line;
  }).join('\n');
  // Collapse whitespace.
  s = s.replace(/[ \t]+/g, ' ');
  s = s.replace(/ ?([,;:])/g, '$1');
  s = s.split('\n').map(l => l.trim()).filter(l => l.length > 0).join('\n');
  return unmask(s, masks);
}

function encode(input) {
  const segs = segment(input);
  return segs.map(seg => {
    if (seg.kind === 'code' || seg.kind === 'preserve') return seg.text;
    return encodeProse(seg.text);
  }).join('\n');
}

// --- CLI ---
function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error('usage: encode.js <file> [--in-place] | --stdin');
    process.exit(2);
  }
  if (args[0] === '--stdin') {
    let data = '';
    process.stdin.on('data', c => data += c);
    process.stdin.on('end', () => process.stdout.write(encode(data)));
    return;
  }
  const inPath = args[0];
  const inPlace = args.includes('--in-place');
  const input = fs.readFileSync(inPath, 'utf8');
  const output = encode(input);
  if (inPlace) {
    fs.writeFileSync(inPath, output);
    console.error(`encoded in place: ${inPath}`);
  } else {
    const outPath = inPath + '.mt';
    fs.writeFileSync(outPath, output);
    console.error(`encoded -> ${outPath}`);
  }
}

if (require.main === module) main();
module.exports = { encode, encodeProse, segment };
