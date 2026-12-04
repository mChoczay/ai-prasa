import test from 'node:test';
import assert from 'node:assert/strict';
import { codeNodeSource, runCodeNode } from './helpers/code-node.js';

// A lone half of an emoji (UTF-16 surrogate) is valid in a JS string, but the API rejects the request
// body with "unexpected end of hex escape". This stopped the 2026-12-04 edition at the write stage.
const LONE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

test('Build request replaces lone surrogates in the system and user texts', () => {
  const emoji = '😀';
  const [{ json }] = runCodeNode(codeNodeSource('n8n/workflows/claude.workflow.js', 'Build request'), {
    input: [{
      run_id: 'r', step: 'write stories', model: 'claude-sonnet-5-5', effort: 'low', max_tokens: 1000, schema: { type: 'object' },
      system: 'System \uDE00 tail',
      user: `Cut emoji ${emoji.slice(0, 1)} then ok ${emoji}`,
    }],
  });
  const sent = JSON.stringify(json.body);
  assert.doesNotMatch(json.body.system, LONE);
  assert.doesNotMatch(json.body.messages[0].content, LONE);
  assert.ok(json.body.messages[0].content.endsWith(emoji), 'a whole emoji stays');
  assert.doesNotMatch(sent, /\ud[89ab][0-9a-f]{2}(?!\ud[c-f])/i);
});
