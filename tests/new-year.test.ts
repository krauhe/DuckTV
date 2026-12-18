import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { getNewYear, getSceneDate, newYearPreviewDate } from '../src/daylight';
import { createNewYear } from '../src/new-year';
import { initialPreferences } from '../src/preferences';

const at = (utc: string) => getNewYear(new Date(utc + 'Z'));

test('the same new year is celebrated on both sides of Copenhagen midnight, every year', () => {
  assert.equal(at('2026-12-30T22:59:59').year, null);
  assert.equal(at('2026-12-30T23:00').year, 2027);
  assert.equal(at('2026-12-31T22:59').year, 2027);
  assert.equal(at('2026-12-31T23:00').year, 2027);
  assert.equal(at('2027-01-01T22:59:59').year, 2027);
  assert.equal(at('2027-01-01T23:00').year, null);
  assert.equal(at('2028-12-31T17:00').year, 2029);
  assert.equal(at('2027-07-14T22:00').year, null);
});

test('fireworks run only from 17:00 to 02:00 with a brief peak around midnight', () => {
  for (const [utc, fireworks, midnight] of [
    ['2026-12-30T20:00', false, false], ['2026-12-31T00:01', false, false],
    ['2026-12-31T15:59:59', false, false], ['2026-12-31T16:00', true, false],
    ['2026-12-31T22:54:59', true, false], ['2026-12-31T22:55', true, true],
    ['2026-12-31T23:00', true, true], ['2026-12-31T23:10', true, false],
    ['2027-01-01T00:59:59', true, false], ['2027-01-01T01:00', false, false],
    ['2027-01-01T17:00', false, false], ['2027-07-14T21:59', false, false],
  ] as const) {
    const state = at(utc);
    assert.equal(state.fireworks, fireworks, utc);
    assert.equal(state.midnight, midnight, utc);
  }
});

test('preview follows the year in Gistrup and respects the scene time slider', () => {
  for (const utc of ['2026-12-18T15:20Z', '2026-12-31T23:01Z', '2027-01-01T19:00Z']) {
    const preview = newYearPreviewDate(new Date(utc));
    assert.deepEqual(getNewYear(getSceneDate(preview,1439)), {year:2027, fireworks:true, midnight:true});
    assert.deepEqual(getNewYear(getSceneDate(preview,720)), {year:2027, fireworks:false, midnight:false});
  }
});

test('first-time night visitors see the show and a saved afternoon remains an afternoon', () => {
  const night = new Date('2026-12-31T23:01Z');
  assert.equal(initialPreferences(undefined, night).timeMode, 'live');
  const storage = {getItem: () => JSON.stringify({timeMode:'manual', minutes:840})};
  assert.equal(initialPreferences(storage, night).timeMode, 'manual');
  assert.equal(initialPreferences(storage, night).minutes, 840);
  assert.equal(initialPreferences(undefined, new Date('2027-01-01T19:00Z')).minutes, 840);
});

test('a change to reduced motion immediately hides the fireworks but keeps the sign', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia');
  const motion = {matches: true};
  Object.defineProperty(globalThis, 'matchMedia', {
    configurable: true, value: (query:string) => query.includes('reduced-motion') ? motion : {matches:true},
  });
  try {
    const scene = new THREE.Scene(), theme = createNewYear(scene);
    theme.setDate(at('2026-12-31T23:00'));
    theme.update(0, true);
    assert.ok(scene.getObjectByName('new-year-sign')?.visible);
    assert.equal(scene.getObjectByName('new-year-fireworks'), undefined);
    motion.matches = false;
    theme.update(1, true);
    const sparks = scene.getObjectByName('new-year-fireworks')!;
    assert.ok(sparks.visible);
    motion.matches = true;
    theme.update(2, true);
    assert.ok(!sparks.visible && scene.getObjectByName('new-year-sign')?.visible);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'matchMedia', previous);
    else Reflect.deleteProperty(globalThis, 'matchMedia');
  }
});

test('decoration is lazy, persists by day and clears after New Year', () => {
  const scene = new THREE.Scene(), theme = createNewYear(scene);
  theme.setDate(at('2026-12-24T17:00'));
  theme.update(0, false);
  assert.equal(scene.children.length, 0);
  theme.setDate(at('2026-12-31T12:00'));
  theme.update(1, false);
  const sign = scene.getObjectByName('new-year-sign')!;
  assert.ok(sign.visible);
  assert.equal(scene.getObjectByName('new-year-fireworks'), undefined);
  theme.setDate(at('2026-12-31T23:00'));
  theme.update(2, false);
  const sky = scene.getObjectByName('new-year-fireworks') as THREE.Points;
  assert.ok(sky.visible);
  const positions = sky.geometry.getAttribute('position');
  for (let frame=0; frame<160; frame++) {
    const time = frame / 10;
    theme.update(time, false);
    const count = sky.geometry.drawRange.count;
    assert.ok(count > 0 && count <= positions.count);
    for (let i=0; i<count; i+=19) {
      assert.ok(Math.hypot(positions.getX(i), positions.getZ(i)) > 25);
      assert.ok(Number.isFinite(positions.getY(i)));
    }
    theme.update(time, true);
    assert.ok(sky.geometry.drawRange.count < count);
    assert.equal(sky.geometry.getAttribute('position'), positions);
  }
  theme.setDate(at('2027-01-01T12:00'));
  theme.update(20, false);
  assert.ok(sign.visible && !sky.visible);
  theme.setDate(at('2027-01-02T12:00'));
  theme.update(21, false);
  assert.ok(!sign.visible && !sky.visible);
  theme.setDate(at('2027-12-31T23:00'));
  theme.update(22, false);
  assert.ok(sign.visible && sky.visible);
  assert.equal(scene.children.length, 2);
});
