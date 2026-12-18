import type { Vec2 } from './types';

const clamp = (x:number, limit:number) => Math.max(-limit, Math.min(limit,x));
const wrap = (a:number) => Math.atan2(Math.sin(a),Math.cos(a));

interface Bird extends Vec2 {
  speed:number;
  heading:number;
  angularVelocity:number;
}

/** One attention span per bird. Keep a bearing in the garden, independent
 * of the body's yaw and step cycle. A separate random stream keeps the
 * choices of food, route and bathing partners reproducible. */
export class DuckGaze {
  private remaining = 0;
  private bearing = 0;
  private pitch = 0;
  private seed:number;
  lookDown = 0;

  constructor(index:number) {
    this.seed = Math.imul(index+1, 0x9e3779b9);
  }

  private sample() {
    this.seed = (Math.imul(this.seed,1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  update(dt:number, bird:Bird, headingTarget:number, swimming:boolean,
    viewer:Vec2, flock:readonly Bird[], watchViewer:boolean):number {
    const bearingTo = (p:Vec2) => Math.atan2(p.x-bird.x,p.z-bird.z);
    const moving = bird.speed > .06;
    this.remaining -= dt;
    if (this.remaining <= 0) {
      this.remaining = (moving ? .42 : .70) + this.sample() * (swimming ? 1.8 : 1.35);
      const choice = this.sample();
      let subject:Vec2|undefined;
      if (choice < .18) subject = viewer;
      else if (choice < .52) {
        let nearest = 3.2;
        for (const other of flock) {
          if (other===bird) continue;
          const distance = Math.hypot(other.x-bird.x,other.z-bird.z);
          if (distance<nearest && Math.abs(wrap(bearingTo(other)-bird.heading))<1.4) {
            nearest=distance;
            subject=other;
          }
        }
      }
      const offset = subject ? wrap(bearingTo(subject)-bird.heading)
        : (this.sample()*2-1)*(moving ? .35 : .82);
      this.bearing = bird.heading+clamp(offset,swimming ? .64 : moving ? .85 : 1.1);
      this.pitch = subject===viewer ? -.07 : subject ? .045 : this.sample()*.24-.035;
    }
    if (watchViewer) {
      this.lookDown = -.06;
      return clamp(wrap(bearingTo(viewer)-bird.heading),1.15);
    }
    let turn = wrap(headingTarget-bird.heading);
    if (Math.abs(turn)>2.8 && Math.abs(bird.angularVelocity)>.15)
      turn = Math.sign(bird.angularVelocity)*Math.abs(turn);
    // Blend in anticipation as steering builds, then release the old
    // fixation after a large turn so the bird doesn't look back at it.
    const lead = Math.min(1,Math.max(0,(Math.abs(turn)-.12)/.65));
    if (lead===1) this.bearing=headingTarget;
    const held = clamp(wrap(this.bearing-bird.heading),swimming ? .68 : 1.1);
    this.lookDown = this.pitch*(1-lead);
    return held*(1-lead) + clamp(turn*.82,swimming ? .72 : 1.04)*lead;
  }
}
