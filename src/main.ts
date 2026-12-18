import {DuckAlert} from './duck-alert';
import './style.css';
import {startAnalytics} from './analytics';
import {gardenGroundHeight} from './shelter';
import * as THREE from 'three';
import { createDuck } from './duck-model';
import { createFly } from './insect-model';
import { createEnvironment } from './environment';
import { createDepthOfField } from './dof';
import { createEggs } from './eggs';
import { createForageHoles } from './forage-holes';
import { Simulation } from './simulation';
import { getGistrupWeather } from './weather';
import { GARDEN, POND } from './types';
import { FeedGesture } from './pointer-gesture';
import { constrainGardenCamera } from './camera-bounds';
import { CameraFollow, CAMERA_TOUR } from './camera-follow';
import { getDaylight, getNewYear, getSceneDate, newYearPreviewDate, formatTime } from './daylight';
import {initialPreferences,writePreferences,type Preferences} from './preferences';
import {ActivityAudio} from './activity-audio';
import {BackgroundMusic} from './background-music';
import {BehaviorNotices, DUCK_NAMES, DUCK_ACTIONS} from './behavior-notices';
import {DUCK_PROFILES} from './duck-profiles';

const $=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T;
startAnalytics();
let preferenceStorage:Storage|undefined;
try{preferenceStorage=localStorage;}catch{/* Storage may be disabled. */}
const preferences=initialPreferences(preferenceStorage,new Date());
const previewNewYear = new URLSearchParams(location.search).get('tema') === 'nytaar';
if (previewNewYear) {
  preferences.timeMode='manual';
  preferences.minutes=23*60+59;
  preferences.weather='frost';
  preferences.music=false;
  preferences.autoFollow=false;
}
const savePreferences=()=>{if(preferenceStorage&&!previewNewYear)writePreferences(preferenceStorage,preferences);};
const effects=new ActivityAudio(preferences.sound,preferences.soundVolume??0,message=>{$('effects-note').textContent=message;$('effects-note').hidden=!message;});
const effectsVolume=$<HTMLInputElement>('effects-volume');
effectsVolume.value=String(Math.round((preferences.soundVolume??0)*100));
const syncEffectsVolume=()=>{const off=Number(effectsVolume.value)===0;$('effects-volume-label').textContent=off?'Fra':effectsVolume.value+' %';effectsVolume.setAttribute('aria-valuetext',off?'Fra':effectsVolume.value+' procent');};syncEffectsVolume();
effectsVolume.addEventListener('input',()=>{preferences.soundVolume=Number(effectsVolume.value)/100;preferences.sound=preferences.soundVolume>0;effects.setVolume(preferences.soundVolume);effects.setEnabled(preferences.sound);syncEffectsVolume();savePreferences();});
document.addEventListener('pointerup',()=>{void effects.start();});
document.addEventListener('keydown',e=>{if(!e.repeat)void effects.start();});
document.addEventListener('visibilitychange',()=>effects.setVisible(!document.hidden));
addEventListener('pagehide',()=>effects.setVisible(false));addEventListener('pageshow',()=>effects.setVisible(!document.hidden));
const behaviorNotices=new BehaviorNotices($('behavior-notices'));
const behaviorSwitch=$<HTMLInputElement>('behavior-toggle');
behaviorSwitch.checked=preferences.showBehavior;
behaviorSwitch.addEventListener('change',()=>{preferences.showBehavior=behaviorSwitch.checked;savePreferences();if(!preferences.showBehavior)behaviorNotices.clear();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)behaviorNotices.clear();});
const musicSwitch=$<HTMLInputElement>('music-toggle');
musicSwitch.checked=preferences.music;
const music=new BackgroundMusic(new Audio(new URL('audio/music/Tropical-Pixel-Lounge.mp3',document.baseURI).href),preferences.music,message=>{$('music-note').textContent=message;$('music-note').hidden=!message;});
musicSwitch.addEventListener('change',()=>{preferences.music=musicSwitch.checked;savePreferences();music.setEnabled(preferences.music);});
// Browseren kræver et tryk eller tastetryk før første afspilning.
document.addEventListener('pointerup',e=>{if(!(e.target instanceof Element&&e.target.closest('#music-toggle')))music.start();});
document.addEventListener('keydown',e=>{if(!e.repeat&&!(e.target instanceof Element&&e.target.closest('#music-toggle')))music.start();});
document.addEventListener('visibilitychange',()=>music.setVisible(!document.hidden));
addEventListener('pagehide',()=>music.setVisible(false));
addEventListener('pageshow',()=>music.setVisible(!document.hidden));
$<HTMLSelectElement>('weather').value=preferences.weather;
$<HTMLSelectElement>('time-mode').value=preferences.timeMode;
$<HTMLInputElement>('auto-follow').checked=preferences.autoFollow;
$('auto-follow').addEventListener('change',()=>{preferences.autoFollow=$<HTMLInputElement>('auto-follow').checked;cameraFollow.reset();savePreferences();});
const fpsCounter = $('fps-counter');
const fpsVal = $('fps-val');
const fpsSwitch = $<HTMLInputElement>('fps-toggle');
if (fpsSwitch && fpsCounter) {
 fpsSwitch.checked = Boolean(preferences.showFps);
 fpsCounter.hidden = !preferences.showFps;
 fpsSwitch.addEventListener('change', () => {
  preferences.showFps = fpsSwitch.checked;
  fpsCounter.hidden = !preferences.showFps;
  savePreferences();
 });
}
const dofSwitch = $<HTMLInputElement>('dof-toggle');
if (dofSwitch) {
 dofSwitch.checked = preferences.dof !== false;
 dofSwitch.addEventListener('change', () => {
  preferences.dof = dofSwitch.checked;
  savePreferences();
 });
}

let focusedDuckId: string | null = null;
const focusCard = $('duck-focus-card');
const focusName = $('duck-focus-name');
const focusTitle = $('duck-focus-title');
const focusStatus = $('duck-focus-status');
const focusClose = $('duck-focus-close');

function setFocusedDuck(id: string | null) {
  focusedDuckId = id;
  cameraFollow.reset();
  if (!id) {
    focusCard.hidden = true;
    return;
  }
  const duck = sim.ducks.find(d => d.id === id);
  if (!duck) {
    focusCard.hidden = true;
    return;
  }
  focusName.textContent = DUCK_NAMES[duck.kind];
  focusTitle.textContent = DUCK_PROFILES[duck.kind].label;
  const act = DUCK_ACTIONS[duck.state];
  focusStatus.textContent = act ? act.charAt(0).toUpperCase() + act.slice(1) : '';
  focusCard.hidden = false;
}
focusClose.addEventListener('click', e => {
  e.stopPropagation();
  setFocusedDuck(null);
});
const canvas=$<HTMLCanvasElement>('garden');
const loading=$('loading');
function isSlowDevice(): boolean {
 const ua = navigator.userAgent || '';
 const isAppleTouch = navigator.maxTouchPoints > 0 && /iPhone|iPad|iPod|Macintosh/i.test(ua);
 const touchOrSmall = matchMedia('(pointer:coarse)').matches || innerWidth < 768 || isAppleTouch;
 const cores = navigator.hardwareConcurrency ?? 8;
 const mem = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
 return touchOrSmall || cores <= 4 || mem <= 4;
}
let renderer:THREE.WebGLRenderer;
try{renderer=new THREE.WebGLRenderer({canvas,antialias:!isSlowDevice(),powerPreference:'high-performance'})}
catch{loading.classList.add('error');loading.textContent='Denne browser kunne ikke starte 3D-haven. Prøv en opdateret browser med WebGL slået til.';throw new Error('WebGL unavailable')}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();});
renderer.setPixelRatio(Math.min(devicePixelRatio,isSlowDevice()?0.9:1.25));
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=!isSlowDevice();
renderer.shadowMap.type=THREE.PCFShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.25;
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(55,innerWidth/innerHeight,.1,150);
function fitCameraWidth(){
 camera.aspect=innerWidth/innerHeight;
 // Keep a useful view on narrow screens without moving the camera beyond the hedge.
 const verticalFov=2*Math.atan(Math.tan(THREE.MathUtils.degToRad(34))/camera.aspect);
 camera.fov=THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(verticalFov),55,100);
 camera.updateProjectionMatrix();
}
fitCameraWidth();

// Førstepersons-kamera: Spilleren drejer om sig selv (roterer yaw og pitch på stedet),
// ikke i en cirkel centreret om ænderne.
const cameraTarget = new THREE.Vector3();
let cameraYaw = 0;       // Vandret drejning (radianer)
let cameraPitch = -0.15; // Lodret vip (radianer, begrænset til [-PI/4, +PI/4] = 45 grader op og ned)
let targetYaw = 0;
let targetPitch = -0.15;
const lookDirection = new THREE.Vector3();

function syncAnglesFromTarget() {
  const dx = cameraTarget.x - camera.position.x;
  const dy = cameraTarget.y - camera.position.y;
  const dz = cameraTarget.z - camera.position.z;
  const distHoriz = Math.hypot(dx, dz);
  if (distHoriz > 1e-4) {
    cameraYaw = Math.atan2(dx, -dz);
    targetYaw = cameraYaw;
    cameraPitch = THREE.MathUtils.clamp(Math.atan2(dy, distHoriz), -Math.PI * 0.25, Math.PI * 0.25);
    targetPitch = cameraPitch;
  }
}

function applyCameraRotation(dt: number) {
  cameraYaw = THREE.MathUtils.damp(cameraYaw, targetYaw, 18.0, dt);
  cameraPitch = THREE.MathUtils.damp(cameraPitch, targetPitch, 18.0, dt);

  const cosP = Math.cos(cameraPitch);
  lookDirection.set(
    Math.sin(cameraYaw) * cosP,
    Math.sin(cameraPitch),
    -Math.cos(cameraYaw) * cosP
  ).normalize();

  cameraTarget.copy(camera.position).addScaledVector(lookDirection, 3.0);
  camera.lookAt(cameraTarget);
}

const cameraKeys = new Set<string>();
const arrowKeys = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
document.addEventListener('keydown', e => {
  if (!arrowKeys.has(e.key) || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target instanceof Element && e.target.closest('input,select,textarea,button,a,[contenteditable]')) return;
  e.preventDefault();
  cameraKeys.add(e.key);
  cameraFollow.manual(performance.now() / 1000);
});
document.addEventListener('keyup', e => {
  if (cameraKeys.delete(e.key)) {
    e.preventDefault();
    cameraFollow.manual(performance.now() / 1000);
  }
});
addEventListener('blur', () => cameraKeys.clear());

function moveCameraWithKeys(dt: number, now: number) {
  if (!cameraKeys.size) return;
  cameraFollow.manual(now);

  // 1. Drej rundt om sig selv med ArrowLeft / ArrowRight (IKKE pan!)
  const turn = Number(cameraKeys.has('ArrowRight')) - Number(cameraKeys.has('ArrowLeft'));
  if (turn !== 0) {
    const turnSpeed = 2.0; // radianer/sek (~115 grader/sek)
    targetYaw += turn * turnSpeed * dt;
    cameraYaw = targetYaw; // omgående respons ved tastetryk
  }

  // 2. Gå frem/tilbage i kiggeretningen med ArrowUp / ArrowDown
  const walk = Number(cameraKeys.has('ArrowUp')) - Number(cameraKeys.has('ArrowDown'));
  if (walk !== 0) {
    const walkSpeed = 2.4; // meter i sekundet
    const fX = Math.sin(cameraYaw);
    const fZ = -Math.cos(cameraYaw);
    const step = walk * walkSpeed * dt;
    camera.position.x = THREE.MathUtils.clamp(camera.position.x + fX * step, GARDEN.minX + 0.15, GARDEN.maxX - 0.15);
    camera.position.z = THREE.MathUtils.clamp(camera.position.z + fZ * step, GARDEN.minZ + 0.15, GARDEN.maxZ - 0.15);
  }
}

const cameraFollow = new CameraFollow();
addEventListener('blur', () => cameraFollow.release(performance.now() / 1000));

// Mus: Spilleren drejer om sig selv ved træk med venstre musetast
let isPointerDragging = false;
let activeDragId: number | null = null;
let startDragX = 0;
let startDragY = 0;
let lastDragX = 0;
let lastDragY = 0;
let hasExceededDragThreshold = false;

// Touch: 2 fingre drejer kameraet og kniber for zoom. 1 finger er 100% fri til at kaste pasta
interface TouchPoint {
  id: number;
  x: number;
  y: number;
}
const activeTouches = new Map<number, TouchPoint>();
let lastTouchMidX = 0;
let lastTouchMidY = 0;
let lastTouchDist = 0;
let isTwoFingerDragging = false;

canvas.addEventListener('wheel', e => {
  e.preventDefault();
  cameraFollow.manual(performance.now() / 1000);
  const step = (e.deltaY < 0 ? 1 : -1) * 0.40;
  const fX = Math.sin(cameraYaw);
  const fZ = -Math.cos(cameraYaw);
  camera.position.x = THREE.MathUtils.clamp(camera.position.x + fX * step, GARDEN.minX + 0.15, GARDEN.maxX - 0.15);
  camera.position.z = THREE.MathUtils.clamp(camera.position.z + fZ * step, GARDEN.minZ + 0.15, GARDEN.maxZ - 0.15);
}, { passive: false });

const environment = createEnvironment(scene);
const eggs = createEggs(scene);
const forageHoles = createForageHoles(scene), forageTip = new THREE.Vector3();
const sim = new Simulation();
const duckModels = sim.ducks.map(d => { const m = createDuck(d.kind); scene.add(m.group); return m; });

function resetView() {
  const narrowPreview = previewNewYear && camera.aspect < 1;
  camera.zoom = narrowPreview ? .90 : 1;
  camera.updateProjectionMatrix();
  cameraFollow.reset();
  const fc = {
    x: sim.ducks.reduce((s, d) => s + d.x, 0) / sim.ducks.length,
    z: sim.ducks.reduce((s, d) => s + d.z, 0) / sim.ducks.length,
  };
  const viewpoints=CAMERA_TOUR.filter(p=>sim.ducks.every(d=>Math.hypot(d.x-p.x,d.z-p.z)>2.3));
  const view=viewpoints[Math.floor(Math.random()*viewpoints.length)]??CAMERA_TOUR[2];
  if(previewNewYear){
    // Keep the skyline in view when the ducks go inside for the night.
    camera.position.set(.65, 1.4, 3.72);
    cameraTarget.set(narrowPreview ? -1.12 : -1.35, .84, -.7);
  }else{
    camera.position.set(view.x+(Math.random()-.5)*.15,1.65,view.z+(Math.random()-.5)*.15);
    cameraTarget.set(fc.x, .65, fc.z);
  }
  syncAnglesFromTarget();
  constrainGardenCamera(camera, cameraTarget);
}
resetView();
const seenWaterEntries=sim.ducks.map(()=>0);
const insects=sim.ducks.map(()=>{const fly=createFly();scene.add(fly.group);return fly});

// A tiny spiral of pasta: actual 3D helix, shared geometry across pieces.
class FusilliCurve extends THREE.Curve<THREE.Vector3>{constructor(){super()}getPoint(t:number,target=new THREE.Vector3()){return target.set(Math.cos(t*Math.PI*7)*.028,(t-.5)*.18,Math.sin(t*Math.PI*7)*.028)}}
const pastaGeometry=new THREE.TubeGeometry(new FusilliCurve(),32,.016,5,false);
const pastaMaterial=new THREE.MeshStandardMaterial({color:0xe9c779,roughness:.85});
const foods=new Map<string,THREE.Mesh>();
const foodRotations=new Map<string,number>();
const raycaster=new THREE.Raycaster();const mouse=new THREE.Vector2();
const pointerRing=new THREE.Mesh(new THREE.RingGeometry(.19,.215,36),new THREE.MeshBasicMaterial({color:0xfff0b4,transparent:true,opacity:.7,depthWrite:false,side:THREE.DoubleSide}));
pointerRing.rotation.x=-Math.PI/2;pointerRing.position.y=.025;pointerRing.visible=false;scene.add(pointerRing);
const pointAt=(clientX:number,clientY:number)=>{const r=canvas.getBoundingClientRect();mouse.set((clientX-r.left)/r.width*2-1,-(clientY-r.top)/r.height*2+1);raycaster.setFromCamera(mouse,camera);return raycaster.intersectObject(environment.ground,false)[0]?.point};

const duckRoots = duckModels.map(m => m.group);
const duckProjectVec = new THREE.Vector3();
function duckAtScreen(clientX: number, clientY: number) {
  const r = canvas.getBoundingClientRect();
  mouse.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(mouse, camera);

  // 1. Direkte 3D-mesh raycasting mod ændernes kroppe, hoveder og fjer
  const hits = raycaster.intersectObjects(duckRoots, true);
  if (hits.length > 0) {
    let obj: THREE.Object3D | null = hits[0].object;
    while (obj) {
      const idx = duckRoots.indexOf(obj as THREE.Group);
      if (idx >= 0) return sim.ducks[idx];
      obj = obj.parent;
    }
  }

  // 2. Tilgivende skærm-afstand (for touch og hurtige klik)
  let closest: (typeof sim.ducks)[number] | undefined;
  let closestDist = Infinity;
  for (let i = 0; i < sim.ducks.length; i++) {
    const d = sim.ducks[i];
    duckProjectVec.set(d.x, d.y + 0.42, d.z).project(camera);
    if (duckProjectVec.z > 1) continue;
    const sx = (duckProjectVec.x * 0.5 + 0.5) * r.width + r.left;
    const sy = (-duckProjectVec.y * 0.5 + 0.5) * r.height + r.top;
    const pixelDist = Math.hypot(clientX - sx, clientY - sy);
    if (pixelDist < 52 && pixelDist < closestDist) {
      closestDist = pixelDist;
      closest = d;
    }
  }
  return closest;
}


function cast(x:number,z:number){return sim.castFood(x,z)}
const feedGesture=new FeedGesture();
canvas.addEventListener('pointerdown', e => {
  feedGesture.down(e.pointerId, e.button, e.clientX, e.clientY, performance.now());

  if (e.pointerType === 'touch') {
    activeTouches.set(e.pointerId, { id: e.pointerId, x: e.clientX, y: e.clientY });
    if (activeTouches.size === 2) {
      const [t1, t2] = Array.from(activeTouches.values());
      lastTouchMidX = (t1.x + t2.x) / 2;
      lastTouchMidY = (t1.y + t2.y) / 2;
      lastTouchDist = Math.hypot(t2.x - t1.x, t2.y - t1.y);
      isTwoFingerDragging = true;
      cameraFollow.manual(performance.now() / 1000, true);
    }
    return;
  }

  // Mus: Kun venstre musetast (button === 0)
  if (e.button === 0) {
    isPointerDragging = true;
    activeDragId = e.pointerId;
    startDragX = e.clientX;
    startDragY = e.clientY;
    lastDragX = e.clientX;
    lastDragY = e.clientY;
    hasExceededDragThreshold = false;
    try { canvas.setPointerCapture(e.pointerId); } catch {}
  }
});

canvas.addEventListener('pointermove', e => {
  feedGesture.move(e.pointerId, e.clientX, e.clientY);

  if (e.pointerType === 'touch') {
    const t = activeTouches.get(e.pointerId);
    if (t) {
      t.x = e.clientX;
      t.y = e.clientY;
    }
    if (activeTouches.size >= 2 && isTwoFingerDragging) {
      const [t1, t2] = Array.from(activeTouches.values());
      const midX = (t1.x + t2.x) / 2;
      const midY = (t1.y + t2.y) / 2;
      const dist = Math.hypot(t2.x - t1.x, t2.y - t1.y);

      const dx = midX - lastTouchMidX;
      const dy = midY - lastTouchMidY;
      const dDist = dist - lastTouchDist;

      lastTouchMidX = midX;
      lastTouchMidY = midY;
      lastTouchDist = dist;

      // 1. To fingre trækker for at dreje kameraet om sig selv
      const touchSensX = 0.0042;
      const touchSensY = 0.0036;
      targetYaw += dx * touchSensX;
      targetPitch -= dy * touchSensY;
      targetPitch = THREE.MathUtils.clamp(targetPitch, -Math.PI * 0.25, Math.PI * 0.25);

      // 2. Knib (pinch) for at gå frem eller tilbage i haven
      if (Math.abs(dDist) > 1.2) {
        const fX = Math.sin(cameraYaw);
        const fZ = -Math.cos(cameraYaw);
        const zoomStep = dDist * 0.016;
        camera.position.x = THREE.MathUtils.clamp(camera.position.x + fX * zoomStep, GARDEN.minX + 0.15, GARDEN.maxX - 0.15);
        camera.position.z = THREE.MathUtils.clamp(camera.position.z + fZ * zoomStep, GARDEN.minZ + 0.15, GARDEN.maxZ - 0.15);
      }

      cameraFollow.manual(performance.now() / 1000, true);
    }
    return;
  }

  // Mus skal ALTID have venstre musetast aktivt holdt nede for at flytte view
  if ((e.buttons & 1) === 0) {
    if (isPointerDragging) {
      isPointerDragging = false;
      activeDragId = null;
      hasExceededDragThreshold = false;
      try { canvas.releasePointerCapture(e.pointerId); } catch {}
      cameraFollow.manual(performance.now() / 1000, false);
    }
  }

  if (isPointerDragging && activeDragId === e.pointerId) {
    // 6px dødzone forhindrer utilsigtede kamerabevægelser ved hurtige klik for at fodre
    if (!hasExceededDragThreshold) {
      if (Math.hypot(e.clientX - startDragX, e.clientY - startDragY) >= 6) {
        hasExceededDragThreshold = true;
        lastDragX = e.clientX;
        lastDragY = e.clientY;
      }
    }

    if (hasExceededDragThreshold) {
      const dx = e.clientX - lastDragX;
      const dy = e.clientY - lastDragY;
      lastDragX = e.clientX;
      lastDragY = e.clientY;

      const sensX = 0.0034;
      const sensY = 0.0028;

      targetYaw += dx * sensX;
      targetPitch -= dy * sensY;
      targetPitch = THREE.MathUtils.clamp(targetPitch, -Math.PI * 0.25, Math.PI * 0.25);
      cameraFollow.manual(performance.now() / 1000, true);
    }
  }

  const hoveredDuck = duckAtScreen(e.clientX, e.clientY);
  canvas.style.cursor = hoveredDuck ? 'pointer' : 'default';
  if (hoveredDuck) {
    pointerRing.visible = false;
    return;
  }
  const p = pointAt(e.clientX, e.clientY);
  pointerRing.visible = !!p && p.x > GARDEN.minX && p.x < GARDEN.maxX && p.z > GARDEN.minZ && p.z < GARDEN.maxZ && Math.hypot(p.x - POND.x, p.z - POND.z) > POND.radius + .3;
  if (p) pointerRing.position.set(p.x, .027, p.z);
});

canvas.addEventListener('pointerleave', () => {
  pointerRing.visible = false;
  canvas.style.cursor = 'default';
});

canvas.addEventListener('pointercancel', e => {
  if (e.pointerType === 'touch') {
    activeTouches.delete(e.pointerId);
    if (activeTouches.size < 2) isTwoFingerDragging = false;
  } else if (activeDragId === e.pointerId) {
    isPointerDragging = false;
    activeDragId = null;
    hasExceededDragThreshold = false;
    try { canvas.releasePointerCapture(e.pointerId); } catch {}
  }
  feedGesture.cancel(e.pointerId);
  cameraFollow.manual(performance.now() / 1000, false);
});

canvas.addEventListener('lostpointercapture', e => {
  if (e.pointerType === 'touch') {
    activeTouches.delete(e.pointerId);
    if (activeTouches.size < 2) isTwoFingerDragging = false;
  } else if (activeDragId === e.pointerId) {
    isPointerDragging = false;
    activeDragId = null;
    hasExceededDragThreshold = false;
  }
  feedGesture.cancel(e.pointerId);
});

addEventListener('blur', () => {
  isPointerDragging = false;
  activeDragId = null;
  hasExceededDragThreshold = false;
  activeTouches.clear();
  isTwoFingerDragging = false;
  feedGesture.reset();
  cameraFollow.release(performance.now() / 1000);
});

canvas.addEventListener('pointerup', e => {
  if (e.pointerType === 'touch') {
    activeTouches.delete(e.pointerId);
    if (activeTouches.size < 2) {
      isTwoFingerDragging = false;
      cameraFollow.manual(performance.now() / 1000, false);
    }
  } else if (activeDragId === e.pointerId) {
    isPointerDragging = false;
    activeDragId = null;
    hasExceededDragThreshold = false;
    try { canvas.releasePointerCapture(e.pointerId); } catch {}
    cameraFollow.manual(performance.now() / 1000, false);
  }
  if (!feedGesture.up(e.pointerId, e.button, e.clientX, e.clientY, performance.now())) return;
  // Første tryk uden for menuen lukker den uden samtidig at kaste pasta.
  if (dock.classList.contains('open')) { showDock(false); return; }
  const clickedDuck = duckAtScreen(e.clientX, e.clientY);
  if (clickedDuck) {
    setFocusedDuck(clickedDuck.id);
    return;
  }
  if (focusedDuckId) {
    setFocusedDuck(null);
    return;
  }
  const p = pointAt(e.clientX, e.clientY);
  if (p) cast(p.x, p.z);
});
const fullscreenSwitch=$<HTMLInputElement>('fullscreen');
const syncFullscreen=()=>{fullscreenSwitch.checked=!!document.fullscreenElement;};
fullscreenSwitch.addEventListener('change',async()=>{
 try{if(fullscreenSwitch.checked&&!document.fullscreenElement)await $('app').requestFullscreen();else if(!fullscreenSwitch.checked&&document.fullscreenElement)await document.exitFullscreen();}
 catch{console.warn('Fuld skærm er ikke tilgængelig i denne browser.');}
 finally{syncFullscreen();}
});
document.addEventListener('fullscreenchange',syncFullscreen);
if(!document.fullscreenEnabled)fullscreenSwitch.closest('label')!.hidden=true;

const dock=$('settings'),dockContent=$('dock-content');
function showDock(open:boolean){dock.classList.toggle('open',open);dockContent.inert=!open;$('dock-toggle').setAttribute('aria-expanded',String(open));}
// Et eksplicit tryk giver samme tilstand med mus, touch og efter skærmrotation.
$('dock-toggle').addEventListener('click',()=>showDock(!dock.classList.contains('open')));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&dock.classList.contains('open')){showDock(false);$('dock-toggle').focus();}});
const timeMode=$<HTMLSelectElement>('time-mode'),daySlider=$<HTMLInputElement>('day-time');
const syncTimeControl=()=>{$('manual-time').hidden=timeMode.value!=='manual';};
syncTimeControl();
let dayMinutes=preferences.timeMode==='live'?getDaylight(new Date()).minutes:preferences.minutes??getDaylight(new Date()).minutes;
daySlider.value=String(Math.floor(dayMinutes));
let clockTick=1;
let greetingYear:number|null=null;
daySlider.addEventListener('input',()=>{timeMode.value='manual';dayMinutes=Number(daySlider.value);clockTick=1;preferences.timeMode='manual';preferences.minutes=dayMinutes;savePreferences();});
timeMode.addEventListener('change',()=>{syncTimeControl();clockTick=1;preferences.timeMode=timeMode.value as Preferences['timeMode'];preferences.minutes=dayMinutes;savePreferences();});
addEventListener('pagehide',()=>{preferences.minutes=dayMinutes;savePreferences();});
function updateDaylight(dt:number){
 if(timeMode.value==='cycle')dayMinutes=(dayMinutes+dt*1440/300)%1440;
 clockTick+=dt;if(clockTick<.2)return;clockTick=0;
 const override=timeMode.value==='live'?undefined:dayMinutes;
 const now=previewNewYear && override!==undefined ? newYearPreviewDate(new Date()) : new Date();
 const day=getDaylight(now,override);
 const date=getSceneDate(now,override);
 const celebration=getNewYear(date);
 environment.setSkyDate(date,celebration);
 if(greetingYear!==celebration.year){
  greetingYear=celebration.year;
  const greeting=$('new-year');
  greeting.hidden=greetingYear===null;
  greeting.textContent=greetingYear===null?'':`Godt nytår · ${greetingYear}`;
 }
 dayMinutes=day.minutes;daySlider.value=String(Math.floor(day.minutes));
 $('clock-label').textContent=formatTime(day.minutes);
 daySlider.setAttribute('aria-valuetext',formatTime(day.minutes));
 $('sun-times').textContent=`${day.dateLabel} · Sol op ${formatTime(day.sunrise)} · ned ${formatTime(day.sunset)}`;
 environment.setDaylight(day.light,THREE.MathUtils.clamp((day.minutes-day.sunrise)/(day.sunset-day.sunrise),0,1));
 sim.setNight(day.night);
}
let autoDowngraded = false;
let lowFpsStreak = 0;
let currentFocusDistance = 4.2;
const dof = createDepthOfField(renderer);
function isLowQualityActive(): boolean {
 if (preferences.quality === 'low') return true;
 if (preferences.quality === 'high') return false;
 return isSlowDevice() || autoDowngraded;
}
function applyQuality(){
 const low = isLowQualityActive();
 const pr = Math.min(devicePixelRatio, low ? 0.9 : 1.25);
 renderer.setPixelRatio(pr);
 renderer.shadowMap.enabled = !low;
 renderer.setSize(innerWidth, innerHeight);
 dof.setSize(innerWidth, innerHeight, pr);
 environment.setLowQuality(low);
}
const qualitySelect = $<HTMLSelectElement>('quality-mode');
if (qualitySelect) {
 qualitySelect.value = preferences.quality;
 qualitySelect.addEventListener('change', () => {
  preferences.quality = qualitySelect.value as Preferences['quality'];
  autoDowngraded = false;
  lowFpsStreak = 0;
  savePreferences();
  applyQuality();
 });
}

applyQuality();
let weatherGeneration=0;
async function weatherChanged(){
 const generation=++weatherGeneration;
 const mode=$<HTMLSelectElement>('weather').value;
 const preset=mode==='wind'?{cloud:65,wind:9,rain:0,frost:0,snow:0,isDay:true}:mode==='rain'?{cloud:95,wind:3,rain:1.5,frost:0,snow:0,isDay:true}:mode==='cloud'?{cloud:85,wind:2,rain:0,frost:0,snow:0,isDay:true}:mode==='frost'?{cloud:18,wind:1.2,rain:0,frost:1,snow:0,isDay:true}:mode==='snow'?{cloud:88,wind:2.2,rain:0,frost:0.5,snow:1,isDay:true}:{cloud:22,wind:1.5,rain:0,frost:0,snow:0,isDay:true};
 if(mode!=='live'){
  environment.setWeather(preset);effects.setWeather(preset);
  sim.setWeather(preset);
  $('weather-label').textContent=mode==='wind'?'Blæsevejr · frisk vind':mode==='rain'?'En stille regnbyge':mode==='cloud'?'Under skyerne':mode==='frost'?'Klar vinterdag med rimfrost':mode==='snow'?'Stille snefald over haven':'En rolig dag';
  return;
 }
 $('weather-label').textContent='Henter Gistrup-vejr …';
 try{
  const result=await getGistrupWeather();
  if(generation!==weatherGeneration)return;
  environment.setWeather(result.weather);effects.setWeather(result.weather);
  sim.setWeather(result.weather);
  $('weather-label').textContent=result.label;
 }
 catch{
  if(generation!==weatherGeneration)return;
  $('weather-label').textContent='Gistrup · vejr utilgængeligt';
 }
}
$('weather').addEventListener('change',()=>{preferences.weather=$<HTMLSelectElement>('weather').value as Preferences['weather'];savePreferences();void weatherChanged();});
setInterval(()=>{if($<HTMLSelectElement>('weather').value==='live'&&!document.hidden)void weatherChanged()},5*60_000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&$<HTMLSelectElement>('weather').value==='live')void weatherChanged();});
void weatherChanged();
addEventListener('resize',()=>{fitCameraWidth();applyQuality()});
let last=performance.now();
let lastRenderTime=performance.now();
let frameCount=0;
let lastFpsTime=performance.now();
const previousCameraPosition=new THREE.Vector3();
const duckAlerts=sim.ducks.map(()=>new DuckAlert());
function frame(now:number){
 const targetFps = 30;
 const minInterval = (1000 / targetFps) - 2.5;
 if (now - lastRenderTime < minInterval) return;
 lastRenderTime = now;
 const dt=Math.min((now-last)/1000,.05);last=now;
 if(document.hidden)return;
 previousCameraPosition.copy(camera.position);
 moveCameraWithKeys(dt,now/1000);
 const targetDucks = focusedDuckId ? sim.ducks.filter(d => d.id === focusedDuckId) : sim.ducks;
 const isAutoFollowing = $<HTMLInputElement>('auto-follow').checked && cameraFollow.update(dt, now / 1000, camera, cameraTarget, targetDucks);
 if (isAutoFollowing) {
  syncAnglesFromTarget();
 } else {
  applyCameraRotation(dt);
 }
 if(focusedDuckId){
  const fd=sim.ducks.find(d=>d.id===focusedDuckId);
  if(fd){
   const act=DUCK_ACTIONS[fd.state];
   focusStatus.textContent=act?act.charAt(0).toUpperCase()+act.slice(1):'';
  } else {
   setFocusedDuck(null);
  }
 }
 constrainGardenCamera(camera,cameraTarget,previousCameraPosition);
 sim.setViewer(camera.position.x,camera.position.z);
 effects.setHelicopter(camera.position.distanceTo(environment.helicopter.position),environment.helicopter.rotorActivity);
 updateDaylight(dt);sim.update(dt);effects.update(sim.ducks,camera.position,sim.night,sim.bathDuet,sim.time);environment.update(sim.time,dt);environment.setShelterDoor(sim.shelterDoor.closed);
 behaviorNotices.update(sim.ducks,now,preferences.showBehavior&&!$('app').classList.contains('crt-boot'));
 eggs.update(sim.time,dt,sim.ducks,camera);forageHoles.update(sim.time);
 const focalPixels=canvas.height*camera.projectionMatrix.elements[5]*.5;
 for(let i=0;i<sim.ducks.length;i++){
  const d=sim.ducks[i],m=duckModels[i];m.group.position.set(d.x,d.y,d.z);m.group.rotation.y=d.heading;
  const distance=Math.hypot(camera.position.x-d.x,camera.position.y-d.y-.54,camera.position.z-d.z);
  m.setViewSize(focalPixels*1.15/Math.max(.1,distance));
  const fly=insects[i];fly.group.visible=!!d.insect;
  if(d.insect){
   fly.group.position.set(d.insect.x+Math.sin(sim.time*29)*.035,.49+Math.sin(sim.time*19)*.045,d.insect.z+Math.cos(sim.time*23)*.035);
   fly.group.rotation.y=Math.sin(sim.time*.7+i)*.6;
   fly.wings.forEach((wing,index)=>wing.rotation.z=(index?1:-1)*Math.sin(sim.time*67)*.7);
  }
   const heliAlert=duckAlerts[i].update(environment.helicopter.isAudibleOrVisibleNear && !['sleep','preen','eat','drink'].includes(d.state),sim.time,dt,i);
   const heliAngle=Math.atan2(environment.helicopter.position.x-d.x,environment.helicopter.position.z-d.z)-d.heading;
   const heliLook=THREE.MathUtils.clamp(Math.atan2(Math.sin(heliAngle),Math.cos(heliAngle)),-1.1,1.1);
  m.animate({lookDown:(d.lookDown??0)*(1-heliAlert),preenTarget:d.preenTarget,gesture:d.gesture,mouthOpen:Math.max(d.mouthOpen,effects.mouthOpen(d.id)),groundHeight:gardenGroundHeight,waterBob:d.state==='swim'?d.y-POND.waterY:0,speed:d.speed,time:sim.time+i*1.71,state:d.state,look:THREE.MathUtils.lerp(d.look,heliLook,heliAlert),peck:d.peck,upright:THREE.MathUtils.lerp(d.upright,Math.max(d.upright,.65),heliAlert),headTilt:d.headTilt,displayDip:d.displayDip,accelerationForward:d.ax*Math.sin(d.heading)+d.az*Math.cos(d.heading),accelerationSide:d.ax*Math.cos(d.heading)-d.az*Math.sin(d.heading),jumpProgress:d.jumpProgress,crouch:d.crouch,landing:d.landing,wetness:d.state==='swim'?1:Math.max(0,1-(sim.time-(d.lastSwimAt??-100))/22),mud:d.mud,oneLeg:d.state==='rest'&&d.speed<0.03&&!d.gesture,trot:d.trot||d.speed>0.95,snail:d.snail});

  m.group.getObjectByName('duck-head')!.localToWorld(forageTip.set(0,.036,.30));
  forageHoles.contact(d.id,forageTip,sim.time,dt,d.state==='forage'&&d.speed<.06&&d.peck>.65);
  // 1. Landing i vandet (plask)
  if(d.waterEntries>seenWaterEntries[i]){
    environment.ripple(d.x,d.z,1.6);
    environment.splash(d.x,POND.waterY+.018,d.z,28,1.5,.45,{upwardBias:1.1});
  }
  seenWaterEntries[i]=d.waterEntries;

  // 2. Svømning og padling
  if(d.state==='swim'&&Math.random()<dt*5){
    const paddleOffset = (Math.random() < 0.5 ? -1 : 1) * 0.12;
    environment.ripple(d.x - Math.sin(d.heading)*0.15 + Math.cos(d.heading)*paddleOffset, d.z - Math.cos(d.heading)*0.15 - Math.sin(d.heading)*paddleOffset, 0.45);
    if(Math.random()<0.35)environment.splash(d.x+Math.sin(d.heading)*.18,POND.waterY+.01,d.z+Math.cos(d.heading)*.18,5,.75,.28,{upwardBias:0.8});
  }

  // 3. Drikke og næbskyl
  if(d.state==='drink'&&d.speed<.03&&d.peck>.47&&Math.random()<dt*1.5){
    environment.ripple(d.x+Math.sin(d.heading)*.64,d.z+Math.cos(d.heading)*.64,.2);
    environment.splash(d.x+Math.sin(d.heading)*.64,POND.waterY+.01,d.z+Math.cos(d.heading)*.64,4,.45,.2,{upwardBias:0.7});
  }

  // 4. Udspring fra bassinet (exit hop: afsæt fra vandfladen og fine dråber der følger anden)
  const isWet = d.state !== 'swim' && d.lastSwimAt !== undefined && (sim.time - d.lastSwimAt) < 22;
  const wetness = Math.max(0, 1 - (sim.time - (d.lastSwimAt ?? -100)) / 22);

  if (d.state === 'exit') {
    if (d.jumpProgress >= 0 && d.jumpProgress < 0.20) {
      // Afsæt fra vandet ved kanten
      environment.ripple(d.x, d.z, 0.8);
      environment.splash(d.x, POND.waterY + 0.015, d.z, 14, 1.2, 0.35, { vx: d.vx * 0.7, vz: d.vz * 0.7, upwardBias: 0.8 });
    } else if (d.jumpProgress >= 0.20 && d.jumpProgress < 0.90 && Math.random() < dt * 14) {
      // Fine dråber der drypper fra de våde svømmefødder under luftsprunget
      environment.splash(d.x, d.y + 0.03, d.z, 3, 0.5, 0.2, { vx: d.vx * 0.85, vz: d.vz * 0.85, upwardBias: 0.15, life: 0.25 });
    }
  }

  // 5. Landing på bredden (små stænk ved fødderne)
  if (d.landing > 0.35 && isWet && Math.random() < dt * 6) {
    environment.splash(d.x, d.y + 0.015, d.z, 6, 0.7, 0.35, { upwardBias: 0.3, life: 0.22 });
  }

  // 6. Kraftigt sprøjt når anden basker med vingerne (wingFlap)
  if (d.gesture?.kind === 'wingFlap' && isWet && d.gesture.progress > 0.08 && d.gesture.progress < 0.92) {
    const sinH = Math.sin(d.heading);
    const cosH = Math.cos(d.heading);
    // Vingeslag sker ved 5 Hz (faseberegning matcher duck-gestures)
    const strokePhase = Math.sin(d.gesture.progress * 3.8 * 5 * Math.PI * 2);
    if (strokePhase > 0.25 && Math.random() < dt * 32) {
      // Venstre vingespids slynger vand ud til venstre
      const leftWingX = d.x - cosH * 0.28 + sinH * 0.06;
      const leftWingZ = d.z + sinH * 0.28 + cosH * 0.06;
      environment.splash(leftWingX, d.y + 0.30, leftWingZ, 12, 1.9 * wetness, 0.55, {
        directionAngle: d.heading - Math.PI * 0.55,
        arcWidth: Math.PI * 0.75,
        upwardBias: 0.45,
        vx: d.vx, vz: d.vz,
        life: 0.30,
      });

      // Højre vingespids slynger vand ud til højre
      const rightWingX = d.x + cosH * 0.28 + sinH * 0.06;
      const rightWingZ = d.z - sinH * 0.28 + cosH * 0.06;
      environment.splash(rightWingX, d.y + 0.30, rightWingZ, 12, 1.9 * wetness, 0.55, {
        directionAngle: d.heading + Math.PI * 0.55,
        arcWidth: Math.PI * 0.75,
        upwardBias: 0.45,
        vx: d.vx, vz: d.vz,
        life: 0.30,
      });

      // Dråber fra bryst/krop
      if (Math.random() < 0.4) {
        environment.splash(d.x + sinH * 0.10, d.y + 0.28, d.z + cosH * 0.10, 6, 1.2 * wetness, 0.4, {
          directionAngle: d.heading,
          arcWidth: Math.PI * 0.5,
          upwardBias: 0.5,
          life: 0.25,
        });
      }
    }
  }

  // 7. Haleryst (tailWag)
  if (d.gesture?.kind === 'tailWag' && isWet && Math.random() < dt * 8) {
    const sinH = Math.sin(d.heading);
    const cosH = Math.cos(d.heading);
    const tailX = d.x - sinH * 0.22;
    const tailZ = d.z - cosH * 0.22;
    environment.splash(tailX, d.y + 0.16, tailZ, 7, 0.95 * wetness, 0.45, {
      directionAngle: d.heading + Math.PI,
      arcWidth: Math.PI * 0.8,
      upwardBias: 0.35,
      vx: d.vx, vz: d.vz,
      life: 0.24,
    });
  }
 }
 environment.updateContactShadows(sim.ducks,gardenGroundHeight);
 environment.updateFootprints(sim.ducks, dt, duckModels);
 const liveIds=new Set<string>();
 for(const f of sim.foods){
  if(f.eaten&&!f.carriedBy)continue;liveIds.add(f.id);let mesh=foods.get(f.id);
  if(!mesh){mesh=new THREE.Mesh(pastaGeometry,pastaMaterial);mesh.castShadow=true;foods.set(f.id,mesh);foodRotations.set(f.id,Math.random()*Math.PI*2);scene.add(mesh)}
  const t=Math.min(f.age/.65,1),angle=foodRotations.get(f.id)||0;
  const y=t<1?.045+(1-t)*2.2+Math.sin(t*Math.PI)*1.2:.045;
  mesh.position.set(f.x+(1-t)*.6,y,f.z+(1-t)*1.4);
  mesh.rotation.set(Math.PI/2+(1-t)*4,angle,(1-t)*3);
  if(f.carriedBy){
   const index=sim.ducks.findIndex(d=>d.id===f.carriedBy);
   if(index>=0){const head=duckModels[index].group.getObjectByName('duck-head')!;
    head.updateWorldMatrix(true,false);head.localToWorld(mesh.position.set(0,.02,.29));
    head.getWorldQuaternion(mesh.quaternion);
    mesh.rotateZ(Math.PI/2+Math.sin(sim.time*11)*.12);
   }
  }
 }
 for(const [id,mesh] of foods)if(!liveIds.has(id)){scene.remove(mesh);foods.delete(id);foodRotations.delete(id)}
 if (preferences.dof !== false) {
  let targetFocusDist = camera.position.distanceTo(cameraTarget);
  if (focusedDuckId) {
   const fd = sim.ducks.find(d => d.id === focusedDuckId);
   if (fd) targetFocusDist = Math.hypot(camera.position.x - fd.x, camera.position.y - (fd.y + 0.35), camera.position.z - fd.z);
  } else if (sim.ducks.length > 0) {
   let sumWeight = 0;
   let weightedDist = 0;
   for (const d of sim.ducks) {
    const dist = Math.hypot(camera.position.x - d.x, camera.position.y - (d.y + 0.35), camera.position.z - d.z);
    const w = 1 / Math.max(1.2, dist * dist);
    weightedDist += dist * w;
    sumWeight += w;
   }
   if (sumWeight > 0) targetFocusDist = weightedDist / sumWeight;
  }
  currentFocusDistance = THREE.MathUtils.lerp(currentFocusDistance, targetFocusDist, 1 - Math.exp(-dt * 6));
  dof.render(scene, camera, currentFocusDistance);
 } else {
  renderer.render(scene,camera);
 }
 frameCount++;
 if (now - lastFpsTime >= 500) {
  const fps = Math.round((frameCount * 1000) / (now - lastFpsTime));
  frameCount = 0;
  lastFpsTime = now;
  if (preferences.quality === 'auto' && !autoDowngraded && !isSlowDevice() && sim.time > 4) {
   if (fps < 19) {
    lowFpsStreak++;
    if (lowFpsStreak >= 4) {
     autoDowngraded = true;
     applyQuality();
    }
   } else {
    lowFpsStreak = 0;
   }
  }
  if (preferences.showFps && fpsVal) {
   fpsVal.textContent = String(fps);
   if (fpsCounter) {
    const target = 30;
    fpsCounter.classList.toggle('fps-low', fps < target * 0.8 && fps >= target * 0.55);
    fpsCounter.classList.toggle('fps-bad', fps < target * 0.55);
   }
  }
 }
 if(!crtReady){crtReady=true;if(preferences.music)$('tv-start').hidden=false;else startCrt();}
}
let crtReady=false,crtStarted=false,crtCleanupTimer=0;
function startCrt(){
 if(crtStarted||!crtReady)return;
 crtStarted=true;$('tv-start').hidden=true;
 const duration=matchMedia('(prefers-reduced-motion:reduce)').matches ? .4 : 4.8;
 music.beginBoot(duration);
 $('app').classList.add('crt-on');crtCleanupTimer=window.setTimeout(finishCrt,(duration+1)*1000);
}
$('tv-start').addEventListener('click',startCrt);
function finishCrt(){
 window.clearTimeout(crtCleanupTimer);
 music.finishBoot();
 $('app').classList.remove('crt-boot','crt-on');loading.remove();
}
canvas.addEventListener('animationend',event=>{if(event.animationName==='crt-picture'||event.animationName==='crt-reduced')finishCrt();});
renderer.setAnimationLoop(frame);
document.addEventListener('visibilitychange',()=>{last=performance.now();if(document.hidden){cameraKeys.clear();}});
// Read-only diagnostics for repeatable browser tests, not part of the visible UI.
Object.assign(window,{__andeTV:{sim,scene,camera,renderer,environment,triggerHelicopter:()=>environment.triggerHelicopter(),project:(x:number,z:number)=>{const p=new THREE.Vector3(x,0,z).project(camera);return {x:(p.x+1)*innerWidth/2,y:(1-p.y)*innerHeight/2}}}});

