import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

/** Same cases as Trading OS packages/trading-core/src/ta/labelLayout.test.ts (node:test here). */
import { layoutLabels } from './labelLayout';

describe('layoutLabels', () => {
  it('leaves separate labels alone', () => {
    assert.deepEqual(layoutLabels([{ x: 0, y: 0, w: 40, h: 13 }, { x: 0, y: 30, w: 40, h: 13 }]), [
      { y: 0, hidden: false, moved: false },
      { y: 30, hidden: false, moved: false },
    ]);
  });
  it('stacks an overlapping label one row away, higher priority keeps its spot', () => {
    const out = layoutLabels([{ x: 0, y: 100, w: 40, h: 13 }, { x: 10, y: 104, w: 40, h: 13, priority: 1 }]);
    assert.deepEqual(out[1], { y: 104, hidden: false, moved: false });
    assert.deepEqual(out[0], { y: 100 - 15, hidden: false, moved: true });
  });
  it('hides when every row is taken or the label is fixed', () => {
    const many = Array.from({ length: 9 }, () => ({ x: 0, y: 100, w: 40, h: 13 }));
    const out = layoutLabels(many, { maxSteps: 3 });
    assert.equal(out.filter((p) => !p.hidden).length, 7);
    assert.equal(out.filter((p) => p.hidden).length, 2);
    assert.equal(layoutLabels([{ x: 0, y: 0, w: 10, h: 10 }, { x: 0, y: 2, w: 10, h: 10, fixed: true }])[1].hidden, true);
  });
  it('respects the top / bottom bounds', () => {
    const out = layoutLabels([{ x: 0, y: 0, w: 40, h: 13 }, { x: 0, y: 0, w: 40, h: 13 }], { top: 0, bottom: 100 });
    assert.deepEqual(out[1], { y: 15, hidden: false, moved: true });
  });
});
