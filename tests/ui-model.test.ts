import assert from 'node:assert/strict';
import test from 'node:test';
import {centsInput} from '../src/ui/model.js';

test('typed dollars become exact integer cents', () => {
  assert.equal(centsInput('12'), 1200);
  assert.equal(centsInput('$12.5'), 1250);
  assert.equal(centsInput('1,200.05'), 120005);
  assert.equal(centsInput('-$0.10'), -10);
  assert.equal(Object.is(centsInput('-0'), 0), true);
  assert.equal(centsInput('0.29'), 29);
  assert.equal(centsInput(''), null);
  assert.equal(centsInput('', false), 0);
  for (const bad of ['1.234', '12,00', '1,2345', 'abc', '$', '1e3', '--1']) assert.throws(() => centsInput(bad), /Enter dollars/);
  assert.throws(() => centsInput('90071992547409.92'), /too large/);
});
