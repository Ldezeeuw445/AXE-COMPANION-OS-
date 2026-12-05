import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeBatch1, computeBatch2, computeBatch3, computeBatch4, computeBatch5, type ParityCandle } from './compute';

/**
 * Parity with Trading OS (`packages/trading-core/src/ta/parity`): the shared TA
 * files here must stay byte-identical to the pinned versions, and the output on
 * the shared candles must equal the shared golden. Change them in both apps.
 */
const here = dirname(fileURLToPath(import.meta.url));
const read = (p: string) => readFileSync(join(here, p), 'utf8');
const sha = (p: string) => createHash('sha256').update(readFileSync(join(here, p))).digest('hex');

describe('shared TA parity with Trading OS (batches 1–5)', () => {
  it('shared files are the pinned versions', () => {
    const manifest = JSON.parse(read('manifest.json')) as { files: Record<string, string> };
    for (const [file, hash] of Object.entries(manifest.files)) assert.equal(sha(file), hash, file);
  });
  it('outputs on the parity candles equal the shared golden', () => {
    const candles = JSON.parse(read('candles.json')) as ParityCandle[];
    assert.deepEqual(JSON.parse(JSON.stringify(computeBatch1(candles))), JSON.parse(read('golden.json')));
  });
  it('batch 2 outputs on the parity candles equal the shared golden', () => {
    const candles = JSON.parse(read('candles.json')) as ParityCandle[];
    assert.deepEqual(JSON.parse(JSON.stringify(computeBatch2(candles))), JSON.parse(read('golden-batch2.json')));
  });
  it('batch 3 outputs on the parity candles equal the shared golden', () => {
    const candles = JSON.parse(read('candles.json')) as ParityCandle[];
    assert.deepEqual(JSON.parse(JSON.stringify(computeBatch3(candles))), JSON.parse(read('golden-batch3.json')));
  });
  it('batch 4 outputs on the parity candles equal the shared golden', () => {
    const candles = JSON.parse(read('candles.json')) as ParityCandle[];
    assert.deepEqual(JSON.parse(JSON.stringify(computeBatch4(candles))), JSON.parse(read('golden-batch4.json')));
  });
  it('batch 5 outputs on the parity candles equal the shared golden', () => {
    const candles = JSON.parse(read('candles.json')) as ParityCandle[];
    assert.deepEqual(JSON.parse(JSON.stringify(computeBatch5(candles))), JSON.parse(read('golden-batch5.json')));
  });
});
