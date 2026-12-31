/**
 * Nytårstema i Gistrup Ande TV (29. december – 2. januar):
 * - Nytårsraketter i baggrunden ÆGTE BAG bygningerne i Gistrup (56–136 m ude, så de stiger op
 *   bag hustage, kirke, slot og sygehus og skjules korrekt bag mure og tage med dybdetest).
 * - Festlig nytårspynt på forsiden af bøgehækken (buede lysranker, glitrende kugler, stjerner og 3D-serpentiner).
 * - Hyggelig dansk nytårsstub ved andehuset med kransekagetårn, små Dannebrogsflag, champagnespand, bordbombe og stjernekaster,
 *   festvimpler foran andehusets tag, samt varm havefest-lyskæde så ændernes nytårsfest ses tydeligt hele aftenen.
 */
import * as THREE from 'three';
import { GARDEN } from './types';
import { gardenGroundHeight } from './shelter';

const copenhagenClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Copenhagen',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function copenhagenParts(date: Date): { month: number; day: number; hour: number; minute: number } {
  const map: Record<string, number> = {};
  for (const part of copenhagenClock.formatToParts(date)) {
    if (part.type !== 'literal') map[part.type] = Number(part.value);
  }
  return {
    month: map.month ?? (date.getMonth() + 1),
    day: map.day ?? date.getDate(),
    hour: map.hour ?? date.getHours(),
    minute: map.minute ?? date.getMinutes(),
  };
}

/** Aktivt nytårsvindue: 29. december til og med 2. januar (dansk tid). */
export function isNewYearDate(date: Date): boolean {
  if (!Number.isFinite(date.getTime())) return false;
  const { month, day } = copenhagenParts(date);
  return (month === 12 && day >= 29) || (month === 1 && day <= 2);
}

/** Midnats-festfinale: kl. 23:45–00:35 under nytårsdagene. */
export function isNewYearMidnight(date: Date): boolean {
  if (!isNewYearDate(date)) return false;
  const { hour, minute } = copenhagenParts(date);
  const mins = hour * 60 + minute;
  return mins >= 23 * 60 + 45 || mins <= 35;
}

/**
 * Ændernes nytårsfest om aftenen:
 * Normalt går ænderne i seng kl. ~16:10 om vinteren, men i nytårsdagene bliver de oppe
 * og holder havefest hele aftenen og natten frem til kl. 02:30!
 * (Kun mellem kl. 02:30 og solopgang går de ind i andehuset og sover rusen ud).
 */
export function isNewYearPartyTime(date: Date, isAstronomicalNight: boolean): boolean {
  if (!isNewYearDate(date) || !isAstronomicalNight) return false;
  const { hour, minute } = copenhagenParts(date);
  const mins = hour * 60 + minute;
  return mins >= 15 * 60 || mins < 2 * 60 + 30;
}

export interface FireworkBurstCue {
  x: number;
  y: number;
  z: number;
  age: number;
}

export interface NewYearCelebration {
  group: THREE.Group;
  readonly isActive: boolean;
  readonly latestBurst: FireworkBurstCue | null;
  setDate(date: Date): void;
  setDaylight(light: number): void;
  setLowQuality(low: boolean): void;
  update(time: number, dt: number, wind: number): void;
}

/** Spiralsnoet 3D-serpentine til at hænge uden på bøgehækken. */
class SerpentineCurve extends THREE.Curve<THREE.Vector3> {
  private readonly turns: number;
  private readonly radius: number;
  private readonly length: number;
  constructor(turns = 3.6, radius = 0.040, length = 0.32) {
    super();
    this.turns = turns;
    this.radius = radius;
    this.length = length;
  }
  getPoint(t: number, optionalTarget = new THREE.Vector3()): THREE.Vector3 {
    const angle = t * Math.PI * 2 * this.turns;
    const r = this.radius * (0.45 + 0.68 * Math.sin(t * Math.PI * 0.85));
    return optionalTarget.set(
      Math.cos(angle) * r,
      -t * this.length,
      Math.sin(angle) * r,
    );
  }
}

type BurstStyle = 'peony' | 'willow' | 'ring' | 'crackle';

interface AscendingRocket {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  dist: number;
  age: number;
  fuse: number;
  primary: THREE.Color;
  secondary: THREE.Color;
  style: BurstStyle;
  trailAccum: number;
}

const FIREWORK_PALETTES: ReadonlyArray<readonly [string, string, BurstStyle]> = [
  ['#ffd859', '#ff4d6d', 'peony'],    // Champagne-guld & rubinrød
  ['#ffd24c', '#fff2b2', 'willow'],   // Klassisk dansk guldregn
  ['#4da6ff', '#f0f6ff', 'ring'],     // Kongeblå & sølvring
  ['#ff2e44', '#ffffff', 'peony'],    // Dannebrog rød & kridhvid
  ['#3df29c', '#ffe066', 'crackle'],  // Smaragdgrøn & knitrende guld
  ['#e866ff', '#5ce1e6', 'peony'],    // Festviolet & turkis
  ['#ffb84d', '#ffd980', 'willow'],   // Varm rav-guldregn
  ['#ff5c8a', '#ffd166', 'ring'],     // Rosa-guld & champagne
];

export function createNewYearCelebration(
  scene: THREE.Scene,
  initialDate = new Date(),
): NewYearCelebration {
  const group = new THREE.Group();
  group.name = 'new-year-celebration';
  scene.add(group);

  let seed = 20261231;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // ============================================================================
  // 1. NYTÅRSPYNT UDEN PÅ BØGEHÆKKENS FORSIDE MOD HAVEN
  // ============================================================================
  const hedgeDecorGroup = new THREE.Group();
  hedgeDecorGroup.name = 'new-year-hedge-decor';
  group.add(hedgeDecorGroup);

  interface SwagSpec {
    p0: THREE.Vector3;
    p1: THREE.Vector3;
    inward: THREE.Vector3;
  }

  const swags: SwagSpec[] = [];
  // Hækkens kerne står i GARDEN ± 1.3 m med løvklynger ~1.22 m ind mod plænen,
  // så ydersiden af bladene ligger lige omkring GARDEN ± 0.08 m!
  const northZ = GARDEN.minZ - 0.08; // ~ -4.08 (uden på nordhækkens løv)
  const southZ = GARDEN.maxZ + 0.08; // ~ +4.08 (uden på sydhækkens løv)
  const westX = GARDEN.minX - 0.08;  // ~ -5.33 (uden på vesthækkens løv)
  const eastX = GARDEN.maxX + 0.08;  // ~ +5.33 (uden på østhækkens løv)

  const addEdgeSwags = (
    startX: number,
    startZ: number,
    endX: number,
    endZ: number,
    count: number,
    inX: number,
    inZ: number,
  ) => {
    for (let i = 0; i < count; i++) {
      const t0 = i / count;
      const t1 = (i + 1) / count;
      const y0 = 1.16 + (rand() - 0.5) * 0.04;
      const y1 = 1.16 + (rand() - 0.5) * 0.04;
      swags.push({
        p0: new THREE.Vector3(
          THREE.MathUtils.lerp(startX, endX, t0),
          y0,
          THREE.MathUtils.lerp(startZ, endZ, t0),
        ),
        p1: new THREE.Vector3(
          THREE.MathUtils.lerp(startX, endX, t1),
          y1,
          THREE.MathUtils.lerp(startZ, endZ, t1),
        ),
        inward: new THREE.Vector3(inX, 0, inZ),
      });
    }
  };

  // Nordhækken til højre for andehuset (x = -2.35 til +5.15), samt hele syd-, vest- og østhækken
  addEdgeSwags(-2.35, northZ, 5.15, northZ, 6, 0, 1);
  addEdgeSwags(-5.15, southZ, 5.15, southZ, 8, 0, -1);
  addEdgeSwags(westX, -3.85, westX, 3.85, 6, 1, 0);
  addEdgeSwags(eastX, -3.85, eastX, 3.85, 6, -1, 0);

  const cordMat = new THREE.MeshStandardMaterial({
    color: 0xa68238,
    roughness: 0.40,
    metalness: 0.68,
  });
  const bulbPositions: THREE.Vector3[] = [];
  const baublePositions: Array<{ pos: THREE.Vector3; scale: number; colorIdx: number }> = [];
  const starPositions: Array<{ pos: THREE.Vector3; yaw: number }> = [];

  for (let sIdx = 0; sIdx < swags.length; sIdx++) {
    const sw = swags[sIdx];
    const sag = 0.20 + (sIdx % 2) * 0.04;
    const curvePts: THREE.Vector3[] = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      const pt = new THREE.Vector3().lerpVectors(sw.p0, sw.p1, t);
      pt.y -= Math.sin(t * Math.PI) * sag;
      // Buer svagt ind mod græsplænen, så lys og kugler hænger frit uden på bladene
      pt.addScaledVector(sw.inward, 0.03 + Math.sin(t * Math.PI) * 0.06);
      curvePts.push(pt);
    }
    const curve = new THREE.CatmullRomCurve3(curvePts);
    const cordMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.0075, 5, false), cordMat);
    hedgeDecorGroup.add(cordMesh);

    for (const frac of [0.15, 0.38, 0.62, 0.85]) {
      bulbPositions.push(curve.getPoint(frac));
    }

    for (const [frac, cOffset] of [[0.28, 0], [0.72, 1]] as const) {
      const anchor = curve.getPoint(frac);
      anchor.y -= 0.042;
      baublePositions.push({
        pos: anchor,
        scale: 0.95 + rand() * 0.28,
        colorIdx: (sIdx * 2 + cOffset) % 4,
      });
    }

    starPositions.push({
      pos: sw.p0.clone().addScaledVector(sw.inward, 0.04),
      yaw: Math.atan2(sw.inward.x, sw.inward.z),
    });
  }

  const hedgeBulbGeo = new THREE.SphereGeometry(0.030, 8, 8);
  const hedgeBulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const hedgeLights = new THREE.InstancedMesh(hedgeBulbGeo, hedgeBulbMat, bulbPositions.length);
  hedgeLights.name = 'new-year-hedge-lights';

  const bulbPalette = [
    new THREE.Color('#ffe58f'), // Champagne-guld
    new THREE.Color('#f4f8ff'), // Krystalhvid
    new THREE.Color('#ffb8cf'), // Rosaguld
    new THREE.Color('#9cd4ff'), // Isblå
  ];
  const dummy = new THREE.Object3D();
  const tempCol = new THREE.Color();

  for (let i = 0; i < bulbPositions.length; i++) {
    dummy.position.copy(bulbPositions[i]);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    hedgeLights.setMatrixAt(i, dummy.matrix);
    hedgeLights.setColorAt(i, bulbPalette[i % bulbPalette.length]);
  }
  hedgeLights.instanceMatrix.needsUpdate = true;
  if (hedgeLights.instanceColor) hedgeLights.instanceColor.needsUpdate = true;
  hedgeDecorGroup.add(hedgeLights);

  const baubleGeo = new THREE.SphereGeometry(0.044, 12, 10);
  const baubleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.16,
    metalness: 0.84,
  });
  const hedgeBaubles = new THREE.InstancedMesh(baubleGeo, baubleMat, baublePositions.length);
  hedgeBaubles.name = 'new-year-hedge-baubles';
  const baublePalette = [
    new THREE.Color('#f7c948'), // Guld
    new THREE.Color('#e2e8f0'), // Sølv
    new THREE.Color('#3b82f6'), // Kongeblå
    new THREE.Color('#e11d48'), // Festrød / rubin
  ];
  for (let i = 0; i < baublePositions.length; i++) {
    const bp = baublePositions[i];
    dummy.position.copy(bp.pos);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(bp.scale);
    dummy.updateMatrix();
    hedgeBaubles.setMatrixAt(i, dummy.matrix);
    hedgeBaubles.setColorAt(i, baublePalette[bp.colorIdx]);
  }
  hedgeBaubles.instanceMatrix.needsUpdate = true;
  if (hedgeBaubles.instanceColor) hedgeBaubles.instanceColor.needsUpdate = true;
  hedgeDecorGroup.add(hedgeBaubles);

  const starGeo = new THREE.OctahedronGeometry(0.056, 0);
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xffd54f,
    emissive: 0xffb300,
    emissiveIntensity: 0.45,
    roughness: 0.22,
    metalness: 0.75,
  });
  const hedgeStars = new THREE.InstancedMesh(starGeo, starMat, starPositions.length);
  hedgeStars.name = 'new-year-hedge-stars';
  for (let i = 0; i < starPositions.length; i++) {
    dummy.position.copy(starPositions[i].pos);
    dummy.rotation.set(0, starPositions[i].yaw, Math.PI * 0.25);
    dummy.scale.set(1.0, 1.0, 0.38);
    dummy.updateMatrix();
    hedgeStars.setMatrixAt(i, dummy.matrix);
  }
  hedgeStars.instanceMatrix.needsUpdate = true;
  hedgeDecorGroup.add(hedgeStars);

  // Snoede 3D-serpentiner placeret frit på ydersiden af hækken
  const streamerGeo = new THREE.TubeGeometry(new SerpentineCurve(3.6, 0.040, 0.32), 28, 0.0105, 5, false);
  const streamerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.30,
    metalness: 0.48,
  });
  const streamerSpecs: Array<{ pos: THREE.Vector3; phase: number; yaw: number; scale: number }> = [];
  for (let i = 0; i < swags.length; i++) {
    const sw = swags[i];
    const mid = new THREE.Vector3().lerpVectors(sw.p0, sw.p1, 0.5);
    mid.y = 1.24 + (rand() - 0.5) * 0.05;
    mid.addScaledVector(sw.inward, 0.055);
    streamerSpecs.push({
      pos: mid,
      phase: rand() * Math.PI * 2,
      yaw: rand() * Math.PI * 2,
      scale: 0.92 + rand() * 0.26,
    });
  }
  const streamers = new THREE.InstancedMesh(streamerGeo, streamerMat, streamerSpecs.length);
  streamers.name = 'new-year-streamers';
  const streamerPalette = [
    new THREE.Color('#ffd147'), // Guld
    new THREE.Color('#e8eff7'), // Sølv
    new THREE.Color('#4287f5'), // Blå
    new THREE.Color('#f43f6e'), // Pink-rød
    new THREE.Color('#34d399'), // Smaragd
  ];
  for (let i = 0; i < streamerSpecs.length; i++) {
    const sp = streamerSpecs[i];
    dummy.position.copy(sp.pos);
    dummy.rotation.set(0, sp.yaw, 0);
    dummy.scale.setScalar(sp.scale);
    dummy.updateMatrix();
    streamers.setMatrixAt(i, dummy.matrix);
    streamers.setColorAt(i, streamerPalette[i % streamerPalette.length]);
  }
  streamers.instanceMatrix.needsUpdate = true;
  if (streamers.instanceColor) streamers.instanceColor.needsUpdate = true;
  hedgeDecorGroup.add(streamers);

  // ============================================================================
  // 2. FESTVIMPLER FORAN ANDEHUSETS TAG & VARM FEST-LYSKÆDE OVER FESTPLÆNEN
  // ============================================================================
  const buntingGroup = new THREE.Group();
  buntingGroup.name = 'new-year-shelter-bunting';
  group.add(buntingGroup);

  // Placeret ved z = -1.685, frit foran den grønne rulleskodde-tromle (front ~ -1.705)
  const bStart = new THREE.Vector3(-4.84, 1.43, -1.685);
  const bEnd = new THREE.Vector3(-2.54, 1.43, -1.685);
  const bPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const p = new THREE.Vector3().lerpVectors(bStart, bEnd, t);
    p.y -= Math.sin(t * Math.PI) * 0.095;
    bPts.push(p);
  }
  const buntingCurve = new THREE.CatmullRomCurve3(bPts);
  buntingGroup.add(new THREE.Mesh(new THREE.TubeGeometry(buntingCurve, 16, 0.005, 5, false), cordMat));

  const pennantShape = new THREE.Shape();
  pennantShape.moveTo(-0.056, 0);
  pennantShape.lineTo(0.056, 0);
  pennantShape.lineTo(0, -0.125);
  pennantShape.closePath();
  const pennantGeo = new THREE.ShapeGeometry(pennantShape);
  const goldPennantMat = new THREE.MeshStandardMaterial({
    color: 0xffd24c,
    roughness: 0.28,
    metalness: 0.68,
    side: THREE.DoubleSide,
  });
  const silverPennantMat = new THREE.MeshStandardMaterial({
    color: 0xe6edf7,
    roughness: 0.24,
    metalness: 0.72,
    side: THREE.DoubleSide,
  });
  const redPennantMat = new THREE.MeshStandardMaterial({
    color: 0xc8102e,
    roughness: 0.42,
    metalness: 0.15,
    side: THREE.DoubleSide,
  });
  const pennantMats = [goldPennantMat, silverPennantMat, redPennantMat];
  const warmLanternMat = new THREE.MeshBasicMaterial({ color: 0xffe49c, toneMapped: false });
  for (let i = 1; i <= 11; i++) {
    const pt = buntingCurve.getPoint(i / 12);
    const pen = new THREE.Mesh(pennantGeo, pennantMats[i % pennantMats.length]);
    pen.position.copy(pt);
    buntingGroup.add(pen);
    if (i % 2 === 1) {
      const bulb = new THREE.Mesh(hedgeBulbGeo, warmLanternMat);
      bulb.position.set(pt.x, pt.y + 0.015, pt.z + 0.01);
      buntingGroup.add(bulb);
    }
  }

  // Hyggelig havefest-lyskæde fra andehusets hjørne til en slank træ-lysstolpe ved kanten,
  // så ændernes nytårsfest midt på plænen er varmt oplyst om aftenen og ved midnat!
  const partyCanopyGroup = new THREE.Group();
  partyCanopyGroup.name = 'new-year-party-canopy';
  group.add(partyCanopyGroup);

  const postMat = new THREE.MeshStandardMaterial({ color: 0x5b422d, roughness: 0.88 });
  const partyPostPos = new THREE.Vector3(1.15, 0, -3.92);
  const partyPost = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 2.25, 10), postMat);
  partyPost.position.set(partyPostPos.x, 1.125, partyPostPos.z);
  partyPost.castShadow = true;
  partyCanopyGroup.add(partyPost);

  const stringAnchors: ReadonlyArray<readonly [THREE.Vector3, THREE.Vector3]> = [
    [new THREE.Vector3(-2.52, 1.50, -1.86), new THREE.Vector3(partyPostPos.x, 2.18, partyPostPos.z)],
    [new THREE.Vector3(partyPostPos.x, 2.18, partyPostPos.z), new THREE.Vector3(4.85, 1.38, -3.96)],
  ];
  const lanternBulbGeo = new THREE.SphereGeometry(0.038, 10, 8);
  const lanternPalette = [
    new THREE.Color('#ffe28a'),
    new THREE.Color('#ffd199'),
    new THREE.Color('#ffadc6'),
    new THREE.Color('#fff4cc'),
  ];
  for (const [a, b] of stringAnchors) {
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 10; k++) {
      const t = k / 10;
      const p = new THREE.Vector3().lerpVectors(a, b, t);
      p.y -= Math.sin(t * Math.PI) * 0.24;
      pts.push(p);
    }
    const c = new THREE.CatmullRomCurve3(pts);
    partyCanopyGroup.add(new THREE.Mesh(new THREE.TubeGeometry(c, 16, 0.0045, 5, false), cordMat));
    for (let bIdx = 1; bIdx <= 7; bIdx++) {
      const lp = c.getPoint(bIdx / 8);
      const lMat = new THREE.MeshBasicMaterial({
        color: lanternPalette[bIdx % lanternPalette.length],
        toneMapped: false,
      });
      const lantern = new THREE.Mesh(lanternBulbGeo, lMat);
      lantern.position.set(lp.x, lp.y - 0.025, lp.z);
      partyCanopyGroup.add(lantern);
    }
  }

  // Varmt gyldent fest-ovenlys over plænen når mørket falder på nytårsaften
  const partyLawnLight = new THREE.PointLight(0xffd794, 0, 11.5, 1.25);
  partyLawnLight.position.set(-0.65, 2.65, -0.95);
  partyCanopyGroup.add(partyLawnLight);

  // ============================================================================
  // 3. DANSK NYTÅRSSTUB MED KRANSEKAGETÅRN, CHAMPAGNESPAND, BORDBOMBE & STJERNEKASTER
  // ============================================================================
  const tableGroup = new THREE.Group();
  tableGroup.name = 'new-year-kransekage-table';
  const tableX = -2.18;
  const tableZ = -2.18;
  tableGroup.position.set(tableX, gardenGroundHeight(tableX, tableZ), tableZ);
  group.add(tableGroup);

  const barkMat = new THREE.MeshStandardMaterial({ color: 0x4e3b2c, roughness: 0.92 });
  const woodTopMat = new THREE.MeshStandardMaterial({ color: 0xdcc39c, roughness: 0.78 });
  const stumpH = 0.24;
  const stumpBark = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, stumpH, 20), barkMat);
  stumpBark.position.y = stumpH * 0.5;
  stumpBark.castShadow = true;
  stumpBark.receiveShadow = true;
  const stumpTop = new THREE.Mesh(new THREE.CylinderGeometry(0.232, 0.232, 0.012, 20), woodTopMat);
  stumpTop.position.y = stumpH + 0.004;
  stumpTop.receiveShadow = true;
  tableGroup.add(stumpBark, stumpTop);

  const doily = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.118, 0.005, 20),
    new THREE.MeshStandardMaterial({ color: 0xfbf9f2, roughness: 0.65 }),
  );
  doily.position.set(-0.07, stumpH + 0.010, 0.03);
  tableGroup.add(doily);

  const kransekageGroup = new THREE.Group();
  kransekageGroup.name = 'kransekage-tower';
  kransekageGroup.position.set(-0.07, stumpH + 0.013, 0.03);
  tableGroup.add(kransekageGroup);

  const marzipanMat = new THREE.MeshStandardMaterial({ color: 0xb9823c, roughness: 0.72 });
  const icingMat = new THREE.MeshBasicMaterial({ color: 0xfcfdff });
  const ringCount = 7;
  for (let r = 0; r < ringCount; r++) {
    const frac = r / (ringCount - 1);
    const majorR = THREE.MathUtils.lerp(0.082, 0.018, frac);
    const tubeR = THREE.MathUtils.lerp(0.0135, 0.0095, frac);
    const y = r * 0.021 + tubeR;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(majorR, tubeR, 8, 20), marzipanMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    ring.castShadow = true;
    kransekageGroup.add(ring);

    const icing = new THREE.Mesh(new THREE.TorusGeometry(majorR, 0.0026, 5, 20), icingMat);
    icing.rotation.x = Math.PI / 2;
    icing.position.y = y + tubeR * 0.84;
    kransekageGroup.add(icing);
  }
  const topBallY = ringCount * 0.021 + 0.012;
  const topMarzipan = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), marzipanMat);
  topMarzipan.position.y = topBallY;
  kransekageGroup.add(topMarzipan);

  const stickMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.5 });
  const flagRedMat = new THREE.MeshBasicMaterial({ color: 0xc8102e, side: THREE.DoubleSide });
  const flagWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  for (const side of [-1, 1]) {
    const miniFlag = new THREE.Group();
    miniFlag.position.set(side * 0.004, topBallY + 0.004, 0);
    miniFlag.rotation.z = -side * 0.24;
    miniFlag.rotation.y = side * 0.25;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0016, 0.075, 5), stickMat);
    pole.position.y = 0.036;
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.034, 0.024), flagRedMat);
    cloth.position.set(side * 0.018, 0.060, 0);
    const crossH = new THREE.Mesh(new THREE.PlaneGeometry(0.034, 0.0045), flagWhiteMat);
    crossH.position.set(side * 0.018, 0.060, 0.0006);
    const crossV = new THREE.Mesh(new THREE.PlaneGeometry(0.0045, 0.024), flagWhiteMat);
    crossV.position.set(side * 0.013, 0.060, 0.0006);
    const crossHBack = crossH.clone();
    crossHBack.position.z = -0.0006;
    const crossVBack = crossV.clone();
    crossVBack.position.z = -0.0006;
    miniFlag.add(pole, cloth, crossH, crossV, crossHBack, crossVBack);
    kransekageGroup.add(miniFlag);
  }

  const bucketGroup = new THREE.Group();
  bucketGroup.position.set(0.085, stumpH + 0.010, -0.035);
  tableGroup.add(bucketGroup);

  const silverBucketMat = new THREE.MeshStandardMaterial({
    color: 0xdce4ee,
    roughness: 0.22,
    metalness: 0.85,
  });
  const bucketMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.048, 0.115, 16), silverBucketMat);
  bucketMesh.position.y = 0.058;
  bucketMesh.castShadow = true;
  bucketGroup.add(bucketMesh);

  const iceMat = new THREE.MeshStandardMaterial({
    color: 0xe6f4ff,
    roughness: 0.15,
    metalness: 0.05,
  });
  const iceTop = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.012, 14), iceMat);
  iceTop.position.y = 0.112;
  bucketGroup.add(iceTop);

  const bottleGroup = new THREE.Group();
  bottleGroup.position.set(0.005, 0.09, 0);
  bottleGroup.rotation.z = -0.26;
  bottleGroup.rotation.x = 0.12;
  const bottleGlassMat = new THREE.MeshStandardMaterial({
    color: 0x173d24,
    roughness: 0.18,
    metalness: 0.15,
  });
  const goldFoilMat = new THREE.MeshStandardMaterial({
    color: 0xf4c44e,
    roughness: 0.26,
    metalness: 0.78,
  });
  const bottleBody = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.027, 0.09, 12), bottleGlassMat);
  bottleBody.position.y = 0.02;
  const bottleNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.023, 0.065, 12), goldFoilMat);
  bottleNeck.position.y = 0.088;
  const bottleCork = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.011, 0.016, 10), goldFoilMat);
  bottleCork.position.y = 0.124;
  bottleGroup.add(bottleBody, bottleNeck, bottleCork);
  bucketGroup.add(bottleGroup);

  const popperGroup = new THREE.Group();
  popperGroup.position.set(0.065, stumpH + 0.010, 0.095);
  const popperBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.072, 12),
    new THREE.MeshStandardMaterial({ color: 0xc81d3b, roughness: 0.45 }),
  );
  popperBody.position.y = 0.036;
  popperBody.castShadow = true;
  const popperRim = new THREE.Mesh(new THREE.CylinderGeometry(0.0255, 0.0255, 0.012, 12), goldFoilMat);
  popperRim.position.y = 0.068;
  const popperFuse = new THREE.Mesh(
    new THREE.CylinderGeometry(0.002, 0.002, 0.022, 5),
    new THREE.MeshBasicMaterial({ color: 0x222222 }),
  );
  popperFuse.position.y = 0.082;
  popperFuse.rotation.z = 0.25;
  popperGroup.add(popperBody, popperRim, popperFuse);
  tableGroup.add(popperGroup);

  const confettiGeo = new THREE.CircleGeometry(0.013, 6);
  const confettiMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const confettiCount = 44;
  const confettiMesh = new THREE.InstancedMesh(confettiGeo, confettiMat, confettiCount);
  confettiMesh.name = 'new-year-confetti';
  for (let i = 0; i < confettiCount; i++) {
    const onStump = i < 18;
    const angle = rand() * Math.PI * 2;
    const radius = onStump ? 0.04 + rand() * 0.17 : 0.28 + rand() * 0.26;
    dummy.position.set(
      Math.cos(angle) * radius,
      onStump ? stumpH + 0.012 : 0.012,
      Math.sin(angle) * radius,
    );
    dummy.rotation.set(-Math.PI / 2 + (rand() - 0.5) * 0.2, 0, rand() * Math.PI * 2);
    dummy.scale.setScalar(0.75 + rand() * 0.6);
    dummy.updateMatrix();
    confettiMesh.setMatrixAt(i, dummy.matrix);
    confettiMesh.setColorAt(i, streamerPalette[i % streamerPalette.length]);
  }
  confettiMesh.instanceMatrix.needsUpdate = true;
  if (confettiMesh.instanceColor) confettiMesh.instanceColor.needsUpdate = true;
  tableGroup.add(confettiMesh);

  const sparklerAnchor = new THREE.Vector3(-0.005, stumpH + 0.18, 0.105);
  const sparklerWire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0018, 0.0018, 0.17, 5),
    new THREE.MeshStandardMaterial({ color: 0x8e959e, metalness: 0.8, roughness: 0.3 }),
  );
  sparklerWire.position.set(-0.015, stumpH + 0.095, 0.095);
  sparklerWire.rotation.z = -0.12;
  sparklerWire.rotation.x = 0.12;
  tableGroup.add(sparklerWire);

  const SPARKLER_COUNT = 26;
  const sparklerPos = new Float32Array(SPARKLER_COUNT * 3);
  const sparklerGeo = new THREE.BufferGeometry();
  sparklerGeo.setAttribute('position', new THREE.BufferAttribute(sparklerPos, 3));
  const sparklerMat = new THREE.PointsMaterial({
    color: 0xffe484,
    size: 0.032,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    toneMapped: false,
  });
  const sparklerPoints = new THREE.Points(sparklerGeo, sparklerMat);
  sparklerPoints.name = 'new-year-sparkler';
  tableGroup.add(sparklerPoints);

  const tableWarmLight = new THREE.PointLight(0xffcf6e, 0, 2.2, 1.8);
  tableWarmLight.position.set(0, stumpH + 0.24, 0.05);
  tableGroup.add(tableWarmLight);

  // ============================================================================
  // 4. NYTÅRSRAKETTER ÆGTE BAG BYGNINGERNE I GISTRUP
  // ============================================================================
  const MAX_SPARKS = 1500;
  const sparkPositions = new Float32Array(MAX_SPARKS * 3);
  const sparkColors = new Float32Array(MAX_SPARKS * 3);
  const sparkSizes = new Float32Array(MAX_SPARKS);
  const sparkAlphas = new Float32Array(MAX_SPARKS);

  interface SparkState {
    active: boolean;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    r: number;
    g: number;
    b: number;
    age: number;
    maxLife: number;
    size: number;
    drag: number;
    gravity: number;
    twinkle: number;
  }

  const sparkPool: SparkState[] = Array.from({ length: MAX_SPARKS }, () => ({
    active: false,
    x: 0, y: -50, z: 0,
    vx: 0, vy: 0, vz: 0,
    r: 1, g: 1, b: 1,
    age: 0, maxLife: 1,
    size: 10,
    drag: 1.8,
    gravity: 2.2,
    twinkle: 0,
  }));

  for (let i = 0; i < MAX_SPARKS; i++) {
    sparkPositions[i * 3 + 1] = -50;
  }

  const fireworkGeo = new THREE.BufferGeometry();
  fireworkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
  fireworkGeo.setAttribute('aColor', new THREE.BufferAttribute(sparkColors, 3));
  fireworkGeo.setAttribute('aSize', new THREE.BufferAttribute(sparkSizes, 1));
  fireworkGeo.setAttribute('aAlpha', new THREE.BufferAttribute(sparkAlphas, 1));

  // Dybdetest (depthTest: true) sikrer, at raketter bag nabohuset, slottet, kirken og sygehuset
  // skjules 100% naturligt bag tage, gavle, skorstene og tårne og aldrig skinner igennem mure!
  const fireworkMat = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
    fog: false,
    uniforms: {
      uPixelRatio: { value: 1.0 },
    },
    vertexShader: `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aAlpha;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vColor = aColor;
        vAlpha = aAlpha;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        float dist = max(10.0, -mvPosition.z);
        gl_PointSize = clamp(aSize * uPixelRatio * (62.0 / dist), 2.0, 44.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        if (vAlpha <= 0.004) discard;
        vec2 uv = gl_PointCoord - vec2(0.5);
        float r = length(uv) * 2.0;
        if (r > 1.0) discard;
        float core = pow(max(0.0, 1.0 - r * 1.45), 2.2);
        float halo = pow(max(0.0, 1.0 - r), 1.45);
        vec3 col = mix(vColor * 1.15, vec3(1.0, 0.99, 0.93), core * 0.78);
        float alpha = halo * vAlpha;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const fireworksPoints = new THREE.Points(fireworkGeo, fireworkMat);
  fireworksPoints.name = 'new-year-fireworks';
  fireworksPoints.frustumCulled = false;
  fireworksPoints.onBeforeRender = (renderer) => {
    fireworkMat.uniforms.uPixelRatio.value = renderer.getPixelRatio();
  };
  group.add(fireworksPoints);

  const fireworkSkyLight = new THREE.PointLight(0xffd875, 0, 32, 1.3);
  fireworkSkyLight.position.set(0, 11.0, -8.0);
  group.add(fireworkSkyLight);

  let sparkCursor = 0;
  let lowQuality = false;
  let currentDate = initialDate;
  let daylightLevel = 0.5;
  let active = isNewYearDate(initialDate);
  let midnightFinale = isNewYearMidnight(initialDate);

  const rockets: AscendingRocket[] = [];
  let nextLaunchIn = 0.35;
  let latestBurst: FireworkBurstCue | null = null;
  let skyFlashIntensity = 0;
  const skyFlashColor = new THREE.Color(0xffd875);

  function maxSparkBudget(): number {
    return lowQuality ? 800 : MAX_SPARKS;
  }

  function spawnSpark(
    x: number, y: number, z: number,
    vx: number, vy: number, vz: number,
    color: THREE.Color,
    maxLife: number,
    size: number,
    drag: number,
    gravity: number,
    twinkle = 0,
  ) {
    const budget = maxSparkBudget();
    const s = sparkPool[sparkCursor % budget];
    sparkCursor = (sparkCursor + 1) % budget;
    s.active = true;
    s.x = x;
    s.y = y;
    s.z = z;
    s.vx = vx;
    s.vy = vy;
    s.vz = vz;
    s.r = color.r;
    s.g = color.g;
    s.b = color.b;
    s.age = 0;
    s.maxLife = maxLife;
    s.size = size;
    s.drag = drag;
    s.gravity = gravity;
    s.twinkle = twinkle;
  }

  function launchRocket() {
    // Bygningernes afstand fra haven:
    // - Nabohuset mod vest: ~25–30 m
    // - Slottet mod nordøst: ~32–42 m
    // - Gistrup Kirke mod syd: ~34–44 m
    // - Supersygehuset mod nordvest (vinkel ca. -0.82 til -0.05): ~95–112 m
    // Derfor affyres ALLE raketter mindst 58–88 m ude (og 118–136 m i sygehus-sektoren, inden for camera.far=150),
    // så de fysisk stiger op BAG bygningerne og dækkes korrekt af tage og tårne!
    const preferVista = rand() < 0.65;
    const angle = preferVista
      ? -Math.PI + rand() * Math.PI * 2.0
      : rand() * Math.PI * 2;
    const inHospitalSector = angle > -0.88 && angle < 0.04;
    const dist = inHospitalSector
      ? 118 + rand() * 18
      : 58 + rand() * 30;

    const startX = Math.sin(angle) * dist;
    const startZ = -Math.cos(angle) * dist;
    const startY = 2.2;

    // Eksplosionshøjde skaleres med afstanden (ca. 11–20 graders højde over horisonten),
    // så raketten stiger synligt op bag tagryggene og folder sig ud på himlen over husene.
    const targetBurstY = 1.65 + dist * (0.20 + rand() * 0.14);
    const fuse = 0.95 + rand() * 0.38;
    const g = 5.4;
    const vy = (targetBurstY - startY + 0.5 * g * fuse * fuse) / fuse;
    const vx = (rand() - 0.5) * 4.2;
    const vz = (rand() - 0.5) * 4.2;

    const [c1, c2, style] = FIREWORK_PALETTES[Math.floor(rand() * FIREWORK_PALETTES.length)];
    rockets.push({
      x: startX,
      y: startY,
      z: startZ,
      vx,
      vy,
      vz,
      dist,
      age: 0,
      fuse,
      primary: new THREE.Color(c1),
      secondary: new THREE.Color(c2),
      style,
      trailAccum: 0,
    });
  }

  function explodeRocket(r: AscendingRocket) {
    const countBase = lowQuality ? 48 : 84;
    const style = r.style;
    const count = style === 'willow' ? Math.round(countBase * 1.1) : countBase;
    // Skalér fysisk udbredelseshastighed med afstanden, så buketten fylder naturligt på himlen bag husene
    const distScale = r.dist / 28;
    const speedBase = (style === 'willow' ? 4.3 : 5.4) * distScale;

    const ringNormal = new THREE.Vector3(rand() - 0.5, 0.35 + rand() * 0.65, rand() - 0.5).normalize();
    const ringTangent1 = new THREE.Vector3(1, 0, 0);
    if (Math.abs(ringNormal.dot(ringTangent1)) > 0.85) ringTangent1.set(0, 0, 1);
    ringTangent1.crossVectors(ringNormal, ringTangent1).normalize();
    const ringTangent2 = new THREE.Vector3().crossVectors(ringNormal, ringTangent1).normalize();

    for (let i = 0; i < count; i++) {
      let dx = 0;
      let dy = 0;
      let dz = 0;
      let speed = speedBase * (0.72 + rand() * 0.42);
      const isSecondary = (style === 'ring' ? i >= count * 0.68 : i % 3 === 0);
      const col = isSecondary ? r.secondary : r.primary;

      if (style === 'ring' && i < count * 0.68) {
        const theta = (i / (count * 0.68)) * Math.PI * 2 + (rand() - 0.5) * 0.06;
        const c = Math.cos(theta);
        const s = Math.sin(theta);
        dx = ringTangent1.x * c + ringTangent2.x * s;
        dy = ringTangent1.y * c + ringTangent2.y * s;
        dz = ringTangent1.z * c + ringTangent2.z * s;
        speed = speedBase * 1.05;
      } else {
        const u = rand() * 2 - 1;
        const phi = rand() * Math.PI * 2;
        const root = Math.sqrt(Math.max(0, 1 - u * u));
        dx = root * Math.cos(phi);
        dy = u;
        dz = root * Math.sin(phi);
        if (style === 'ring') speed = speedBase * 0.46;
      }

      const life = style === 'willow'
        ? 1.80 + rand() * 0.75
        : 1.20 + rand() * 0.55;
      const drag = style === 'willow' ? 1.35 : 1.95;
      const gravity = (style === 'willow' ? 2.75 : 2.05) * distScale;
      const size = (style === 'willow' ? 13.5 : 15.0) * (r.dist > 100 ? 1.45 : 1.0);
      const twinkle = style === 'crackle' ? 1.0 : style === 'willow' ? 0.55 : 0.2;

      spawnSpark(
        r.x, r.y, r.z,
        dx * speed + r.vx * 0.2,
        dy * speed + (style === 'willow' ? 0.85 : 0.35) * distScale,
        dz * speed + r.vz * 0.2,
        col,
        life,
        size,
        drag,
        gravity,
        twinkle,
      );
    }

    const flashCol = new THREE.Color('#fff9e6');
    for (let k = 0; k < 6; k++) {
      spawnSpark(
        r.x + (rand() - 0.5) * 0.3,
        r.y + (rand() - 0.5) * 0.3,
        r.z + (rand() - 0.5) * 0.3,
        (rand() - 0.5) * 1.8,
        (rand() - 0.5) * 1.8,
        (rand() - 0.5) * 1.8,
        flashCol,
        0.24,
        25.0,
        3.0,
        0.3,
        0,
      );
    }

    latestBurst = { x: r.x, y: r.y, z: r.z, age: 0 };
    skyFlashColor.copy(r.primary);
    fireworkSkyLight.position.set(
      THREE.MathUtils.clamp(r.x * 0.15, -8, 8),
      11.0,
      THREE.MathUtils.clamp(r.z * 0.15, -8, 8),
    );
    skyFlashIntensity = Math.min(2.2, skyFlashIntensity + 1.35);
  }

  function syncVisibility() {
    active = isNewYearDate(currentDate);
    midnightFinale = isNewYearMidnight(currentDate);
    group.visible = active;
    if (!active) {
      rockets.length = 0;
      latestBurst = null;
      fireworkSkyLight.intensity = 0;
      tableWarmLight.intensity = 0;
      partyLawnLight.intensity = 0;
    }
  }

  syncVisibility();

  const trailColor = new THREE.Color('#ffcf70');
  const rocketHeadColor = new THREE.Color('#fff4cc');

  return {
    group,
    get isActive() {
      return active;
    },
    get latestBurst() {
      return active ? latestBurst : null;
    },
    setDate(date: Date) {
      currentDate = date;
      syncVisibility();
    },
    setDaylight(light: number) {
      daylightLevel = THREE.MathUtils.clamp(light, 0, 1);
    },
    setLowQuality(low: boolean) {
      lowQuality = low;
      fireworkGeo.setDrawRange(0, maxSparkBudget());
    },
    update(time: number, dt: number, wind: number) {
      if (!active) return;
      const step = Math.min(Math.max(dt, 0), 0.1);

      // 1. Funklende lysranke og svajende serpentiner på hækken
      for (let i = 0; i < bulbPositions.length; i++) {
        const base = bulbPalette[i % bulbPalette.length];
        const twinkle = 0.78 + 0.22 * Math.sin(time * 3.6 + i * 1.13);
        tempCol.copy(base).multiplyScalar(twinkle);
        hedgeLights.setColorAt(i, tempCol);
      }
      if (hedgeLights.instanceColor) hedgeLights.instanceColor.needsUpdate = true;

      const swayStrength = 0.04 + Math.min(wind, 8) * 0.018;
      for (let i = 0; i < streamerSpecs.length; i++) {
        const sp = streamerSpecs[i];
        dummy.position.copy(sp.pos);
        dummy.rotation.set(
          Math.sin(time * 2.1 + sp.phase) * swayStrength,
          sp.yaw + Math.sin(time * 1.3 + sp.phase) * 0.15,
          Math.cos(time * 2.5 + sp.phase * 1.3) * swayStrength,
        );
        dummy.scale.setScalar(sp.scale);
        dummy.updateMatrix();
        streamers.setMatrixAt(i, dummy.matrix);
      }
      streamers.instanceMatrix.needsUpdate = true;

      // 2. Knitrende stjernekaster på nytårsstubben & varm festbelysning over plænen om aftenen
      for (let i = 0; i < SPARKLER_COUNT; i++) {
        const phase = (time * 9.5 + i * 0.37) % 1;
        const az = i * 2.39996 + Math.sin(time * 3.1 + i) * 0.4;
        const elev = ((i % 7) / 3.5 - 0.85) * 1.15;
        const rad = phase * (0.055 + (i % 3) * 0.022);
        sparklerPos[i * 3] = sparklerAnchor.x + Math.cos(az) * Math.cos(elev) * rad;
        sparklerPos[i * 3 + 1] = sparklerAnchor.y + Math.sin(elev) * rad - phase * phase * 0.035;
        sparklerPos[i * 3 + 2] = sparklerAnchor.z + Math.sin(az) * Math.cos(elev) * rad;
      }
      (sparklerGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;

      const duskFactor = THREE.MathUtils.clamp(1.2 - daylightLevel * 1.0, 0.12, 1.0);
      tableWarmLight.intensity = (0.75 + 0.18 * Math.sin(time * 19.0)) * duskFactor;
      const partyGlow = THREE.MathUtils.clamp(1.0 - daylightLevel * 1.35, 0, 1);
      partyLawnLight.intensity = partyGlow * (2.35 + 0.08 * Math.sin(time * 2.4));

      // 3. Planlæg og affyr nytårsraketter efter tidspunkt på døgnet
      nextLaunchIn -= step;
      if (nextLaunchIn <= 0) {
        launchRocket();
        if (midnightFinale) {
          if (rand() < 0.55) launchRocket();
          nextLaunchIn = 0.32 + rand() * 0.42;
        } else if (daylightLevel < 0.55) {
          if (rand() < 0.25) launchRocket();
          nextLaunchIn = 0.90 + rand() * 1.05;
        } else {
          nextLaunchIn = 2.1 + rand() * 1.9;
        }
      }

      // 4. Opdater stigende raketter bag husene og deres gnist-haler
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        const distScale = r.dist / 28;
        r.age += step;
        r.vy -= 5.4 * step;
        r.x += (r.vx + wind * 0.22) * step;
        r.y += r.vy * step;
        r.z += r.vz * step;

        r.trailAccum += step;
        while (r.trailAccum >= 0.020) {
          r.trailAccum -= 0.020;
          spawnSpark(
            r.x + (rand() - 0.5) * 0.15 * distScale,
            r.y - 0.12 * distScale,
            r.z + (rand() - 0.5) * 0.15 * distScale,
            (rand() - 0.5) * 0.8 * distScale,
            (-0.8 - rand() * 0.9) * distScale,
            (rand() - 0.5) * 0.8 * distScale,
            trailColor,
            0.36 + rand() * 0.18,
            10.5 * (r.dist > 100 ? 1.4 : 1.0),
            2.4,
            1.6 * distScale,
            0.2,
          );
        }
        spawnSpark(r.x, r.y, r.z, 0, 0, 0, rocketHeadColor, 0.055, 17.0 * (r.dist > 100 ? 1.4 : 1.0), 1.0, 0, 0);

        if (r.age >= r.fuse) {
          explodeRocket(r);
          rockets.splice(i, 1);
        }
      }

      // 5. Opdater eksplosionsstjerner i partikelbufferen
      const budget = maxSparkBudget();
      for (let i = 0; i < budget; i++) {
        const s = sparkPool[i];
        if (!s.active) {
          sparkAlphas[i] = 0;
          continue;
        }
        s.age += step;
        if (s.age >= s.maxLife || s.y < 0.5) {
          s.active = false;
          sparkAlphas[i] = 0;
          sparkPositions[i * 3 + 1] = -50;
          continue;
        }
        const damp = Math.exp(-s.drag * step);
        s.vx *= damp;
        s.vy = s.vy * damp - s.gravity * step;
        s.vz *= damp;
        s.x += (s.vx + wind * 0.15) * step;
        s.y += s.vy * step;
        s.z += s.vz * step;

        const lifeRatio = s.age / s.maxLife;
        let alpha = 1.0 - Math.pow(lifeRatio, 1.65);
        if (s.twinkle > 0 && lifeRatio > 0.38) {
          const strobe = 0.55 + 0.45 * Math.sin(s.age * 34.0 + i * 2.7);
          alpha *= THREE.MathUtils.lerp(1.0, strobe, s.twinkle);
        }

        sparkPositions[i * 3] = s.x;
        sparkPositions[i * 3 + 1] = s.y;
        sparkPositions[i * 3 + 2] = s.z;
        sparkColors[i * 3] = s.r;
        sparkColors[i * 3 + 1] = s.g;
        sparkColors[i * 3 + 2] = s.b;
        sparkSizes[i] = s.size * (1.0 - 0.35 * lifeRatio);
        sparkAlphas[i] = alpha;
      }

      (fireworkGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (fireworkGeo.getAttribute('aColor') as THREE.BufferAttribute).needsUpdate = true;
      (fireworkGeo.getAttribute('aSize') as THREE.BufferAttribute).needsUpdate = true;
      (fireworkGeo.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
      fireworkGeo.setDrawRange(0, budget);

      // 6. Opdater seneste eksplosionsmarkør og himmelglimt
      if (latestBurst) {
        latestBurst.age += step;
        if (latestBurst.age > 2.4) latestBurst = null;
      }
      skyFlashIntensity = Math.max(0, skyFlashIntensity - step * 2.6);
      const nightGlow = THREE.MathUtils.clamp(1.05 - daylightLevel * 1.4, 0, 1);
      fireworkSkyLight.color.copy(skyFlashColor);
      fireworkSkyLight.intensity = skyFlashIntensity * nightGlow * 0.95;
    },
  };
}
