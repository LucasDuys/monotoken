#!/usr/bin/env node
// decode.js — best-effort Monotoken -> readable English.
// Monotoken is intentionally lossy (drops fillers/articles), so this is a
// readability pass for humans, not a perfect inverse.

const fs = require('fs');
const path = require('path');

const PHRASES = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'lexicon', 'phrases.json'), 'utf8'));
delete PHRASES._comment;

// Reverse abbreviation map (only safe 1:1 expansions, not substitutions).
const EXPAND = {
  db: 'database', auth: 'authentication', config: 'configuration',
  env: 'environment', func: 'function', repo: 'repository', dir: 'directory',
  param: 'parameter', params: 'parameters', arg: 'argument', args: 'arguments',
  deps: 'dependencies', dep: 'dependency', docs: 'documentation',
  spec: 'specification', specs: 'specifications', req: 'request',
  res: 'response', msg: 'message', msgs: 'messages', prev: 'previous',
  cur: 'current', prod: 'production', dev: 'development', app: 'application',
  rm: 'remove', eg: 'for example', ie: 'that is', esp: 'especially',
  etc: 'and so on', re: 'regarding',
};

function decode(text) {
  return text.replace(/\b([a-z]+)\b/g, (m, w) => EXPAND[w] || m);
}

if (require.main === module) {
  const inPath = process.argv[2];
  if (!inPath) { console.error('usage: decode.js <file>'); process.exit(2); }
  process.stdout.write(decode(fs.readFileSync(inPath, 'utf8')));
}
module.exports = { decode };
