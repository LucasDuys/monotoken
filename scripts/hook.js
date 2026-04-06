#!/usr/bin/env node
// hook.js — PostToolUse hook entry point.
//
// Reads Claude Code's tool-use payload from stdin (JSON), checks whether
// the written file matches a planning-file allowlist, encodes in place if
// so, and exits 0 in all other cases. NEVER blocks the tool — user
// experience is unchanged for non-planning files.
//
// Allowlist patterns (relative to repo or absolute):
//   **/PLAN.md
//   **/STATE.md
//   **/frontier.json
//   **/.planning/**/*.md
//   **/.forge/**/*.md
//
// Override via env: MONOTOKEN_DISABLE=1 to fully disable.
// Override via env: MONOTOKEN_PATTERNS="glob1,glob2" to customize.

const fs = require('fs');
const path = require('path');
const { encode } = require('./encode.js');
const { measure } = require('./measure.js');

const DEFAULT_PATTERNS = [
  '**/PLAN.md', '**/STATE.md', '**/frontier.json',
  '**/.planning/**/*.md', '**/.forge/**/*.md'
];

function globToRegex(glob) {
  // Minimal glob: ** = any path, * = any except /, ? = single char
  let re = '^';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i+1] === '*') { re += '.*'; i++; }
    else if (c === '*') re += '[^/\\\\]*';
    else if (c === '?') re += '.';
    else if ('.+^${}()|[]\\'.includes(c)) re += '\\' + c;
    else if (c === '/') re += '[/\\\\]';
    else re += c;
  }
  re += '$';
  return new RegExp(re, 'i');
}

function matchesAny(filePath, patterns) {
  const norm = filePath.replace(/\\/g, '/');
  return patterns.some(p => globToRegex(p).test(norm));
}

function readStdinJson() {
  try {
    const data = fs.readFileSync(0, 'utf8');
    return data ? JSON.parse(data) : {};
  } catch { return {}; }
}

function main() {
  if (process.env.MONOTOKEN_DISABLE === '1') process.exit(0);
  const patterns = (process.env.MONOTOKEN_PATTERNS || '')
    .split(',').map(s => s.trim()).filter(Boolean);
  const allow = patterns.length ? patterns : DEFAULT_PATTERNS;

  const payload = readStdinJson();
  // Claude Code passes tool input under various keys depending on version.
  const filePath =
    payload?.tool_input?.file_path
    || payload?.toolInput?.file_path
    || payload?.file_path
    || process.env.CLAUDE_TOOL_INPUT_file_path;

  if (!filePath || !matchesAny(filePath, allow)) process.exit(0);
  if (!fs.existsSync(filePath)) process.exit(0);

  try {
    const orig = fs.readFileSync(filePath, 'utf8');
    const enc = encode(orig);
    const m = measure(orig, enc);
    if (m.verdict === 'ok') {
      fs.writeFileSync(filePath, enc);
      console.error(`[monotoken] encoded ${path.basename(filePath)}: ${m.original_tokens} -> ${m.encoded_tokens} tokens (${m.ratio}x)`);
    } else {
      console.error(`[monotoken] skipped ${path.basename(filePath)}: ${m.verdict}`);
    }
  } catch (e) {
    console.error(`[monotoken] error on ${filePath}: ${e.message}`);
  }
  process.exit(0);
}

main();
