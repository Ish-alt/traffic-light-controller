import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState,
  computeGreenTime,
  reducer,
} from '../src/traffic/controller.js';

test('green time stays between configured limits', () => {
  const config = { minGreen: 8, maxGreen: 45, baseGreen: 8, secondsPerVehicle: 2.5 };

  assert.equal(computeGreenTime(0, config), 8);
  assert.equal(computeGreenTime(4, config), 18);
  assert.equal(computeGreenTime(40, config), 45);
});

test('raising the minimum green also raises the maximum when needed', () => {
  const state = createInitialState();
  const next = reducer(state, { type: 'SET_CONFIG', patch: { minGreen: 50 } });

  assert.equal(next.config.minGreen, 50);
  assert.equal(next.config.maxGreen, 50);
  assert.equal(state.config.maxGreen, 45);
});

test('lowering the maximum green also lowers the minimum when needed', () => {
  const state = createInitialState();
  const next = reducer(state, { type: 'SET_CONFIG', patch: { maxGreen: 6 } });

  assert.equal(next.config.maxGreen, 6);
  assert.equal(next.config.minGreen, 6);
});

test('the first green is north after the initial all-red clearance', () => {
  const state = {
    ...createInitialState(),
    running: true,
    sensorMode: 'manual',
  };
  const next = reducer(state, { type: 'TICK', dt: state.remaining });

  assert.equal(next.phase, 'GREEN');
  assert.equal(next.current, 0);
});
