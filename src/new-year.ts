import * as THREE from 'three';
import type { getNewYear } from './daylight';
import { SHELTER } from './shelter';

type Celebration = ReturnType<typeof getNewYear>;
const tau = 2 * Math.PI;

/** A painted, backlit wooden sign on the front edge of the roof. */
function createSign() {
  const sign = new THREE.Group();
  sign.name = 'new-year-sign';
  sign.position.set((SHELTER.minX + SHELTER.maxX) / 2, 1.75, SHELTER.front);
  const wood = new THREE.MeshStandardMaterial({color: 0x17483d, roughness: .8});
  sign.add(new THREE.Mesh(new THREE.BoxGeometry(1.76, .46, .065), wood));

  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.74, .44),
      new THREE.MeshBasicMaterial({map: texture, toneMapped: false}));
    face.position.z = .034;
    sign.add(face);
    const paint = (year: number) => {
      ctx.fillStyle = '#0c3535';
      ctx.fillRect(0, 0, 1024, 256);
      ctx.strokeStyle = '#efbd64';
      ctx.lineWidth = 7;
      ctx.strokeRect(7, 7, 1010, 242);
      ctx.lineWidth = 3;
      ctx.strokeRect(20, 20, 984, 216);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe6a1';
      ctx.font = 'bold 222px Georgia, serif';
      ctx.fillText(String(year), 512, 184, 570);
      for (const x of [126, 898]) {
        ctx.lineWidth = 6;
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const a = i * tau / 16, r = i % 2 ? 49 : 68;
          ctx.moveTo(x + 18*Math.cos(a), 128 + 18*Math.sin(a));
          ctx.lineTo(x + r*Math.cos(a), 128 + r*Math.sin(a));
        }
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, 128, 10, 0, tau);
        ctx.fill();
      }
      texture.needsUpdate = true;
    };
    return {sign, paint};
  }
  return {sign, paint: () => {}};
}

const sites = 8, maxRays = 48, maxTrail = 7;
const palette = [0xffb443, 0x54c5ff, 0xff7562, 0xffd973, 0x52f6d2].map(c => new THREE.Color(c));
const gold = new THREE.Color(0xffe6a1);

/** One transparent draw for the whole skyline. World coordinates keep the
 * sparks behind the trees even while the viewer turns or follows a duck. */
function createFireworks() {
  const capacity = sites * maxRays * maxTrail;
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const sparks = new THREE.BufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('spark', sparks);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: {pixelRatio: {value: 1}},
    vertexShader: `
      attribute vec4 spark;
      uniform float pixelRatio;
      varying vec4 tint;
      void main() {
        tint = spark;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        gl_PointSize = (2.6 + 3.8 * spark.a) * pixelRatio;
      }`,
    fragmentShader: `
      varying vec4 tint;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        float light = 1. - smoothstep(.08, .68, r) + .21 * (1. - smoothstep(.1, 1., r));
        gl_FragColor = vec4(tint.rgb, tint.a * light);
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'new-year-fireworks';
  points.frustumCulled = false;
  points.renderOrder = -1;
  points.onBeforeRender = renderer => { material.uniforms.pixelRatio.value = renderer.getPixelRatio(); };

  let count = 0;
  function dot(x: number, y: number, z: number, color: THREE.Color, brightness: number) {
    positions.setXYZ(count, x, y, z);
    sparks.setXYZW(count++, color.r, color.g, color.b, brightness);
  }

  function draw(time: number, midnight: boolean, low: boolean, portrait: boolean) {
    count = 0;
    const rays = low ? 28 : maxRays, trail = low ? 4 : maxTrail;
    // Each site has two alternating launch times. Only the first is used
    // outside the midnight peak, so existing shells keep their trajectory.
    for (let i = 0; i < sites; i++) {
      const elapsed = time + 1.05 + (i * 2.5) % 8;
      const event = Math.floor(elapsed / 4);
      if (!midnight && event % 2) continue;
      const age = elapsed - event * 4;
      if (age >= 3.55) continue;
      const seed = i * 19 + event * 7;
      // The garden camera opens up to 100 degrees vertically in portrait.
      // Use the taller sky and keep the launch sites closer to their centres.
      const bearing = i * tau / sites + (portrait ? .055 : .19) * Math.sin(seed * 1.95 + .1);
      const x = 30 * Math.sin(bearing), z = -30 * Math.cos(bearing);
      const y = portrait ? 12 + 2.4 * Math.sin(seed * 1.8) : 6.35 + .9 * Math.sin(seed * 1.8);
      const tint = palette[seed % palette.length];
      // Rising comet, then a short trailing ember beneath the opening shell.
      for (let k = 0; k < trail * 3; k++) {
        const t = age - .016 * k;
        if (t >= 0 && t < 1) dot(x, y * t * (1.4 - .4*t), z, gold, (1 - k/(trail*3)) * .88);
      }
      if (age < 1) continue;
      const radius = (portrait ? 3.9 : 3.15) + .50 * Math.cos(seed);
      for (let j = 0; j < rays; j++) {
        // Golden-angle distribution on a sphere with a shorter inner bloom.
        const h = 1 - 2 * (j + .5) / rays, angle = j * 2.399963 + seed;
        const r = radius * (j % 4 ? 1 : .58);
        const horizontal = r * Math.sqrt(1 - h*h);
        const dx = horizontal * Math.cos(angle), dz = horizontal * Math.sin(angle);
        const life = 2.2 + .35 * Math.sin(j * 3.7 + seed);
        for (let k = 0; k < trail; k++) {
          const t = age - 1 - .034*k;
          if (t < 0 || t >= life) continue;
          const distance = 1 - Math.exp(-1.85*t);
          const light = (1 - THREE.MathUtils.smoothstep(t, .65, life)) * (1 - k/trail);
          dot(x + dx*distance + .24*t, y + h*r*distance - .85*t*t, z + dz*distance,
            j % 4 ? tint : gold, light);
        }
      }
    }
    geometry.setDrawRange(0, count);
    positions.needsUpdate = sparks.needsUpdate = true;
  }
  return {points, draw};
}

export function createNewYear(scene: THREE.Scene) {
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)');
  const portrait = typeof matchMedia === 'function' && matchMedia('(orientation: portrait)');
  let display: ReturnType<typeof createSign> | undefined;
  let show: ReturnType<typeof createFireworks> | undefined;
  let current: Celebration | undefined;
  return {
    setDate(next: Celebration) {
      if (next.year !== null && next.year !== current?.year) {
        if (!display) {
          display = createSign();
          scene.add(display.sign);
        }
        display.paint(next.year);
      }
      if (display) display.sign.visible = next.year !== null;
      current = next;
    },
    update(time: number, low: boolean) {
      if (!current?.fireworks || (reduced && reduced.matches)) {
        if (show) show.points.visible = false;
        return;
      }
      if (!show) {
        show = createFireworks();
        scene.add(show.points);
      }
      show.points.visible = true;
      show.draw(time, current.midnight, low, portrait && portrait.matches);
    },
  };
}
