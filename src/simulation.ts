import { feedingPose } from './duck-feeding';
import { GARDEN, POND, type DuckKind, type DuckState, type Vec2 } from './types';
import { drive, DYNAMICS, HOP_GRAVITY, planHop } from './dynamics';
import { perceive, replyChance, followCandidate, wingStimulus, type Needs, type Neighbor } from './social-behavior';
import { DUCK_PROFILES } from './duck-profiles';
import { GESTURE_SECONDS, type GesturePose, type DuckGesture } from './duck-gestures';
import { SHELTER, shelterBeds, gardenGroundHeight, ShelterDoor } from './shelter';
import { resolveDuckContacts } from './duck-collisions';
import { BATH_DUET_SECONDS, bathDuetSteering, type BathDuet } from './bath-duet';

/** Tunable scene timings and distances, in seconds and world units. */
export const BEHAVIOR = {
  maxFrameDt: 0.25,
  stepDt: 0.025,
  foodPieces: 5,
  maxActiveFood: 50,
  castCooldown: 0.7,
  foodSpread: 0.38,
  foodLandingDelay: 0.65,
  foodCleanupDelay: 2,
  foodLifetime: 55,
  pondCastMargin: 0.25,
  pondLandMargin: 0.28,
  edgeMargin: 0.27,
  duckSpacing: 0.47,
  foodVision: 7,
  foodReach: 0.43,
  peckSeconds: 0.52,
  peckConsumeFraction: 0.58,
  approachPauseDistance: 0.42,
  approachPauseSeconds: { buff: 0.18, brown: 0.32, pied: 0.46 },
  nearbyCastRadius: 2.5,
  nearbyCastHesitation: 0.38,
  walkSpeed: 0.82,
  approachSpeed: 0.62,
  swimSpeed: 0.36,
  guardSpeed: 0.55,
  turnSpeed: 2.4,
  // Approximate metres on the ground plane; individual preferences, not measured data.
  viewerDistance: { drake: 1.1, buff: 1.05, brown: 1.15, pied: 1.25 },
  viewerReleaseMargin: .45,
  retreatSpeed: 1.15,
  guardFollowStart: 1.15,
  guardFollowStop: 0.65,
  wanderMin: 2.4,
  wanderMax: 6,
  restMin: 2.2,
  restMax: 4.7,
  restChance: 0.24,
  // Owner-observed activities; rates and durations remain animation choices.
  exploreFirstAt: 8,
  exploreCooldown: 6,
  forageSeconds: 24,
  forageSpeed: .23,
  chaseSeconds: 5,
  chaseSpeed: 1.65,
  // Provisional comfort bouts based on the owner's description, not measured timings.
  comfortFirstAt: 35,
  comfortCooldown: 48,
  preenSeconds: 7,
  sleepSeconds: 14,
  pondVisitMin: 25,
  pondVisitMax: 48,
  swimMin: 6,
  swimMax: 10,
  // Owner's ducks only just manage this low rim: gather themselves before a
  // modest push, with very little height to spare rather than an athletic leap.
  hopPreparation: .48,
  rimClearance: 0.10,
  waterEdgeMargin: 0.51,
  guardScanRate: 1.27,
  guardScanRange: 0.42,
  guardTurnSeconds: 1.6,
  swimBobHeight: 0.010,
  swimBobRate: 2.8,
  swimLookRate: 1.8,
  swimLookRange: 0.18,
  encouragementDelay: 0.45,
  noticeDelay: { buff: 0.45, brown: 1.15, pied: 2.15 },
  // Owner observation: drake dips roughly every three seconds. Other timings
  // and probabilities are provisional animation choices, pending video calibration.
  displayInterval: 3,
  displayDipSeconds: 0.95,
  displayReplyDelay: 1.25,
  displayReplyChance: 0.65,
  displayDuration: 10.5,
  displayFirstAt: 90,
  displayCooldown: 180,
  displayRange: 2.8,
} as const;

export interface Duck {
  preenTarget?:'chest'|'wing';
  followingId?:string;
  gesture?:GesturePose;
  needs: Needs;
  wary: boolean;
  insect?: Vec2;
  mass:number;
  inertia:number;
  vx:number;vz:number;ax:number;az:number;
  angularVelocity:number;
  jumpProgress:number;
  crouch:number;
  landing:number;
  waterEntries:number;
  lastSwimAt?:number;
  mouthOpen:number;
  insectsCaught:number;
  id: string;
  kind: DuckKind;
  x: number;
  z: number;
  /** Body elevation above land; pond transitions clear the rim. */
  y: number;
  /** Radians, with zero facing local +Z. */
  heading: number;
  state: DuckState;
  speed: number;
  /** Signed head yaw in radians. */
  look: number;
  /** Peck animation strength in [0, 1]. */
  peck: number;
  upright: number;
  headTilt: number;
  displayDip: number;
  mud?: number;
  oneLeg?: boolean;
  trot?: boolean;
  snail?: { progress: number; shaking: boolean };
}

export interface Courtship {
  replyDecided: boolean;
  partnerId: string;
  startedAt: number;
  responds: boolean;
  /** Mutual display is a possible precursor, never a guaranteed mating. */
  mutualDisplay: boolean;
}

export interface Food {
  id: string;
  x: number;
  z: number;
  /** Seconds since cast. Render falling pasta until `landed` is true. */
  age: number;
  landed: boolean;
  eaten: boolean;
  eatenAt?: number;
  carriedBy?:string;
}

interface Intent {
  followCandidateId?:string;
  followSeenFor:number;
  followUntil:number;
  followAgainAt:number;
  gestureAt:number;
  gestureStarted:number;
  imitateAgainAt:number;
  respondAt?:number;
  roosting: boolean;
  daylightAt?:number;
  wakeBathAt?:number;
  activityScale?:number;
  displayAt: number;
  social: ReturnType<typeof perceive>;
  insectEscape?: { started: number; velocity: Vec2 };
  snapAt?:number;
  drinkTarget?:Vec2;
  drinkUntil?:number;
  retreating: boolean;
  retreatTarget?: Vec2;
  viewerSide?: number;
  exploreAt: number;
  exploreStarted: number;
  exploreCount: number;
  forageStep: number;
  moved:boolean;
  crossingFrom?: Vec2;
  bathEntry?: {shore:Vec2;water:Vec2;wait:Vec2};
  crossingY?: number;
  landedAt:number;
  postBathStage?:number;
  comfortAt: number;
  comfortUntil: number;
  comfortCount: number;
  headingTarget: number;
  guardMoving: boolean;
  idleFor: number;
  route?: { target: Vec2; side: number };
  target: Vec2;
  timer: number;
  noticeUntil: number;
  peckTimer: number;
  handlingSeconds?:number;
  approachTravel: number;
  approachPaused: boolean;
  pauseUntil: number;
  pondVisitAt: number;
  swimUntil: number;
  swimCalmUntil?: number;
  phase: 'shore' | 'cross';
  queueAt: number;
  crossTime: number;
  foodId?: string;
  snailCatchAt?: number;
  snailTimer?: number;
  lastGreetingWagAt?: number;
  yieldUntil?: number;
  yieldSide?: number;
  contactDuckId?: string;
  contactTime?: number;
}

const kinds: DuckKind[] = ['drake', 'buff', 'brown', 'pied'];
const shore: Vec2 = { x: POND.x - POND.radius - 0.39, z: POND.z };
const waterGate: Vec2 = { x: POND.x - POND.radius + 0.60, z: POND.z };
const waitSlots: Record<DuckKind, Vec2> = {
  drake: { x: shore.x - 1.1, z: shore.z - .65 },
  buff: { x: shore.x - 0.55, z: shore.z - 0.65 },
  brown: { x: shore.x - 0.55, z: shore.z + 0.65 },
  pied: { x: shore.x - 1.1, z: shore.z },
};

function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export interface SpawnZone {
  name: string;
  label: string;
  starts: Array<{ x: number; z: number; heading: number }>;
}

export const START_ZONES: readonly SpawnZone[] = [
  {
    name: 'shelter-front',
    label: 'Foran andehuset',
    starts: [
      { x: -1.65, z: 0.0, heading: 0.3 },
      { x: -0.55, z: 0.45, heading: 0.7 },
      { x: -1.15, z: -0.82, heading: -0.25 },
      { x: -2.15, z: -0.48, heading: 0.15 },
    ],
  },
  {
    name: 'center-lawn',
    label: 'Midt på plænen',
    starts: [
      { x: -0.40, z: 0.85, heading: 0.9 },
      { x: 0.55, z: 0.60, heading: -0.5 },
      { x: 0.10, z: 1.35, heading: 1.4 },
      { x: -0.80, z: 0.25, heading: 0.2 },
    ],
  },
  {
    name: 'bath-stones',
    label: 'Ved havefliserne mod muslingebassinet',
    starts: [
      { x: 0.10, z: -0.40, heading: 1.1 },
      { x: 0.25, z: 0.25, heading: -0.8 },
      { x: -0.45, z: -0.20, heading: 0.4 },
      { x: -0.30, z: 0.40, heading: -0.3 },
    ],
  },
  {
    name: 'south-garden',
    label: 'I den solrige forhave mod syd',
    starts: [
      { x: 0.50, z: 2.10, heading: -0.6 },
      { x: 1.40, z: 1.80, heading: 2.2 },
      { x: 0.85, z: 1.40, heading: 0.3 },
      { x: 1.55, z: 2.30, heading: -1.7 },
    ],
  },
  {
    name: 'west-lawn',
    label: 'Langs den vestlige plæne under bøgehækken',
    starts: [
      { x: -2.35, z: 1.10, heading: 0.4 },
      { x: -3.05, z: 0.65, heading: -0.2 },
      { x: -2.45, z: 0.30, heading: 1.0 },
      { x: -3.25, z: 1.40, heading: -0.7 },
    ],
  },
  {
    name: 'path-crossing',
    label: 'Langs den patinerede andesti',
    starts: [
      { x: -0.60, z: -0.75, heading: 1.5 },
      { x: -0.10, z: -1.35, heading: 0.8 },
      { x: -0.85, z: -1.50, heading: -0.3 },
      { x: -1.30, z: -0.85, heading: 1.1 },
    ],
  },
];

export interface SimulationOptions {
  spawnZone?: string | number;
  starts?: Array<{ x: number; z: number; heading: number }>;
  randomStarts?: boolean;
}

/** Pure scene simulation. Random input lets tests replay the same flock. */
export class Simulation {
  spawnZone?: SpawnZone;
  private weather = { rain: 0, wind: 1.5 };
  setWeather(w: { rain?: number; wind?: number }): void {
    if (w.rain !== undefined) this.weather.rain = w.rain;
    if (w.wind !== undefined) this.weather.wind = w.wind;
  }
  ducks: Duck[] = [];
  foods: Food[] = [];
  time = 0;
  courtship: Courtship | null = null;
  bathDuet: BathDuet | null = null;
  private nextBathDuetAt = 12;
  private bathDuetId = 0;
  night = false;
  newYearParty = false;
  readonly shelterDoor=new ShelterDoor();

  private intents = new Map<string, Intent>();
  private viewer: Vec2 = { x: 6, z: 8.8 };
  private nextFoodId = 0;
  private lastCast = -Infinity;

  constructor(
    private readonly random: () => number = Math.random,
    options?: SimulationOptions | Array<{ x: number; z: number; heading: number }>
  ) {
    this.reset(options);
  }

  reset(options?: SimulationOptions | Array<{ x: number; z: number; heading: number }>): void {
    this.shelterDoor.reset();
    this.time = 0;
    this.courtship = null;
    this.bathDuet = null;
    this.nextBathDuetAt = 12;
    this.foods = [];
    this.nextFoodId = 0;
    this.lastCast = -Infinity;
    this.intents.clear();

    let starts: Array<{ x: number; z: number; heading: number }>;
    if (Array.isArray(options)) {
      starts = options;
      this.spawnZone = undefined;
    } else if (options?.starts) {
      starts = options.starts;
      this.spawnZone = undefined;
    } else if (options?.spawnZone !== undefined) {
      const zone = typeof options.spawnZone === 'number'
        ? START_ZONES[Math.max(0, Math.min(START_ZONES.length - 1, options.spawnZone))]
        : (START_ZONES.find(z => z.name === options.spawnZone) ?? START_ZONES[0]);
      this.spawnZone = zone;
      starts = zone.starts.map(s => ({ ...s }));
    } else if (options?.randomStarts || this.random === Math.random) {
      // I browseren vælges et tilfældigt startområde i haven samt en let organisk positions-variation
      const zoneIdx = Math.floor(Math.random() * START_ZONES.length);
      const zone = START_ZONES[zoneIdx];
      this.spawnZone = zone;
      const jx = (Math.random() - 0.5) * 0.20;
      const jz = (Math.random() - 0.5) * 0.20;
      starts = zone.starts.map(s => {
        const safe = this.safeLand({ x: s.x + jx, z: s.z + jz });
        return { x: safe.x, z: safe.z, heading: s.heading + (Math.random() - 0.5) * 0.3 };
      });
    } else {
      // Deterministic fallback for test suites
      this.spawnZone = START_ZONES[0];
      starts = START_ZONES[0].starts.map(s => ({ ...s }));
    }
    const variedStart=!Array.isArray(options)&&!options?.starts&&options?.spawnZone===undefined&&(this.random===Math.random||options?.randomStarts===true);
    if(variedStart){
      // Shuffle identities between safe slots; each bird also chooses its own gaze.
      for(let i=starts.length-1;i>0;i--){const j=Math.floor(this.random()*(i+1));[starts[i],starts[j]]=[starts[j],starts[i]];}
      starts=starts.map(s=>({...s,heading:s.heading+this.range(-1.0,1.0)}));
    }
    this.ducks = kinds.map((kind, index) => {
      const start = starts[index];
      const activities:DuckState[]=kind==='drake'?['guard','guard','forage','preen']:['wander','rest','forage','preen'];
      const initialState=activities[Math.min(activities.length-1,Math.floor(this.random()*activities.length))];
      const duck: Duck = {
        needs: { bath: variedStart?this.range(.05,.55):.1+index*.06, rest: variedStart?this.range(.06,.4):.12+index*.035, sociability: [ .85,.7,.9,1 ][index] },
        mass:[2,1.7,1.85,1.8][index],inertia:[2,1.7,1.85,1.8][index]*.12,vx:0,vz:0,ax:0,az:0,angularVelocity:0,
        jumpProgress:-1,crouch:0,landing:0,waterEntries:0,lastSwimAt:-Infinity,mouthOpen:0,insectsCaught:0,mud:0,
        id: kind, kind, x: start.x, z: start.z, y: 0, wary: false,
        heading: start.heading, state: initialState,
        speed: 0, look: 0, peck: 0, upright: initialState==='forage'||initialState==='preen'?0:1, headTilt: 0, displayDip: 0,
        preenTarget:initialState==='preen'?(this.random()<.5?'chest':'wing'):undefined,
      };
      this.intents.set(duck.id, {
        followSeenFor:0,followUntil:0,followAgainAt:0,gestureAt:this.range(10,40),gestureStarted:0,imitateAgainAt:0,
        roosting: false,
        displayAt: BEHAVIOR.displayFirstAt,
        social: { calm: 0, activity: 0, bathing: 0, foraging:0, center: undefined },
        retreating: false,
        exploreAt: this.range(5,22),
        exploreStarted: initialState==='forage'?-this.range(0,3):0, exploreCount: index % 2, forageStep: -1,
        moved:false,landedAt:-Infinity,
        comfortAt: this.range(15,45),
        comfortUntil: initialState==='preen'?this.range(4,10):0, comfortCount: 0,
        headingTarget: start.heading, guardMoving: false, idleFor: 0,
        target: { x: start.x, z: start.z }, timer: initialState==='rest'?this.range(3,9):0, noticeUntil: 0,
        peckTimer: 0, approachTravel: 0, approachPaused: false, pauseUntil: 0,
        pondVisitAt: this.range(BEHAVIOR.pondVisitMin, BEHAVIOR.pondVisitMax) + index * 3,
        swimUntil: 0, phase: 'shore', queueAt: Infinity, crossTime: 0,
        yieldUntil: 0, yieldSide: 1,
      });
      return duck;
    });
  }

  castFood(x: number, z: number): boolean {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    if (x < GARDEN.minX || x > GARDEN.maxX || z < GARDEN.minZ || z > GARDEN.maxZ) return false;
    if (distance({ x, z }, POND) < POND.radius + BEHAVIOR.pondCastMargin) return false;
    if (this.time - this.lastCast < BEHAVIOR.castCooldown) return false;
    if (this.foods.filter(food => !food.eaten).length + BEHAVIOR.foodPieces > BEHAVIOR.maxActiveFood) return false;

    this.lastCast = this.time;
    this.endDisplay();
    for (let i = 0; i < BEHAVIOR.foodPieces; i++) {
      const angle = this.random() * Math.PI * 2;
      const radius = Math.sqrt(this.random()) * BEHAVIOR.foodSpread;
      let px = clamp(x + Math.cos(angle) * radius, GARDEN.minX + 0.08, GARDEN.maxX - 0.08);
      let pz = clamp(z + Math.sin(angle) * radius, GARDEN.minZ + 0.08, GARDEN.maxZ - 0.08);
      if (distance({ x: px, z: pz }, POND) < POND.radius + 0.12) {
        px = x;
        pz = z;
      }
      this.foods.push({ id: `food-${this.nextFoodId++}`, x: px, z: pz, age: 0, landed: false, eaten: false });
    }
    for (const duck of this.ducks) {
      if (duck.kind === 'drake' || duck.state === 'eat' || !['notice', 'approach'].includes(duck.state)) continue;
      if (distance(duck, { x, z }) > BEHAVIOR.nearbyCastRadius) continue;
      const intent = this.intents.get(duck.id)!;
      duck.state = 'notice';
      intent.noticeUntil = Math.max(intent.noticeUntil, this.time + BEHAVIOR.nearbyCastHesitation);
    }
    return true;
  }

  update(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const elapsed = Math.min(dt, BEHAVIOR.maxFrameDt);
    const steps = Math.ceil(elapsed / BEHAVIOR.stepDt);
    const step = elapsed / steps;
    for (let i = 0; i < steps; i++) this.tick(step);
  }

  setViewer(x: number, z: number): void {
    if (Number.isFinite(x) && Number.isFinite(z)) this.viewer = { x, z };
  }

  setNight(night: boolean): void {
    if(this.night===night)return;
    this.night=night;
    for(const [index,duck] of this.ducks.entries()){
      const intent=this.intents.get(duck.id)!;
      intent.daylightAt=night?this.time:this.time+1+index*2.4+this.range(0,2);
    }
  }

  setNewYearParty(party: boolean): void {
    if (this.newYearParty === party) return;
    this.newYearParty = party;
    if (party) {
      for (const duck of this.ducks) {
        const intent = this.intents.get(duck.id)!;
        if (duck.kind === 'drake') intent.displayAt = Math.min(intent.displayAt, this.time + 6);
        intent.gestureAt = Math.min(intent.gestureAt, this.time + this.range(3, 10));
      }
    }
  }

  private tick(dt: number): void {
    this.shelterDoor.update(dt,this.night,this.ducks);
    this.time += dt;
    for (const food of this.foods) {
      food.age += dt;
      food.landed = food.age >= BEHAVIOR.foodLandingDelay;
    }
    this.foods = this.foods.filter(food => food.age < BEHAVIOR.foodLifetime && (!food.eaten || this.time - (food.eatenAt ?? this.time) < BEHAVIOR.foodCleanupDelay));
    const neighbors: Neighbor[] = this.ducks.map(({id,x,z,state,speed,heading,followingId,gesture})=>({id,x,z,state,speed,heading,followingId,gesture:gesture?{...gesture}:undefined}));
    for (const duck of this.ducks) {
      const intent = this.intents.get(duck.id)!;
      intent.social = perceive(duck,neighbors);
      // Sustained nearby foraging advances this bird's interest, without copying a pose.
      // Snegle-vejr: regn fremmer hurtigere overgang til fødesøgning (sneglejagt i græsset)
      if(['wander','guard','rest'].includes(duck.state)&&intent.exploreAt>this.time+1)
        intent.exploreAt-=dt*(intent.social.foraging*duck.needs.sociability*1.8 + (this.weather.rain > 0.25 ? this.weather.rain * 1.6 : 0));
      this.observeFlock(duck,intent,neighbors,dt);
      if(!this.night&&!this.courtship&&!duck.gesture&&!intent.retreating&&!this.foods.some(f=>!f.eaten)&&
        ['wander','rest','guard'].includes(duck.state)&&this.time>=intent.imitateAgainAt&&wingStimulus(duck,neighbors)){
        intent.imitateAgainAt=this.time+(this.newYearParty?12:35);
        if(this.random()<(this.newYearParty?.78:.4)*duck.needs.sociability)
          intent.respondAt=this.time+DUCK_PROFILES[duck.kind].followDelay+this.range(.35,1.05);
      }
      duck.needs.bath = clamp(duck.needs.bath + dt*(duck.state==='swim' ? -.13 : .018+intent.social.bathing*.015),0,1);
      duck.needs.rest = this.newYearParty
        ? Math.min(0.45, duck.needs.rest)
        : clamp(duck.needs.rest + dt*(duck.state==='sleep' ? -.065 : .009+Math.min(2,duck.speed)*.009),0,1);
      if (['wander', 'guard'].includes(duck.state) && !duck.gesture && this.time > (intent.lastGreetingWagAt ?? 0) + (this.newYearParty ? 8 : 20) && !this.foods.some(f => !f.eaten)) {
        const friend = neighbors.find(n => n.id !== duck.id && distance(duck, n) < 0.85);
        const wagHash = Math.sin(this.time * 7.3 + this.ducks.indexOf(duck) * 13.7);
        if (friend && wagHash > 0.45) {
          duck.gesture = { kind: 'tailWag', progress: 0, side: wagHash > 0.7 ? 1 : -1 };
          intent.gestureStarted = this.time;
          intent.lastGreetingWagAt = this.time;
        }
      }
    }
    // Deadlock detection: if two walking ducks are stuck in mutual contact, break deadlock immediately
    for (let i = 0; i < this.ducks.length; i++) {
      for (let j = i + 1; j < this.ducks.length; j++) {
        const a = this.ducks[i], b = this.ducks[j];
        const intentA = this.intents.get(a.id)!;
        const intentB = this.intents.get(b.id)!;
        const aWalking = (a.state === 'wander' || a.state === 'guard') && intentA.moved;
        const bWalking = (b.state === 'wander' || b.state === 'guard') && intentB.moved;
        if (!aWalking || !bWalking) {
          if (intentA.contactDuckId === b.id) { intentA.contactDuckId = undefined; intentA.contactTime = 0; }
          if (intentB.contactDuckId === a.id) { intentB.contactDuckId = undefined; intentB.contactTime = 0; }
          continue;
        }
        if (intentA.retreating || intentB.retreating || this.foods.some(f => !f.eaten) || this.courtship) continue;
        const dist = Math.hypot(a.x - b.x, a.z - b.z);
        if (dist < BEHAVIOR.duckSpacing + 0.04) {
          intentA.contactTime = (intentA.contactDuckId === b.id ? (intentA.contactTime ?? 0) : 0) + dt;
          intentA.contactDuckId = b.id;
          intentB.contactTime = (intentB.contactDuckId === a.id ? (intentB.contactTime ?? 0) : 0) + dt;
          intentB.contactDuckId = a.id;
          if ((intentA.contactTime ?? 0) > 0.35 || (intentB.contactTime ?? 0) > 0.35) {
            const aHasPriority = a.kind === 'drake' ? true : b.kind === 'drake' ? false : i < j;
            const yieldingDuck = aHasPriority ? b : a;
            const yieldIntent = aHasPriority ? intentB : intentA;
            const leaderDuck = aHasPriority ? a : b;
            yieldIntent.yieldUntil = this.time + 0.85;
            yieldIntent.yieldSide = (i % 2 === 0 ? 1 : -1);
            if (['wander', 'guard'].includes(yieldingDuck.state)) {
              yieldingDuck.followingId = leaderDuck.id;
              yieldIntent.followUntil = this.time + 4.5;
              yieldIntent.followSeenFor = 0;
              yieldIntent.route = undefined;
            }
            intentA.contactTime = 0;
            intentB.contactTime = 0;
          }
        } else {
          if (intentA.contactDuckId === b.id) { intentA.contactDuckId = undefined; intentA.contactTime = 0; }
          if (intentB.contactDuckId === a.id) { intentB.contactDuckId = undefined; intentB.contactTime = 0; }
        }
      }
    }
    this.updateDisplay();
    this.updateBathDuet();

    for (const duck of this.ducks) {
      const intent = this.intents.get(duck.id)!;
      intent.moved=false;
      duck.wary=false;
      duck.mouthOpen=0;
      duck.landing*=Math.exp(-dt*14);
      if(this.avoidViewer(duck,intent,dt)){
        if(!intent.moved)this.brake(duck,intent,dt);
        this.updateExpression(duck,dt);continue;
      }
      if(this.shelterBehavior(duck,intent,dt)){
        if(!intent.moved)this.brake(duck,intent,dt);
        this.updateExpression(duck,dt);continue;
      }
      if (this.courtship && (duck.kind === 'drake' || duck.id === this.courtship.partnerId)) {
        const partner = this.ducks.find(other => duck.kind === 'drake' ? other.id === this.courtship!.partnerId : other.kind === 'drake')!;
        duck.state = duck.kind === 'drake' ? 'guard' : 'rest';
        duck.peck = 0;
        duck.look = 0;
        if(duck.kind==='drake')this.face(duck, partner);
        this.brake(duck,intent,dt);
        this.updateExpression(duck, dt);
        continue;
      }
      if(duck.gesture&&duck.gesture.kind!=='tailWag'&&!(duck.gesture.kind==='wingFlap'&&duck.speed>.08)&&!this.night&&!this.foods.some(f=>!f.eaten)){
        this.brake(duck,intent,dt);this.updateExpression(duck,dt);continue;
      }
      if (this.comfort(duck, intent)) { this.brake(duck,intent,dt);this.updateExpression(duck, dt); continue; }
      if (this.followFlock(duck,intent,neighbors,dt)) { /* A bounded, individual following bout. */ }
      else if (this.explore(duck, intent, dt)) { /* Local prey/ground interest takes a short turn. */ }
      else if (duck.kind === 'drake' && !['enter','swim','exit'].includes(duck.state)) {
        if (!this.foods.some(food=>!food.eaten) && duck.needs.bath > .78 && this.time>=(intent.wakeBathAt??0)) this.beginBath(duck,intent);
        else this.guard(duck, intent, dt);
      }
      else this.female(duck, intent, dt);
      if(!intent.moved)this.brake(duck,intent,dt);
      this.updateExpression(duck, dt);
      if (duck.state === 'forage') {
        duck.mud = Math.min(1, (duck.mud ?? 0) + dt * 0.18);
      } else if (duck.state === 'drink' || duck.state === 'swim') {
        duck.mud = Math.max(0, (duck.mud ?? 0) - dt * 0.55);
      } else if (duck.mud) {
        duck.mud = Math.max(0, duck.mud - dt * 0.012);
      }
    }
    for(const food of this.foods)if(food.carriedBy&&!this.ducks.some(d=>d.id===food.carriedBy&&d.state==='eat'))food.carriedBy=undefined;
    this.separateDucks();
    for (const duck of this.ducks) {
      const intent = this.intents.get(duck.id)!;
      const delta = Math.atan2(Math.sin(intent.headingTarget - duck.heading), Math.cos(intent.headingTarget - duck.heading));
      const wantedTurn=clamp(delta*4,-BEHAVIOR.turnSpeed,BEHAVIOR.turnSpeed);
      const torque=clamp((wantedTurn-duck.angularVelocity)*DYNAMICS.turnGain,-DYNAMICS.turnTorque,DYNAMICS.turnTorque);
      duck.angularVelocity+=clamp(torque/duck.inertia,-DYNAMICS.turnAcceleration,DYNAMICS.turnAcceleration)*dt;
      duck.heading += duck.angularVelocity*dt;
      duck.heading = Math.atan2(Math.sin(duck.heading), Math.cos(duck.heading));
    }
    resolveDuckContacts(this.ducks,this.shelterDoor.closed,duck=>{
      if(!['enter','swim','exit'].includes(duck.state))this.constrainLandMotion(duck);
    });
  }

  private endDisplay(): void {
    if (!this.courtship) return;
    const partner = this.ducks.find(duck => duck.id === this.courtship!.partnerId);
    if (partner?.state === 'rest') this.intents.get(partner.id)!.timer = 0;
    this.courtship = null;
    const drake = this.ducks.find(duck=>duck.kind==='drake');
    if(drake)this.intents.get(drake.id)!.displayAt = this.time + (this.newYearParty ? 26 : BEHAVIOR.displayCooldown);
    for (const duck of this.ducks) duck.displayDip = 0;
  }

  private observeFlock(duck:Duck,intent:Intent,neighbors:Neighbor[],dt:number):void{
    const eligible=['wander','guard','rest'].includes(duck.state)&&!this.night&&!this.courtship&&
      !this.foods.some(f=>!f.eaten)&&!intent.retreating&&duck.needs.bath<.78&&duck.needs.rest<.65;
    if(!eligible){duck.followingId=undefined;intent.followSeenFor=0;intent.followCandidateId=undefined;return;}
    if(duck.followingId)return;
    if(this.time<intent.followAgainAt)return;
    const candidate=followCandidate(duck,neighbors);
    if(candidate?.id!==intent.followCandidateId){intent.followSeenFor=0;intent.followCandidateId=candidate?.id;}
    if(!candidate)return;
    intent.followSeenFor+=dt;
    if(intent.followSeenFor>=DUCK_PROFILES[duck.kind].followDelay){
      duck.followingId=candidate.id;intent.followUntil=this.time+this.range(2.5,4.5);
      intent.followSeenFor=0;intent.route=undefined;
    }
  }

  private followFlock(duck:Duck,intent:Intent,neighbors:Neighbor[],dt:number):boolean{
    if(!duck.followingId)return false;
    const leader=neighbors.find(n=>n.id===duck.followingId);
    const stop=()=>{duck.followingId=undefined;intent.followAgainAt=this.time+this.range(4,8);intent.timer=0;};
    if(!leader||leader.followingId||this.time>=intent.followUntil||!['wander','guard','forage'].includes(leader.state)||distance(duck,leader)>4){stop();return false;}
    const profile=DUCK_PROFILES[duck.kind],heading=leader.heading??0;
    const side=kinds.indexOf(duck.kind)%2?1:-1;
    const target=this.safeLand({x:leader.x-Math.sin(heading)*profile.followDistance+Math.cos(heading)*side*.25,
      z:leader.z-Math.cos(heading)*profile.followDistance-Math.sin(heading)*side*.25});
    duck.state=duck.kind==='drake'?'guard':'wander';duck.peck=0;
    const gap = distance(duck, target);
    duck.trot = gap > 1.2;
    if(distance(duck,target)>.25)this.moveLand(duck,target,BEHAVIOR.walkSpeed*profile.walkScale,dt);
    else duck.trot = false;
    if(leader.state==='forage'){intent.exploreAt=Math.min(intent.exploreAt,this.time+1);stop();}
    return true;
  }

  private shelterBehavior(duck:Duck,intent:Intent,dt:number):boolean{
    if(!this.night){
      if(intent.roosting){
        if(this.time<(intent.daylightAt??0))return true;
        intent.exploreAt=this.time+this.range(3,15);intent.wakeBathAt=this.time+this.range(5,22);
        intent.activityScale=this.range(.8,1.3);
        intent.roosting=false;duck.state=duck.kind==='drake'?'guard':'wander';
        intent.target={x:duck.x,z:SHELTER.front+.8};intent.timer=this.range(2,6);intent.comfortAt=this.time+this.range(12,32);
      }
      return false;
    }
    if(!intent.roosting&&this.time<(intent.daylightAt??0))return false;
    if(duck.state==='swim'){intent.swimUntil=this.time;return false;}
    if(duck.state==='exit'||(duck.state==='enter'&&intent.phase==='cross'))return false;
    this.endDisplay();
    duck.insect=undefined;duck.peck=0;
    // A tempting snack nearby can briefly delay the evening return.
    const food=this.nearestFood(duck);
    if(!intent.roosting&&duck.kind!=='drake'&&food&&distance(duck,food)<1.5)return false;
    if(!intent.roosting){intent.roosting=true;intent.comfortUntil=0;intent.route=undefined;intent.queueAt=Infinity;}
    const bed=shelterBeds[kinds.indexOf(duck.kind)];
    if(distance(duck,bed)>.15){
      duck.state='wander';
      this.moveLand(duck,bed,BEHAVIOR.walkSpeed*.65,dt);
    }else if(duck.speed>.02){duck.state='rest';}
    else{
      if(!intent.comfortUntil)intent.comfortUntil=this.time+this.range(3,8);
      duck.state=this.time<intent.comfortUntil?'preen':'sleep';
    }
    return true;
  }

  private avoidViewer(duck: Duck, intent: Intent, dt: number): boolean {
    // Complete a jump before reacting, so fear cannot cancel gravity mid-flight.
    if(duck.state==='exit'||(duck.state==='enter'&&intent.phase==='cross'))return false;
    const gap=distance(duck,this.viewer),radius=BEHAVIOR.viewerDistance[duck.kind];
    const closing=gap>1e-5?Math.max(0,((this.viewer.x-duck.x)*duck.vx+(this.viewer.z-duck.z)*duck.vz)/gap):0;
    const stopping=closing*closing/(2*DYNAMICS.driveForce/duck.mass);
    if(!intent.retreating && gap>=radius+.08+stopping)return false;
    if(intent.retreating && gap>=radius+BEHAVIOR.viewerReleaseMargin){
      intent.retreating=false;intent.retreatTarget=undefined;
      if(duck.state==='retreat')duck.state=duck.kind==='drake'?'guard':'wander';
      intent.timer=0;return false;
    }
    if(!intent.retreating)intent.route=undefined;
    intent.retreating=true;duck.wary=true;
    this.endDisplay();duck.peck=0;duck.insect=undefined;duck.look=0;
    intent.foodId=undefined;
    intent.comfortAt=Math.max(intent.comfortAt,this.time+8);
    const inWater=duck.state==='swim';
    if(!inWater){duck.state='retreat';intent.queueAt=Infinity;}
    if(!intent.retreatTarget || distance(intent.retreatTarget,this.viewer)<radius+.4 || distance(duck,intent.retreatTarget)<.1){
      // Choose a reachable escape along the hedge or within the water, rather
      // than repeatedly pushing into an obstacle directly behind the duck.
      let best:Vec2={x:duck.x,z:duck.z},score=-Infinity;
      const away=Math.atan2(duck.z-this.viewer.z,duck.x-this.viewer.x);
      for(let i=0;i<16;i++){
        const angle=away+i*Math.PI/8;
        let p={x:duck.x+Math.cos(angle)*1.1,z:duck.z+Math.sin(angle)*1.1};
        if(inWater){
          const dx=p.x-POND.x,dz=p.z-POND.z,r=Math.hypot(dx,dz),limit=POND.radius-BEHAVIOR.waterEdgeMargin;
          if(r>limit)p={x:POND.x+dx/r*limit,z:POND.z+dz/r*limit};
        }else p=this.safeLand(p);
        const merit=distance(p,this.viewer)-distance(p,duck)*.2;
        if(merit>score){score=merit;best=p;}
      }
      intent.retreatTarget=best;
    }
    if(inWater)this.move(duck,intent.retreatTarget,BEHAVIOR.swimSpeed,dt);
    else this.moveLand(duck,intent.retreatTarget,BEHAVIOR.retreatSpeed,dt);
    return true;
  }

  private viewerWaypoint(duck: Duck, target: Vec2, intent: Intent): Vec2 {
    const radius=BEHAVIOR.viewerDistance[duck.kind]+.18;
    let goal=target;
    const toViewer=distance(goal,this.viewer);
    if(toViewer<radius){
      // Stay on this side of food that is too close to the observer.
      const gap=distance(duck,this.viewer);
      const dx=gap>.01?(duck.x-this.viewer.x)/gap:1;
      const dz=gap>.01?(duck.z-this.viewer.z)/gap:0;
      goal=this.safeLand({x:this.viewer.x+dx*radius,z:this.viewer.z+dz*radius});
    }
    const dx=goal.x-duck.x,dz=goal.z-duck.z,length2=dx*dx+dz*dz;
    const t=length2?clamp(((this.viewer.x-duck.x)*dx+(this.viewer.z-duck.z)*dz)/length2,0,1):0;
    if(t<=.001||distance({x:duck.x+dx*t,z:duck.z+dz*t},this.viewer)>=radius-.01){intent.viewerSide=undefined;return goal;}
    intent.viewerSide??=((duck.x-this.viewer.x)*dz-(duck.z-this.viewer.z)*dx>=0?1:-1);
    const angle=Math.atan2(duck.z-this.viewer.z,duck.x-this.viewer.x)+intent.viewerSide*.3;
    return this.safeLand({x:this.viewer.x+Math.cos(angle)*(radius+.12),z:this.viewer.z+Math.sin(angle)*(radius+.12)});
  }

  private explore(duck: Duck, intent: Intent, dt: number): boolean {
    const active = duck.state === 'forage' || duck.state === 'chase' || duck.state==='drink';
    const foodAvailable = this.foods.some(food => !food.eaten);
    const finish = () => {
      duck.state = duck.kind === 'drake' ? 'guard' : 'wander';
      duck.insect = undefined; duck.peck = 0; intent.insectEscape = undefined;
      duck.snail = undefined; intent.snailTimer = undefined; intent.snailCatchAt = undefined;
      intent.timer = 0; intent.route = undefined;
      intent.exploreAt = this.time + BEHAVIOR.exploreCooldown + this.ducks.indexOf(duck) * 2 + this.range(0,6);
    };
    if (active && foodAvailable) { finish(); return false; }
    if(duck.state==='drink'){
      const target=intent.drinkTarget!;
      duck.peck=0;duck.look=0;
      if(distance(duck,target)>.12){this.moveLand(duck,target,BEHAVIOR.walkSpeed*.75,dt);return true;}
      this.face(duck,POND);
      if(duck.speed>.03)return true;
      intent.drinkUntil??=this.time+6;
      const aim=Math.atan2(POND.x-duck.x,POND.z-duck.z)-duck.heading;
      if(Math.cos(aim)>.94){
        const phase=(this.time-(intent.drinkUntil-6))%2;
        duck.peck=phase<1.15?.46+.04*Math.sin(phase/1.15*Math.PI):.20;
      }
      if(this.time>=intent.drinkUntil){
        duck.mud = 0;
        duck.state = duck.kind === 'drake' ? 'guard' : 'wander';
        duck.peck = 0;
        intent.timer = 0;
        intent.route = undefined;
        intent.drinkUntil = undefined;
        intent.drinkTarget = undefined;
        duck.gesture = { kind: 'tailWag', progress: 0, side: 1 };
        intent.gestureStarted = this.time;
        return false;
      }
      return true;
    }
    if (!active) {
      if (foodAvailable || this.courtship || this.time < intent.exploreAt ||
        !['wander', 'rest', 'guard'].includes(duck.state) ||
        distance(duck, shore) < 1.1 || (this.time >= intent.comfortAt&&duck.needs.rest>.6) ||
        duck.needs.bath > .78) return false;
      const chase = intent.exploreCount++ % 3 === 1 && intent.social.foraging<.25;
      // Pick one reachable direction per bout, not a new heading each frame.
      const angle = duck.heading + this.range(-.65, .65);
      const target = this.safeLand({ x: duck.x + Math.sin(angle) * 3.5, z: duck.z + Math.cos(angle) * 3.5 });
      const dx = target.x - duck.x, dz = target.z - duck.z;
      const length2 = dx * dx + dz * dz;
      const t = length2 ? clamp(((POND.x-duck.x)*dx+(POND.z-duck.z)*dz)/length2, 0, 1) : 0;
      const clear = distance({ x: duck.x+dx*t, z: duck.z+dz*t }, POND) > POND.radius + .5;
      duck.state = chase && length2 > 4 && clear ? 'chase' : 'forage';
      intent.insectEscape = undefined;intent.snapAt=undefined;
      duck.insect = duck.state === 'chase' ? { ...target } : undefined;
      intent.target = target; intent.route = undefined;
      intent.exploreStarted = this.time; intent.forageStep = -1;intent.activityScale=this.range(.8,1.3);
    }
    const elapsed = this.time - intent.exploreStarted;
    if (elapsed >= (duck.state === 'chase' ? BEHAVIOR.chaseSeconds : BEHAVIOR.forageSeconds*(intent.activityScale??1))) {
      if(duck.state==='forage'){
        // Individual rinse spot away from the shared bath entrance.
        const angle=-1.05+this.ducks.indexOf(duck)*.7;
        intent.drinkTarget={x:POND.x+Math.cos(angle)*(POND.radius+BEHAVIOR.pondLandMargin+.04),z:POND.z+Math.sin(angle)*(POND.radius+BEHAVIOR.pondLandMargin+.04)};
        intent.drinkUntil=undefined;intent.route=undefined;duck.state='drink';duck.peck=0;return true;
      }
      finish(); return false;
    }
    duck.look = 0; duck.peck = 0;
    if (duck.state === 'chase') {
      // A world-space hover spot: the duck must close the distance first.
      const insect = duck.insect!;
      const gap = distance(duck, insect);
      const aim=gap>.001?((insect.x-duck.x)*Math.sin(duck.heading)+(insect.z-duck.z)*Math.cos(duck.heading))/gap:1;
      if(intent.snapAt===undefined&&!intent.insectEscape&&gap<1&&aim>.85)intent.snapAt=this.time;
      const snapAge=intent.snapAt===undefined?-1:this.time-intent.snapAt;
      if(snapAge>=0){
        duck.mouthOpen=clamp(snapAge/.08,0,1)*(1-clamp((snapAge-.13)/.11,0,1));
        if(!intent.insectEscape&&snapAge>=.20){
          const billGap=Math.hypot(insect.x-duck.x-Math.sin(duck.heading)*.76,insect.z-duck.z-Math.cos(duck.heading)*.76);
          if(billGap<.30&&aim>.85&&this.random()<.65){duck.insectsCaught++;duck.mouthOpen=0;finish();return true;}
        }
      }
      if (!intent.insectEscape && ((snapAge>=.20)||(snapAge<0&&gap<.8))) {
        const angle = Math.atan2(insect.x-duck.x,insect.z-duck.z) + this.range(-.5,.5);
        intent.insectEscape = { started: this.time, velocity: { x: Math.sin(angle)*2.4, z: Math.cos(angle)*2.4 } };
      }
      if (intent.insectEscape) {
        if (this.time-intent.insectEscape.started > .55) { finish(); return false; }
        insect.x += intent.insectEscape.velocity.x*dt;
        insect.z += intent.insectEscape.velocity.z*dt;
      }
      this.moveLand(duck, this.safeLand(insect), BEHAVIOR.chaseSpeed, dt);
    } else {
      if (intent.snailTimer !== undefined) {
        intent.snailTimer += dt;
        duck.speed = 0; duck.vx = 0; duck.vz = 0;
        if (intent.snailTimer < 0.5) {
          duck.peck = 0.22;
          duck.snail = { progress: 0, shaking: false };
        } else if (intent.snailTimer < 1.3) {
          duck.peck = 0.15;
          duck.snail = { progress: 0.1, shaking: true };
        } else if (intent.snailTimer < 1.9) {
          duck.peck = 0.08;
          duck.snail = { progress: Math.min(1, (intent.snailTimer - 1.3) / 0.6), shaking: false };
        } else {
          duck.snail = undefined;
          intent.snailTimer = undefined;
          duck.gesture = { kind: 'tailWag', progress: 0, side: 1 };
          intent.gestureStarted = this.time;
        }
      } else {
        const cycle=5.5*(intent.activityScale??1)*DUCK_PROFILES[duck.kind].forageTempo;
        const step = Math.floor(elapsed / cycle), phase = elapsed % cycle;
        if (step !== intent.forageStep) {
          intent.forageStep = step;
          const angle = duck.heading + this.range(-.35, .35);
          intent.target = this.safeLand({ x: duck.x+Math.sin(angle)*.3, z: duck.z+Math.cos(angle)*.3 });
        }
        if (phase < .65) this.moveLand(duck, intent.target, BEHAVIOR.forageSpeed, dt);
        else {
          duck.look = Math.sin(elapsed*4)*.18;
          // Probe only after braking, so the bill does not scrape along the ground.
          // Probe in bouts with brief head-up checks, seen in Oct 6/7 references.
          if (duck.speed < .06 && phase<cycle-.85) {
            duck.peck = .78+.12*Math.sin(elapsed*6.5)**2;
            if (this.weather.rain > 0.05) {
              if (intent.snailCatchAt === undefined) {
                intent.snailCatchAt = this.time + 4;
              } else if (this.time >= intent.snailCatchAt && elapsed > 3) {
                intent.snailTimer = 0;
                duck.snail = { progress: 0, shaking: false };
                intent.snailCatchAt = this.time + 14;
              }
            }
          }
        }
      }
    }
    return true;
  }

  private comfort(duck: Duck, intent: Intent): boolean {
    const active=duck.state==='preen'||duck.state==='sleep';
    const foodAvailable=this.foods.some(food=>!food.eaten);
    if(active){
      duck.vx = 0; duck.vz = 0; duck.speed = 0;
      if(duck.state==='preen' && this.time>=intent.comfortUntil && !foodAvailable && !this.newYearParty && intent.social.activity<.3 && duck.needs.rest>.25){
        duck.state='sleep'; intent.comfortUntil=this.time+BEHAVIOR.sleepSeconds; return true;
      }
      if(duck.state==='sleep' && intent.social.activity>.5)intent.comfortUntil=this.time;
      if(foodAvailable||this.time>=intent.comfortUntil){
        duck.state=duck.kind==='drake'?'guard':'wander';
        intent.timer=0;
        intent.comfortAt=this.time+BEHAVIOR.comfortCooldown+this.ducks.indexOf(duck)*4;
        return false;
      }
      duck.peck=0;duck.look=0;
      return true;
    }
    const urge=duck.needs.rest+intent.social.calm*.5*duck.needs.sociability-intent.social.activity*.5;
    if(foodAvailable||this.courtship||urge<.62||this.time<intent.comfortAt||
      !['wander','rest','guard'].includes(duck.state))return false;
    if(distance(duck,shore)<.95)return false; // Leave the shared bath landing clear.
    if(duck.speed>.0005)return true; // Brake before settling into a stationary pose.
    duck.state='preen'; intent.comfortCount++;
    intent.comfortUntil=this.time+(duck.state==='preen'?BEHAVIOR.preenSeconds:BEHAVIOR.sleepSeconds);
    duck.peck=0;duck.look=0;
    return true;
  }

  private updateDisplay(): void {
    if(this.night){this.endDisplay();return;}
    if (this.foods.some(food => !food.eaten)) { this.endDisplay(); return; }
    if (this.courtship) {
      const elapsed = this.time - this.courtship.startedAt;
      const partner=this.ducks.find(d=>d.id===this.courtship!.partnerId)!;
      const drake=this.ducks.find(d=>d.kind==='drake')!;
      if(!facesPartner(partner,drake)||distance(partner,drake)>BEHAVIOR.displayRange || distance(partner,this.viewer)<BEHAVIOR.viewerDistance[partner.kind]+.15){this.endDisplay();return;}
      if(!this.courtship.replyDecided && elapsed>=BEHAVIOR.displayReplyDelay){
        this.courtship.replyDecided=true;
        this.courtship.responds=this.random()<replyChance(partner.needs,distance(partner,this.viewer),distance(partner,drake));
      }
      if (elapsed >= BEHAVIOR.displayDuration) this.endDisplay();
      else if (this.courtship.responds && elapsed >= BEHAVIOR.displayReplyDelay + BEHAVIOR.displayDipSeconds) this.courtship.mutualDisplay = true;
      return;
    }
    const drake = this.ducks.find(d=>d.kind==='drake')!;
    const intent=this.intents.get(drake.id)!;
    if (this.time < intent.displayAt || drake.needs.rest>.8 || drake.needs.bath>.85) return;
    if(!['guard','rest','wander'].includes(drake.state))return;
    const candidates = this.ducks.filter(duck => duck.kind !== 'drake' && ['rest', 'wander'].includes(duck.state) && distance(duck, drake) < BEHAVIOR.displayRange && facesPartner(duck,drake));
    if (!candidates.length) { intent.displayAt = this.time + 4; return; }
    const partner = candidates[Math.min(candidates.length - 1, Math.floor(this.random() * candidates.length))];
    this.intents.get(partner.id)!.headingTarget=partner.heading;
    this.courtship = { partnerId: partner.id, startedAt: this.time, responds: false, replyDecided: false, mutualDisplay: false };
  }

  private updateExpression(duck: Duck, dt: number): void {
    const intent = this.intents.get(duck.id)!;
    intent.idleFor = duck.speed < .01 ? intent.idleFor + dt : 0;
    const index = this.ducks.indexOf(duck);
    const inWater = ['swim', 'enter', 'exit'].includes(duck.state);
    const displaying = this.courtship && (duck.kind === 'drake' || duck.id === this.courtship.partnerId);
    this.updateGesture(duck,intent,!!displaying);
    duck.preenTarget=duck.state==='preen'&&!this.night&&intent.comfortCount%2===1?'chest':'wing';
    const posturePhase = (this.time + index * 5.2) % 21;
    const relaxed = posturePhase > 11 && posturePhase < 17;
    const comfortable=duck.state==='preen'||duck.state==='sleep';
    const searching = duck.state === 'chase' || duck.state === 'forage' || duck.state==='drink';
    const checking=duck.state==='forage'&&duck.peck<.1&&duck.speed<.06;
    const sentinelCycle = (this.time + 12) % 38;
    const alertDelay = index * 0.22;
    const isFlockAlert = !this.night && !this.foods.some(f => !f.eaten) &&
      (this.ducks.some(d => d.wary) || (sentinelCycle >= alertDelay && sentinelCycle < 2.9));
    const alertPosture = isFlockAlert && !comfortable && !inWater && duck.state !== 'eat';
    if (alertPosture && (duck.state === 'wander' || duck.state === 'guard' || duck.state === 'forage')) {
      duck.speed *= Math.exp(-dt * 3.5);
    }

    const uprightTarget = duck.wary||alertPosture||duck.gesture?.kind==='wingFlap'||checking ? 1 : duck.state === 'swim' || comfortable || searching ? 0 : inWater || displaying || duck.state === 'notice' ? 1 : relaxed ? 0.12 : 1;
    duck.upright += (uprightTarget - duck.upright) * (1 - Math.exp(-dt * 2.5));
    const curiosityPhase = (this.time + index * 3.7) % 13;
    const curious = !duck.wary && !searching && !comfortable && !inWater && !displaying && duck.state !== 'eat' && (intent.idleFor > .6 || duck.state === 'notice') && curiosityPhase < 2.6;
    const tiltTarget = curious ? Math.sin(Math.PI * curiosityPhase / 2.6) * (index % 2 ? -.35 : .35) : 0;
    duck.headTilt += (tiltTarget - duck.headTilt) * (1 - Math.exp(-dt * 7));
    // Look first without turning the whole body. Each duck holds an interest
    // briefly, then chooses the viewer, a nearby duck, or its direction of travel.
    if(!comfortable&&!searching&&!displaying&&!['eat','enter','exit'].includes(duck.state)){
      const choice=Math.floor((this.time+index*1.73)/(2.7+index*.43))%3;
      const neighbour=this.ducks.filter(other=>other!==duck).reduce((near,other)=>
        !near||distance(duck,other)<distance(duck,near)?other:near,undefined as Duck|undefined);
      const interest=alertPosture ? this.viewer : (duck.wary||curious||choice===0?this.viewer:choice===1?neighbour:undefined);
      const turnDelta = Math.atan2(Math.sin(intent.headingTarget - duck.heading), Math.cos(intent.headingTarget - duck.heading));
      const travelLook = (duck.speed > 0.04 || Math.abs(duck.angularVelocity) > 0.08)
        ? clamp(turnDelta * 0.55, -0.75, 0.75)
        : Math.sin(this.time * 0.9 + index * 2.1) * 0.10;
      duck.look=Math.abs(turnDelta)>.35&&duck.speed>.04?clamp(turnDelta*.85,-1.05,1.05):interest?clamp(Math.atan2(Math.sin(Math.atan2(interest.x-duck.x,interest.z-duck.z)-duck.heading),
        Math.cos(Math.atan2(interest.x-duck.x,interest.z-duck.z)-duck.heading)),-1.15,1.15):travelLook;
    }
    duck.displayDip = 0;
    if (displaying) {
      const offset = duck.kind === 'drake' ? 0 : BEHAVIOR.displayReplyDelay;
      const elapsed = this.time - this.courtship!.startedAt - offset;
      const phase = elapsed % BEHAVIOR.displayInterval;
      if (elapsed >= 0 && phase < BEHAVIOR.displayDipSeconds && (duck.kind === 'drake' || this.courtship!.responds)) {
        duck.displayDip = Math.sin(Math.PI * phase / BEHAVIOR.displayDipSeconds) ** 2;
      }
    }
  }

  private updateGesture(duck:Duck,intent:Intent,displaying:boolean):void{
    // Wing clearance is wider sideways than fore/aft. A circular exclusion
    // incorrectly prevented most flaps when another bird stood in front.
    const wingSpace=this.ducks.every(other=>{
      if(other===duck)return true;
      const dx=other.x-duck.x,dz=other.z-duck.z;
      const sideways=dx*Math.cos(duck.heading)-dz*Math.sin(duck.heading);
      const forward=dx*Math.sin(duck.heading)+dz*Math.cos(duck.heading);
      return (sideways/.95)**2+(forward/.65)**2>1;
    })&&
      distance(duck,POND)>POND.radius+.8&&duck.x>GARDEN.minX+.8&&duck.x<GARDEN.maxX-.8&&
      duck.z>GARDEN.minZ+.8&&duck.z<GARDEN.maxZ-.8&&!(duck.x<SHELTER.maxX+.8&&duck.z<SHELTER.front+.8);
    const canStartNew = ['wander', 'rest', 'guard'].includes(duck.state);
    const eligible=!this.night&&!duck.wary&&!displaying&&!this.foods.some(f=>!f.eaten)&&
      (canStartNew || duck.gesture?.kind==='tailWag')&&duck.speed<.9&&duck.jumpProgress<0&&
      (!duck.gesture||duck.gesture.kind==='tailWag'||wingSpace||intent.postBathStage===2);
    if(!eligible || (!duck.gesture && !canStartNew)){
      intent.respondAt=undefined;
      intent.postBathStage = 0;
      if(duck.gesture){duck.gesture=undefined;intent.gestureAt=this.time+this.range(15,35);}
      return;
    }
    if(duck.gesture){
      duck.gesture.progress=(this.time-intent.gestureStarted)/GESTURE_SECONDS[duck.gesture.kind];
      if(duck.gesture.progress>=1){
        const wasWag = duck.gesture.kind === 'tailWag';
        if (intent.postBathStage === 1) {
          intent.postBathStage = 2;
          duck.gesture = { kind: 'wingFlap', progress: 0, side: 1, social: true };
          intent.gestureStarted = this.time;
          return;
        } else if (intent.postBathStage === 2) {
          intent.postBathStage = 0;
          duck.gesture = undefined;
          duck.state = 'preen';
          duck.vx = 0; duck.vz = 0; duck.speed = 0;
          duck.preenTarget = 'wing';
          intent.comfortUntil = this.time + 6;
          intent.gestureAt = this.time + 40;
          return;
        }
        duck.gesture=undefined;
        if (!wasWag) intent.gestureAt=this.time+(this.newYearParty ? this.range(9,20) : this.range(25,55));
      }
      return;
    }
    if(intent.respondAt!==undefined){
      if(this.time>intent.respondAt+3)intent.respondAt=undefined;
      else if(this.time>=intent.respondAt&&wingSpace){
        duck.gesture={kind:'wingFlap',progress:0,side:1,social:true};
        intent.gestureStarted=this.time;intent.respondAt=undefined;return;
      }
    }
    if(this.time<intent.gestureAt)return;
    // Moving flaps are occasional, with the same clearance as standing flaps.
    // Stretching and tail clips still wait for a stationary bird.
    if(duck.speed>=.08&&(!wingSpace||this.random()>.18)){intent.gestureAt=this.time+3;return;}
    const options:DuckGesture[]=duck.speed>=.08?['wingFlap']:wingSpace?['wingFlap','wingStretch','tailWag']:['tailWag'];
    const kind=options[Math.min(options.length-1,Math.floor(this.random()*options.length))];
    duck.gesture={kind,progress:0,side:this.random()<.5?-1:1};intent.gestureStarted=this.time;
  }

  private female(duck: Duck, intent: Intent, dt: number): void {
    if (duck.state === 'enter') return this.enterPond(duck, intent, dt);
    if (duck.state === 'swim') return this.swim(duck, intent, dt);
    if (duck.state === 'exit') return this.exitPond(duck, intent, dt);

    const food = intent.foodId ? this.foods.find(piece => piece.id === intent.foodId && (!piece.eaten || piece.carriedBy === duck.id)) : undefined;
    if (!food && ['notice', 'approach', 'eat'].includes(duck.state)) {
      intent.foodId = undefined;
      duck.state = 'wander';
      intent.timer = 0;
      duck.peck = 0;
    }

    if (duck.state === 'eat' && food) {
      intent.peckTimer -= dt;
      const handling=intent.handlingSeconds??1.1;
      const pose=feedingPose(BEHAVIOR.peckSeconds+handling-intent.peckTimer,handling);
      duck.peck=pose.peck;
      duck.mouthOpen=pose.mouthOpen;
      duck.look=0;
      if(!food.eaten&&pose.pickedUp){
        food.eaten=true;food.eatenAt=this.time;food.carriedBy=duck.id;
      }
      if(pose.done){
        food.carriedBy=undefined;
        intent.foodId=undefined;duck.peck=0;duck.mouthOpen=0;
        const remainingFood = this.foods.some(f => !f.eaten);
        if (!remainingFood) {
          // Hurtigt smut til muslingekanten for at skylle og dyppe næbbet efter pastaen
          const angle = -1.05 + this.ducks.indexOf(duck) * 0.7;
          intent.drinkTarget = {
            x: POND.x + Math.cos(angle) * (POND.radius + BEHAVIOR.pondLandMargin + 0.04),
            z: POND.z + Math.sin(angle) * (POND.radius + BEHAVIOR.pondLandMargin + 0.04)
          };
          intent.drinkUntil = this.time + 3.2;
          intent.route = undefined;
          duck.state = 'drink';
          duck.peck = 0;
        } else {
          duck.state = 'wander';
          intent.timer = 0;
        }
      }
      return;
    }

    if (duck.state === 'notice' && food) {
      this.face(duck, food);
      duck.look = 0.12 * Math.sin(this.time * 5 + this.ducks.indexOf(duck));
      if (duck.kind === 'pied' && this.ducks.some(other => other.kind === 'brown' && ['approach', 'eat'].includes(other.state))) {
        intent.noticeUntil = Math.min(intent.noticeUntil, this.time + BEHAVIOR.encouragementDelay);
      }
      if (this.time >= intent.noticeUntil && food.landed) {
        duck.state = 'approach';
        intent.approachTravel = 0;
        intent.approachPaused = false;
        intent.pauseUntil = 0;
      }
      return;
    }

    if (duck.state === 'approach' && food) {
      if (this.time < intent.pauseUntil) {duck.look=Math.sin(this.time*3)*.22;return;}
      if (!intent.approachPaused && intent.approachTravel >= BEHAVIOR.approachPauseDistance) {
        intent.approachPaused = true;
        intent.pauseUntil = this.time + BEHAVIOR.approachPauseSeconds[duck.kind as 'buff' | 'brown' | 'pied']*this.range(.7,1.6);
        return;
      }
      const before = { x: duck.x, z: duck.z };
      this.moveLand(duck, food, BEHAVIOR.approachSpeed * this.temperament(duck.kind), dt);
      intent.approachTravel += distance(before, duck);
      const foodDelta = Math.atan2(Math.sin(intent.headingTarget - duck.heading), Math.cos(intent.headingTarget - duck.heading));
      duck.look = clamp(foodDelta * 0.45, -0.6, 0.6);
      if(distance(food,this.viewer)<BEHAVIOR.viewerDistance[duck.kind] && distance(duck,food)>BEHAVIOR.foodReach){
        duck.wary=true;
        duck.look=Math.sin(this.time*2)*.28;
      }
      if (distance(duck, food) <= BEHAVIOR.foodReach) {
        duck.state = 'eat';
        intent.handlingSeconds=this.range(.8,1.65);
        intent.peckTimer = BEHAVIOR.peckSeconds+intent.handlingSeconds;
      }
      return;
    }

    const candidate = this.nearestFood(duck);
    if (candidate) {
      intent.foodId = candidate.id;
      duck.state = 'notice';
      // Distance and current flock engagement can outweigh individual caution.
      const preference=BEHAVIOR.noticeDelay[duck.kind as 'buff'|'brown'|'pied'];
      const base=.15+preference*.18+distance(duck,candidate)*.28+this.range(0,.35);
      const encouraged = duck.kind === 'pied' && this.ducks.some(other => other.kind === 'brown' && ['approach', 'eat'].includes(other.state));
      intent.noticeUntil = this.time + (encouraged ? base * 0.6 : base);
      this.face(duck, candidate);
      return;
    }

    duck.look = Math.sin(this.time * 1.8 + this.ducks.indexOf(duck)) * 0.16;
    duck.peck = 0;
    if (duck.state === 'rest') {
      if (this.weather.wind > 2.8) intent.headingTarget = -Math.PI * 0.65;
      intent.timer -= dt;
      if (intent.timer <= 0) duck.state = 'wander';
      return;
    }

    if (duck.needs.bath > .78 && this.time>=(intent.wakeBathAt??0)) {
      this.beginBath(duck,intent);
      return;
    }

    if (intent.timer <= 0 || distance(duck, intent.target) < 0.2) {
      if (this.random() < BEHAVIOR.restChance + intent.social.calm*.3) {
        duck.state = 'rest';
        intent.timer = this.range(BEHAVIOR.restMin, BEHAVIOR.restMax);
        return;
      }
      intent.target = this.wanderTarget(duck);
      intent.timer = this.range(BEHAVIOR.wanderMin, BEHAVIOR.wanderMax);
    }
    duck.state = 'wander';
    intent.timer -= dt;
    const flockCenter = intent.social.center;
    duck.trot = !!flockCenter && distance(duck, flockCenter) > 2.0;
    this.moveLand(duck, intent.target, BEHAVIOR.walkSpeed * this.temperament(duck.kind) * (this.newYearParty ? 1.12 : 1), dt);
  }

  private guard(duck: Duck, intent: Intent, dt: number): void {
    duck.state = 'guard';
    duck.peck = 0;
    duck.look = BEHAVIOR.guardScanRange * Math.sin(this.time * BEHAVIOR.guardScanRate);
    const females = this.ducks.filter(other => other.kind !== 'drake');
    const flock = {
      x: females.reduce((sum, other) => sum + other.x, 0) / females.length,
      z: females.reduce((sum, other) => sum + other.z, 0) / females.length,
    };
    const target = this.safeLand({ x: flock.x - 0.85, z: flock.z + 0.48 });
    const gap = distance(duck, target);
    if (gap > BEHAVIOR.guardFollowStart) intent.guardMoving = true;
    else if (gap < BEHAVIOR.guardFollowStop) intent.guardMoving = false;
    if (intent.guardMoving) this.moveLand(duck, target, BEHAVIOR.guardSpeed, dt);
    else if (this.weather.wind > 2.8) {
      intent.headingTarget = -Math.PI * 0.65;
    } else if (intent.timer <= 0) {
      this.face(duck, { x: duck.x + Math.sin(this.time * 0.6), z: duck.z + Math.cos(this.time * 0.6) });
      intent.timer = BEHAVIOR.guardTurnSeconds;
    }
    // Short grass probes coexist with watchfulness; never claim a pasta item.
    if(!intent.guardMoving&&duck.speed<.04&&this.foods.some(f=>!f.eaten)){
      const phase=this.time%9;
      if(phase>6.8){duck.peck=Math.sin((phase-6.8)/2.2*Math.PI)*.86;duck.look=0;}
    }
    intent.timer -= dt;
  }

  private beginBath(duck: Duck, intent: Intent): void {
    let best=Infinity;
    // Choose once per visit, rather than changing the target on every update.
    for(let i=0;i<24;i++){
      const angle=this.random()*Math.PI*2,dx=Math.cos(angle),dz=Math.sin(angle);
      const edge={x:POND.x+dx*(POND.radius+.39),z:POND.z+dz*(POND.radius+.39)};
      if(edge.x<GARDEN.minX+.4||edge.x>GARDEN.maxX-.4||edge.z<GARDEN.minZ+.4||edge.z>GARDEN.maxZ-.4)continue;
      const water={x:POND.x+dx*(POND.radius-.60),z:POND.z+dz*(POND.radius-.60)};
      const crowd=this.ducks.reduce((sum,other)=>other===duck?sum:sum+Math.max(0,1-distance(other,edge))*4+Math.max(0,.8-distance(other,water))*4,0);
      const score=distance(duck,edge)*.35+crowd+this.random()*2;
      if(score<best){best=score;intent.bathEntry={shore:edge,water,wait:this.safeLand({x:edge.x+dx*.65,z:edge.z+dz*.65})};}
    }
    intent.crossingFrom=undefined;
    duck.state='enter'; intent.phase='shore'; intent.queueAt=this.time; intent.crossTime=0;
  }

  private enterPond(duck: Duck, intent: Intent, dt: number): void {
    duck.look = 0;
    const entry=intent.bathEntry??{shore,water:waterGate,wait:waitSlots[duck.kind]};
    if (intent.phase === 'shore') {
      if (!this.gateFree(duck)) {
        this.moveLand(duck, entry.wait, BEHAVIOR.walkSpeed * 0.8, dt);
        return;
      }
      this.moveLand(duck, entry.shore, BEHAVIOR.walkSpeed * 0.8, dt);
      // The obstacle-avoidance margin can stop a duck just short of this point.
      if (distance(duck, entry.shore) < 0.05 && duck.speed < .14) {
        intent.phase = 'cross';
        intent.crossTime = 0;
        intent.crossingFrom={x:duck.x,z:duck.z};intent.crossingY=duck.y;
      }
      return;
    }
    const t=this.crossPond(duck,intent,entry.water,POND.waterY,dt);
    if (t >= 1) {
      duck.state = 'swim';
      duck.y = POND.waterY;
      duck.waterEntries++;
      intent.swimUntil = this.time + this.range(BEHAVIOR.swimMin, BEHAVIOR.swimMax);
      intent.target = this.swimTarget();
    }
  }

  private swim(duck: Duck, intent: Intent, dt: number): void {
    duck.lastSwimAt = this.time;
    const afloat=this.time-intent.landedAt;
    duck.y = POND.waterY + BEHAVIOR.swimBobHeight * Math.sin(afloat * BEHAVIOR.swimBobRate)*(1-Math.exp(-afloat*3))
      -.035*Math.sin(afloat*18)*Math.exp(-afloat*8);
    duck.look = BEHAVIOR.swimLookRange * Math.sin(this.time * BEHAVIOR.swimLookRate);
    if(this.inBathDuet(duck)){
      const duet=this.bathDuet!;
      const leader=this.ducks.find(d=>d.id===duet.leaderId)!;
      const follower=this.ducks.find(d=>d.id===duet.followerId)!;
      const steering=bathDuetSteering(duet,duck,leader,follower,duck===leader,this.time);
      intent.target=steering.target;
      this.move(duck,intent.target,steering.speed,dt);
      return;
    }
    const wantsExit=this.wantsBathExit(duck);
    const nextToExit=this.ducks.find(other=>other.state==='swim'&&this.wantsBathExit(other));
    const gateTurn=wantsExit&&nextToExit?.id===duck.id&&!this.ducks.some(other=>other.state==='exit');
    if(wantsExit){
      const index=this.ducks.indexOf(duck);
      // Wait deeper in the bath, leaving room for the first swimmer to reach the gate.
      intent.target=gateTurn?waterGate:{x:POND.x+.35,z:POND.z+(index-1.5)*.4};
    }
    if (distance(duck, intent.target) < 0.12) {
      if (wantsExit) {
        if (gateTurn&&this.gateFree(duck)) {
          duck.state = 'exit';
          intent.crossTime = 0;
          intent.crossingFrom={x:duck.x,z:duck.z};intent.crossingY=duck.y;
        }
      } else intent.target = this.swimTarget();
    } else this.move(duck, intent.target, BEHAVIOR.swimSpeed, dt);
  }

  private inBathDuet(duck: Duck): boolean {
    return !!this.bathDuet && (duck.id===this.bathDuet.leaderId || duck.id===this.bathDuet.followerId);
  }

  private wantsBathExit(duck: Duck): boolean {
    if(this.inBathDuet(duck))return false;
    const intent=this.intents.get(duck.id)!;
    if(this.time<(intent.swimCalmUntil??0))return false;
    return this.time>=intent.swimUntil || (duck.needs.bath<.15 && this.time-intent.landedAt>3);
  }

  private updateBathDuet(): void {
    const quiet=!this.night && !this.courtship && !this.foods.some(f=>!f.eaten);
    const comfortable=(d:Duck)=>d.state==='swim' && !this.intents.get(d.id)!.retreating &&
      distance(d,this.viewer)>BEHAVIOR.viewerDistance[d.kind]+.3;
    if(this.bathDuet){
      const pair=this.ducks.filter(d=>this.inBathDuet(d));
      if(quiet && pair.length===2 && pair.every(comfortable) && this.time-this.bathDuet.startedAt<this.bathDuet.duration)return;
      // A little ordinary swimming after the conversation; no simultaneous exit.
      for(const d of pair){
        const intent=this.intents.get(d.id)!;
        intent.swimCalmUntil=this.time+this.range(1.5,3.5);
        intent.swimUntil=intent.swimCalmUntil;
      }
      this.bathDuet=null;
      this.nextBathDuetAt=this.time+this.range(55,95);
      return;
    }
    if(!quiet || this.time<this.nextBathDuetAt)return;
    const candidates=this.ducks.filter(d=>comfortable(d) && this.time-this.intents.get(d.id)!.landedAt>1 && !this.wantsBathExit(d));
    if(candidates.length<2)return;
    this.nextBathDuetAt=this.time+this.range(1.5,3);
    if(this.random()>.7)return;
    const leader=candidates[Math.min(candidates.length-1,Math.floor(this.random()*candidates.length))];
    const follower=candidates.filter(d=>d!==leader).sort((a,b)=>distance(a,leader)-distance(b,leader))[0];
    const delta=Math.atan2(leader.z-POND.z,leader.x-POND.x)-Math.atan2(follower.z-POND.z,follower.x-POND.x);
    const direction=Math.atan2(Math.sin(delta),Math.cos(delta))>=0?1:-1;
    this.bathDuet={id:++this.bathDuetId,leaderId:leader.id,followerId:follower.id,startedAt:this.time,duration:BATH_DUET_SECONDS,direction};
    for(const d of [leader,follower])this.intents.get(d.id)!.swimUntil=this.time+BATH_DUET_SECONDS;
  }

  private exitPond(duck: Duck, intent: Intent, dt: number): void {
    const t=this.crossPond(duck,intent,shore,0,dt);
    intent.headingTarget = -Math.PI / 2;
    if (t >= 1) {
      duck.y = 0;
      duck.vx = 0; duck.vz = 0; duck.speed = 0;
      duck.state = 'wander';
      duck.lastSwimAt = this.time;
      intent.queueAt = Infinity;
      intent.target=this.safeLand({x:shore.x-.9,z:shore.z+.8});
      intent.timer=1.2;
      intent.postBathStage = 1;
      duck.gesture = { kind: 'tailWag', progress: 0, side: 1 };
      intent.gestureStarted = this.time;
    }
  }

  /** Short crouch, takeoff impulse, then an un-eased ballistic flight under gravity. */
  private crossPond(duck:Duck,intent:Intent,to:Vec2,endY:number,dt:number):number{
    intent.moved=true;
    intent.crossingFrom??={x:duck.x,z:duck.z};intent.crossingY??=duck.y;
    intent.headingTarget=Math.atan2(to.x-intent.crossingFrom.x,to.z-intent.crossingFrom.z);
    const turn=Math.atan2(Math.sin(intent.headingTarget-duck.heading),Math.cos(intent.headingTarget-duck.heading));
    if(intent.crossTime<BEHAVIOR.hopPreparation&&(Math.abs(turn)>.2||Math.abs(duck.angularVelocity)>.8)){
      intent.crossTime=Math.min(intent.crossTime+dt,BEHAVIOR.hopPreparation-.00001);
      duck.crouch=Math.sin(intent.crossTime/BEHAVIOR.hopPreparation*Math.PI/2);
      duck.vx=0;duck.vz=0;duck.speed=0;duck.ax=0;duck.az=0;
      return 0;
    }
    intent.crossTime+=dt;
    if(intent.crossTime<BEHAVIOR.hopPreparation){
      duck.crouch=Math.sin(intent.crossTime/BEHAVIOR.hopPreparation*Math.PI/2);
      duck.vx=0;duck.vz=0;duck.speed=0;duck.ax=0;duck.az=0;
      return 0;
    }
    const hop=planHop(intent.crossingY,endY,POND.rimY+BEHAVIOR.rimClearance,duck.mass);
    const elapsed=Math.min(hop.duration,intent.crossTime-BEHAVIOR.hopPreparation);
    const t=elapsed/hop.duration;
    const from=intent.crossingFrom;
    const vx=(to.x-from.x)/hop.duration,vz=(to.z-from.z)/hop.duration;
    duck.ax=(vx-duck.vx)/dt;duck.az=(vz-duck.vz)/dt;
    duck.vx=vx;duck.vz=vz;duck.speed=Math.hypot(vx,vz);
    duck.crouch=0;duck.jumpProgress=t;
    duck.x=mix(from.x,to.x,t);duck.z=mix(from.z,to.z,t);
    duck.y=intent.crossingY+(hop.impulse/duck.mass)*elapsed-.5*HOP_GRAVITY*elapsed*elapsed;
    if(t>=1){duck.y=endY;duck.jumpProgress=-1;duck.landing=1;intent.landedAt=this.time;}
    return t;
  }

  private gateFree(duck: Duck): boolean {
    const landing=duck.state==='enter'?(this.intents.get(duck.id)!.bathEntry?.water??waterGate):waterGate;
    return !this.ducks.some(other => {
      if (other.id === duck.id) return false;
      const otherIntent = this.intents.get(other.id)!;
      if (other.state === 'exit' || (other.state === 'enter' && otherIntent.phase === 'cross')) return true;
      if (duck.state === 'enter' && other.state === 'enter' && otherIntent.phase === 'shore') {
        const myQueue = this.intents.get(duck.id)!.queueAt;
        if (otherIntent.queueAt < myQueue || (otherIntent.queueAt === myQueue && this.ducks.indexOf(other) < this.ducks.indexOf(duck))) return true;
      }
      if (other.state !== 'swim' || distance(other, landing) >= BEHAVIOR.duckSpacing + 0.08) return false;
      return duck.state === 'enter' || this.ducks.indexOf(other) < this.ducks.indexOf(duck);
    });
  }

  private moveLand(duck: Duck, target: Vec2, speed: number, dt: number): void {
    const safeTarget = this.shelterWaypoint(duck,this.safeLand(target));
    const intent=this.intents.get(duck.id)!;
    const waypoint = this.landWaypoint(duck, this.viewerWaypoint(duck,safeTarget,intent), intent);
    this.move(duck, waypoint, speed, dt);
    this.constrainLandMotion(duck);
  }

  private shelterWaypoint(from:Vec2,target:Vec2):Vec2{
    const {minX,maxX,front}=SHELTER;
    const inside=(p:Vec2)=>p.x>minX+.18&&p.x<maxX-.18&&p.z<front+.22;
    // Enter and leave via the broad open front, never through the wire sides.
    if(inside(target)&&!inside(from)){
      if(from.x<minX+.2 || from.x>maxX-.2){
        // Use the shelter corner, not a moving vertical waypoint at the bird's
        // current x: behind the pond that switched detour sides every few ticks.
        if(from.z<front+.4)return {x:from.x<minX?minX-.4:maxX+.4,z:front+.5};
        return {x:clamp(target.x,minX+.3,maxX-.3),z:front+.5};
      }
    }
    if(inside(from)&&!inside(target))return {x:from.x,z:front+.5};
    if(!inside(from)&&!inside(target)&&from.z<front+.3&&target.x<maxX+.2)
      return {x:maxX+.35,z:front+.5};
    return target;
  }

  private constrainLandMotion(duck:Duck):void{
    const corrected=this.safeLand(duck);
    const dx=corrected.x-duck.x,dz=corrected.z-duck.z,length=Math.hypot(dx,dz);
    if(length>1e-9){
      const inward=(duck.vx*dx+duck.vz*dz)/length;
      if(inward<0){duck.vx-=inward*dx/length;duck.vz-=inward*dz/length}
    }
    duck.x=corrected.x;duck.z=corrected.z;duck.y=gardenGroundHeight(duck.x,duck.z);
    duck.speed=Math.hypot(duck.vx,duck.vz);
  }

  private brake(duck:Duck,intent:Intent,dt:number):void{
    drive(duck,0,0,dt);
    duck.x+=duck.vx*dt;duck.z+=duck.vz*dt;
    if(Math.hypot(duck.vx,duck.vz)<.0005){duck.vx=0;duck.vz=0}
    duck.speed=Math.hypot(duck.vx,duck.vz);
    if(duck.state!=='swim'&&duck.state!=='exit'&&!(duck.state==='enter'&&intent.phase==='cross'))this.constrainLandMotion(duck);
  }

  private move(duck: Duck, target: Vec2, speed: number, dt: number): void {
    const dx = target.x - duck.x;
    const dz = target.z - duck.z;
    const dist = Math.hypot(dx, dz);
    const intent=this.intents.get(duck.id)!;
    intent.moved=true;

    // Active yielding / backing up from a collision or deadlock (wander/guard only)
    if (intent.yieldUntil && this.time < intent.yieldUntil && ['wander', 'guard'].includes(duck.state)) {
      const yieldDir = intent.yieldSide ?? 1;
      const ux = dist > 1e-6 ? dx / dist : Math.sin(duck.heading);
      const uz = dist > 1e-6 ? dz / dist : Math.cos(duck.heading);
      const wantedX = -ux * speed * 0.40 - uz * yieldDir * speed * 0.50;
      const wantedZ = -uz * speed * 0.40 + ux * yieldDir * speed * 0.50;
      intent.headingTarget = Math.atan2(wantedX, wantedZ);
      drive(duck, wantedX, wantedZ, dt);
      duck.x += duck.vx * dt; duck.z += duck.vz * dt;
      duck.speed = Math.hypot(duck.vx, duck.vz);
      return;
    }

    if(dist>.025)intent.headingTarget=Math.atan2(dx,dz);
    const angle=Math.atan2(Math.sin(intent.headingTarget-duck.heading),Math.cos(intent.headingTarget-duck.heading));
    const alignment=duck.state==='swim'?1:Math.max(.2,Math.cos(angle));
    const wantedSpeed=Math.min(speed*alignment,dist*DYNAMICS.arrivalGain);
    let forwardFactor = 1.0;
    let accumSidestepX = 0;
    let accumSidestepZ = 0;

    if(dist>.15){
      const ux=dx/dist,uz=dz/dist;
      const canYield = ['wander', 'guard'].includes(duck.state) && !intent.retreating && !this.foods.some(f => !f.eaten);
      for(const other of this.ducks){
        if(other===duck||Math.abs(other.y-duck.y)>.5)continue;
        const ox=other.x-duck.x,oz=other.z-duck.z;
        const gap = Math.hypot(ox, oz);
        const ahead=ox*ux+oz*uz,across=-ox*uz+oz*ux;

        if(ahead<=0||ahead>.85||Math.abs(across)>.48)continue;

        const side = across >= 0 ? -1 : 1;
        const sidestep = side * speed * (1 - Math.abs(across) / 0.48);
        accumSidestepX -= uz * sidestep;
        accumSidestepZ += ux * sidestep;

        // When in direct collision contact with another duck ahead (wander/guard only):
        if (canYield && gap < 0.47 && ahead > 0 && Math.abs(across) < 0.40) {
          const duckHasPriority = other.kind === 'drake' && duck.kind !== 'drake' ? false :
            (duck.kind === 'drake' && other.kind !== 'drake' ? true : this.ducks.indexOf(duck) < this.ducks.indexOf(other));

          if (!duckHasPriority) {
            forwardFactor = -0.25;
            // "Gå bagefter": when blocked by a walking leader, fall in line behind it
            if (other.speed > 0.10 && !duck.followingId && this.time >= intent.followAgainAt) {
              duck.followingId = other.id;
              intent.followUntil = this.time + 3.5;
              intent.followSeenFor = 0;
              intent.route = undefined;
            }
          }
        }
      }
    }

    const ux = dist > 1e-6 ? dx / dist : 0;
    const uz = dist > 1e-6 ? dz / dist : 0;
    let wantedX = ux * (wantedSpeed * forwardFactor) + accumSidestepX;
    let wantedZ = uz * (wantedSpeed * forwardFactor) + accumSidestepZ;

    const magnitude = Math.hypot(wantedX, wantedZ);
    if (magnitude > speed) {
      wantedX *= speed / magnitude;
      wantedZ *= speed / magnitude;
    }

    drive(duck, wantedX, wantedZ, dt);
    duck.x += duck.vx * dt; duck.z += duck.vz * dt;
    duck.speed = Math.hypot(duck.vx, duck.vz);
  }

  private landWaypoint(from: Vec2, target: Vec2, intent: Intent): Vec2 {
    // Test against the actual permitted land boundary. A larger collision radius
    // made goals placed by safeLand unreachable and caused alternating detours.
    const radius = POND.radius + BEHAVIOR.pondLandMargin;
    const dx = target.x - from.x;
    const dz = target.z - from.z;
    const lengthSquared = dx * dx + dz * dz;
    if (lengthSquared < 0.000625) { intent.route = undefined; return target; }
    const t = clamp(((POND.x - from.x) * dx + (POND.z - from.z) * dz) / lengthSquared, 0, 1);
    // Moving away from the bath is safe even inside the larger steering margin.
    if (t <= 0.001) { intent.route = undefined; return target; }
    const near = { x: from.x + dx * t, z: from.z + dz * t };
    if (distance(near, POND) >= radius - 0.0001) { intent.route = undefined; return target; }
    if (!intent.route || distance(intent.route.target, target) > .3) {
      const cross = (from.x - POND.x) * dz - (from.z - POND.z) * dx;
      intent.route = { target: { ...target }, side: cross >= 0 ? 1 : -1 };
    }
    // Keep the chosen side while going around the bath, including on its centreline.
    const angle = Math.atan2(from.z - POND.z, from.x - POND.x) + intent.route.side * 0.30;
    const detourRadius = radius + .18;
    return this.safeLand({ x: POND.x + Math.cos(angle) * detourRadius, z: POND.z + Math.sin(angle) * detourRadius });
  }

  private safeLand(point: Vec2): Vec2 {
    let x = clamp(point.x, GARDEN.minX + BEHAVIOR.edgeMargin, GARDEN.maxX - BEHAVIOR.edgeMargin);
    let z = clamp(point.z, GARDEN.minZ + BEHAVIOR.edgeMargin, GARDEN.maxZ - BEHAVIOR.edgeMargin);
    const dx = x - POND.x;
    const dz = z - POND.z;
    const distanceFromPond = Math.hypot(dx, dz);
    const minDistance = POND.radius + BEHAVIOR.pondLandMargin;
    if (distanceFromPond < minDistance) {
      const scale = minDistance / (distanceFromPond || 1);
      x = POND.x + (distanceFromPond ? dx * scale : -minDistance);
      z = POND.z + dz * scale;
    }
    return { x, z };
  }

  private nearestFood(duck: Duck): Food | undefined {
    let bestFree: Food | undefined;
    let bestFreeDistance: number = BEHAVIOR.foodVision;
    let bestClaimed: Food | undefined;
    let bestClaimedDistance: number = BEHAVIOR.foodVision;
    const claimed = new Set(this.ducks.filter(other => other.id !== duck.id && ['notice', 'approach', 'eat'].includes(other.state)).map(other => this.intents.get(other.id)!.foodId));
    for (const food of this.foods) {
      if (food.eaten) continue;
      const dist = distance(duck, food);
      if (claimed.has(food.id)) {
        if (dist < bestClaimedDistance) {
          bestClaimed = food;
          bestClaimedDistance = dist;
        }
      } else if (dist < bestFreeDistance) {
        bestFree = food;
        bestFreeDistance = dist;
      }
    }
    return bestFree ?? bestClaimed;
  }

  private wanderTarget(duck: Duck): Vec2 {
    if (this.newYearParty) {
      // Under nytårsfesten samles flokken hyggeligt i den oplyste festzone på plænen
      // og kigger jævnligt forbi kransekagebordet (-2.18, -2.18) og juletræet (-0.65, -2.55)
      if (this.random() < 0.34) {
        return this.safeLand({
          x: -1.85 + this.range(-0.35, 0.55),
          z: -1.45 + this.range(-0.25, 0.45),
        });
      }
      const partyHub = { x: -0.65, z: -0.65 };
      const angle = this.random() * Math.PI * 2;
      const radius = 0.45 + this.random() * 1.65;
      return this.safeLand({
        x: mix(duck.x, partyHub.x, 0.62) + Math.cos(angle) * radius,
        z: mix(duck.z, partyHub.z, 0.62) + Math.sin(angle) * radius,
      });
    }
    const center = this.intents.get(duck.id)!.social.center ?? duck;
    const angle = this.random() * Math.PI * 2;
    const radius = 0.5 + this.random() * (1.7-duck.needs.sociability*.6);
    return this.safeLand({ x: mix(duck.x, center.x, 0.5) + Math.cos(angle) * radius, z: mix(duck.z, center.z, 0.5) + Math.sin(angle) * radius });
  }

  private swimTarget(): Vec2 {
    const angle = this.random() * Math.PI * 2;
    const radius = Math.sqrt(this.random()) * (POND.radius - 0.52);
    return { x: POND.x + Math.cos(angle) * radius, z: POND.z + Math.sin(angle) * radius };
  }

  private temperament(kind: DuckKind): number {
    return DUCK_PROFILES[kind].walkScale;
  }

  private face(duck: Duck, target: Vec2): void {
    if (distance(duck, target) < .025) return;
    this.intents.get(duck.id)!.headingTarget = Math.atan2(target.x - duck.x, target.z - duck.z);
  }

  private range(min: number, max: number): number {
    return min + clamp(this.random(), 0, 1) * (max - min);
  }

  private separateDucks(): void {
    for (let pass = 0; pass < 12; pass++) {
      for (let i = 0; i < this.ducks.length; i++) {
        for (let j = i + 1; j < this.ducks.length; j++) {
          const a = this.ducks[i];
          const b = this.ducks[j];
          const aWater = ['enter', 'swim', 'exit'].includes(a.state);
          const bWater = ['enter', 'swim', 'exit'].includes(b.state);
          if (aWater !== bWater) continue;
          const dx = a.x - b.x;
          const dz = a.z - b.z;
          const dist = Math.hypot(dx, dz);
          if (dist >= BEHAVIOR.duckSpacing) continue;
          const nx = dist > 0.0001 ? dx / dist : (i % 2 ? 1 : -1);
          const nz = dist > 0.0001 ? dz / dist : 0;
          const shift = (BEHAVIOR.duckSpacing - dist) * 0.5;
          const aStill=a.state==='preen'||a.state==='sleep';
          const bStill=b.state==='preen'||b.state==='sleep';
          if(aStill&&bStill)continue;
          const aWeight=aStill?0:bStill?2:1,bWeight=bStill?0:aStill?2:1;
          a.x += nx * shift * aWeight;
          a.z += nz * shift * aWeight;
          b.x -= nx * shift * bWeight;
          b.z -= nz * shift * bWeight;
          if (!aWater) {
            Object.assign(a, this.safeLand(a));
            Object.assign(b, this.safeLand(b));
          }
        }
      }
      for (const duck of this.ducks) {
        if (duck.state !== 'swim') continue;
        const dx = duck.x - POND.x;
        const dz = duck.z - POND.z;
        const radius = Math.hypot(dx, dz);
        const limit = POND.radius - BEHAVIOR.waterEdgeMargin;
        if (radius > limit) {
          duck.x = POND.x + dx / radius * limit;
          duck.z = POND.z + dz / radius * limit;
        }
      }
    }
  }
}


export function facesPartner(observer:{x:number;z:number;heading:number},target:Vec2){
 const angle=Math.atan2(target.x-observer.x,target.z-observer.z)-observer.heading;
 return Math.cos(angle)>.6;
}

