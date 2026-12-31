import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTreesAndHolidays, isHalloweenDate, isDecemberHoliday } from '../src/trees.ts';
import { createEnvironment } from '../src/environment.ts';
import { createNewYearCelebration, isNewYearDate, isNewYearMidnight, isNewYearPartyTime } from '../src/new-year.ts';
import { createDuck } from '../src/duck-model.ts';
import { Simulation } from '../src/simulation.ts';

test('deciduous trees behind hedge have foliage in summer/autumn and shed leaves in winter or snow', () => {
  const scene = new THREE.Scene();
  const th = createTreesAndHolidays(scene, new Date('2026-07-15T12:00:00Z'));

  const branches = scene.getObjectByName('deciduous-tree-branches') as THREE.InstancedMesh;
  const canopies = scene.getObjectByName('deciduous-tree-canopies') as THREE.InstancedMesh;
  const pines = scene.getObjectByName('evergreen-pines') as THREE.Group;

  assert.ok(branches, 'deciduous tree branch structure exists');
  assert.ok(canopies, 'deciduous tree canopy mesh exists');
  assert.ok(pines, 'evergreen pines exist behind hedge');
  assert.equal(canopies.visible, true, 'canopies are visible in July');

  // Switch to January (winter) -> leaves are shed
  th.setDate(new Date('2026-01-15T12:00:00Z'));
  assert.equal(canopies.visible, false, 'deciduous trees shed all leaves in winter');

  // Switch back to October -> golden/copper autumn leaves visible, unless snow/frost is active
  th.setDate(new Date('2026-10-25T12:00:00Z'));
  th.setWeather(0, 0, 1);
  assert.equal(canopies.visible, true, 'autumn canopy is visible in October without snow');

  // Activate winter snow preset -> trees shed leaves so bare branches stand against winter sky
  th.setWeather(0.5, 1.0, 1);
  assert.equal(canopies.visible, false, 'deciduous trees are bare during snow preset');
});

test('holidays: Halloween runs Oct 29 - Nov 2 (±2 days) and Christmas runs 1st Sunday of Advent through Dec 27 (3rd Day of Christmas)', () => {
  // Halloween window: 29 Oct .. 2 Nov
  assert.equal(isHalloweenDate(new Date('2026-10-28T12:00:00+01:00')), false, 'Oct 28 is before Halloween window');
  assert.equal(isHalloweenDate(new Date('2026-10-29T12:00:00+01:00')), true, 'Oct 29 is 2 days before Halloween');
  assert.equal(isHalloweenDate(new Date('2026-10-31T18:00:00+01:00')), true, 'Oct 31 is Halloween');
  assert.equal(isHalloweenDate(new Date('2026-11-02T18:00:00+01:00')), true, 'Nov 2 is 2 days after Halloween');
  assert.equal(isHalloweenDate(new Date('2026-11-03T12:00:00+01:00')), false, 'Nov 3 is after Halloween window');

  // Christmas window in 2026: 1st Sunday of Advent is Nov 29, 2026; 3rd Day of Christmas is Dec 27, 2026
  assert.equal(isDecemberHoliday(new Date('2026-11-28T12:00:00+01:00')), false, 'day before 1st Advent has no Christmas tree');
  assert.equal(isDecemberHoliday(new Date('2026-11-29T12:00:00+01:00')), true, '1st Sunday of Advent activates Christmas tree');
  assert.equal(isDecemberHoliday(new Date('2026-12-24T18:00:00+01:00')), true, 'Christmas Eve has Christmas tree');
  assert.equal(isDecemberHoliday(new Date('2026-12-27T18:00:00+01:00')), true, '3rd Day of Christmas (Dec 27) still has Christmas tree');
  assert.equal(isDecemberHoliday(new Date('2026-12-28T12:00:00+01:00')), false, 'Dec 28 removes Christmas tree before New Year');
  assert.equal(isDecemberHoliday(new Date('2026-12-31T18:00:00+01:00')), false, 'New Year Eve does not show Christmas tree');

  // Also check another year (2028, where Dec 24 is Sunday -> 1st Advent is Dec 3, 2028)
  assert.equal(isDecemberHoliday(new Date('2028-12-02T12:00:00+01:00')), false);
  assert.equal(isDecemberHoliday(new Date('2028-12-03T12:00:00+01:00')), true);

  const scene = new THREE.Scene();
  const th = createTreesAndHolidays(scene, new Date('2026-10-30T18:00:00+01:00'));

  const pumpkins = scene.getObjectByName('halloween-pumpkins') as THREE.Group;
  const xmasTree = scene.getObjectByName('garden-christmas-tree') as THREE.Group;
  const fairyLights = scene.getObjectByName('christmas-fairy-lights') as THREE.InstancedMesh;

  assert.ok(pumpkins, 'halloween pumpkins group exists');
  assert.ok(xmasTree, 'garden christmas tree group exists');
  assert.ok(fairyLights, 'christmas fairy lights instanced mesh exists');
  assert.equal(fairyLights.count, 40, 'christmas tree has 40 spiral fairy lights');

  // On Oct 30, Halloween pumpkins are visible and Christmas tree is hidden
  assert.equal(pumpkins.visible, true, 'pumpkins visible in Halloween ±2 days window');
  assert.equal(xmasTree.visible, false, 'christmas tree hidden in late October');

  // Verify pumpkin carvings are recessed into the pumpkin flesh and do not protrude outward from the sides
  pumpkins.traverse((child) => {
    if (child instanceof THREE.Mesh && child.name !== 'halloween-pumpkins') {
      // Check that face meshes (extrusions/shapes) are inset inside the pumpkin shell (z <= 0.88 * r)
      const mat = child.material as THREE.Material;
      if (mat && (mat as THREE.MeshBasicMaterial).color?.getHex?.() === 0xffb830) {
        // Glowing cutout plane
        assert.ok(child.position.z < 0.25, 'glowing carving is recessed within pumpkin radius');
      }
    }
  });

  // Switch to July -> neither holiday decoration is visible
  th.setDate(new Date('2026-07-15T12:00:00Z'));
  assert.equal(pumpkins.visible, false, 'pumpkins hidden in July');
  assert.equal(xmasTree.visible, false, 'christmas tree hidden in July');

  // Switch to December 15 -> Christmas tree with fairy lights is visible
  th.setDate(new Date('2026-12-15T17:00:00Z'));
  th.setWeather(0.3, 0.8, 0.1);
  th.update(5.0);
  assert.equal(pumpkins.visible, false, 'pumpkins hidden in December');
  assert.equal(xmasTree.visible, true, 'christmas tree visible in December');
  // Switch to December 31 (New Year's Eve, even with snow) -> Christmas tree is put away after 3. juledag
  th.setDate(new Date('2026-12-31T17:00:00+01:00'));
  th.setWeather(0.3, 0.9, 0.1);
  assert.equal(xmasTree.visible, false, 'christmas tree is hidden on New Year Eve even with snow');
});

test('environment supports frost and snow weather presets, falling snow, roof snow, and pond ice rim', () => {
  const scene = new THREE.Scene();
  const env = createEnvironment(scene);

  const snowPoints = scene.getObjectByName('weather-snow') as THREE.Points;
  const roofSnow = scene.getObjectByName('shelter-roof-snow') as THREE.Mesh;
  const iceRim = scene.getObjectByName('pond-ice-rim') as THREE.Mesh;

  assert.ok(snowPoints, 'weather-snow particle system exists');
  assert.ok(roofSnow, 'shelter-roof-snow mesh exists');
  assert.ok(iceRim, 'pond-ice-rim mesh exists');
  assert.equal(snowPoints.visible, false, 'snow is hidden in clear weather');

  // Activate snow weather
  env.setWeather({ cloud: 88, wind: 2.2, rain: 0, frost: 0.5, snow: 1, isDay: true });
  env.update(2.0, 1.5);

  assert.equal(snowPoints.visible, true, 'falling snow is visible when snow > 0');
  assert.equal(roofSnow.visible, true, 'shelter roof snow cap appears in snow weather');
  assert.equal(iceRim.visible, true, 'pond ice rim appears in snow/frost weather');

  // Test low-quality mode reduces particle draw range and disables hedge shadows
  const fullSnowDraw = snowPoints.geometry.drawRange.count;
  env.setLowQuality(true);
  assert.ok(snowPoints.geometry.drawRange.count < fullSnowDraw, 'low quality mode reduces snow particle draw range');
  const hedgeCore = scene.getObjectByName('hedge-core') as THREE.InstancedMesh;
  assert.equal(hedgeCore.castShadow, false, 'low quality mode disables hedge shadow casting');
});

test('New Year celebration activates around Dec 29 - Jan 2 with fireworks, hedge decor, kransekage table, and duck party hats', () => {
  assert.equal(isNewYearDate(new Date('2026-12-15T12:00:00Z')), false);
  assert.equal(isNewYearDate(new Date('2026-12-31T14:30:00+01:00')), true);
  assert.equal(isNewYearDate(new Date('2027-01-01T00:10:00+01:00')), true);
  assert.equal(isNewYearDate(new Date('2027-01-05T12:00:00+01:00')), false);

  assert.equal(isNewYearMidnight(new Date('2026-12-31T14:30:00+01:00')), false);
  assert.equal(isNewYearMidnight(new Date('2026-12-31T23:55:00+01:00')), true);
  assert.equal(isNewYearMidnight(new Date('2027-01-01T00:15:00+01:00')), true);

  const scene = new THREE.Scene();
  const ny = createNewYearCelebration(scene, new Date('2026-12-31T23:55:00+01:00'));

  const hedgeDecor = scene.getObjectByName('new-year-hedge-decor') as THREE.Group;
  const hedgeLights = scene.getObjectByName('new-year-hedge-lights') as THREE.InstancedMesh;
  const streamers = scene.getObjectByName('new-year-streamers') as THREE.InstancedMesh;
  const kransekageTable = scene.getObjectByName('new-year-kransekage-table') as THREE.Group;
  const fireworks = scene.getObjectByName('new-year-fireworks') as THREE.Points;

  assert.ok(hedgeDecor && hedgeLights && streamers, 'hedge decorations, lights, and serpentine streamers exist');
  assert.ok(kransekageTable && scene.getObjectByName('kransekage-tower'), 'Danish kransekage table exists');
  assert.ok(fireworks, 'background fireworks particle system exists');
  assert.equal(ny.group.visible, true, 'New Year celebration is visible on Dec 31');

  // Step simulation so at least one rocket launches and explodes in the background
  ny.setDaylight(0.05);
  for (let i = 1; i <= 60; i++) {
    ny.update(i * 0.05, 0.05, 1.5);
  }
  assert.ok(ny.latestBurst !== null, 'firework rocket launches and bursts over Gistrup');
  assert.ok(
    Math.hypot(ny.latestBurst!.x, ny.latestBurst!.z) >= 54,
    'firework bursts behind neighborhood buildings rather than in front of walls',
  );
  const alphaAttr = fireworks.geometry.getAttribute('aAlpha') as THREE.BufferAttribute;
  let activeSparks = 0;
  for (let i = 0; i < alphaAttr.count; i++) {
    if (alphaAttr.getX(i) > 0.01) activeSparks++;
  }
  assert.ok(activeSparks > 20, 'firework burst populates active glowing sparks in sky');

  // Outside New Year window, celebration hides cleanly
  ny.setDate(new Date('2026-07-15T12:00:00Z'));
  assert.equal(ny.group.visible, false, 'New Year celebration hides in summer');

  // Duck party hats default to hidden and toggle cleanly for drake (top hat) and hens (party cones)
  for (const kind of ['drake', 'buff', 'brown', 'pied'] as const) {
    const duck = createDuck(kind);
    const hat = duck.group.getObjectByName('duck-party-hat') as THREE.Group;
    assert.ok(hat, `${kind} has a duck-party-hat attached to head`);
    assert.equal(hat.visible, false, 'party hat is hidden by default outside New Year');
    duck.setPartyHat(true);
    assert.equal(hat.visible, true, 'party hat becomes visible when enabled for New Year');
  }

  // Verify New Year evening party keeps ducks awake and out on the lawn instead of going to bed at 16:15
  assert.equal(isNewYearPartyTime(new Date('2026-12-31T18:30:00+01:00'), true), true);
  assert.equal(isNewYearPartyTime(new Date('2026-12-31T23:55:00+01:00'), true), true);
  assert.equal(isNewYearPartyTime(new Date('2027-01-01T01:45:00+01:00'), true), true);
  assert.equal(isNewYearPartyTime(new Date('2027-01-01T04:00:00+01:00'), true), false, 'ducks finally sleep after 02:30');
  assert.equal(isNewYearPartyTime(new Date('2026-12-15T20:00:00+01:00'), true), false, 'normal winter evening has normal bedtime');

  const sim = new Simulation();
  const partyNight = isNewYearPartyTime(new Date('2026-12-31T22:00:00+01:00'), true);
  sim.setNewYearParty(partyNight);
  sim.setNight(!partyNight);
  for (let t = 0; t < 30; t += 0.1) sim.update(0.1);
  assert.ok(sim.ducks.every(d => d.state !== 'sleep'), 'ducks stay awake partying on New Year Eve at 22:00');
  assert.equal(sim.shelterDoor.closed, 0, 'shelter door stays open during New Year party');
});
