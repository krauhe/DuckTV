import { Vector3 } from 'three';

const turn = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const smooth = (t: number) => t*t*(3-2*t);

/** Procedural stepping: planted feet hold a world position until the next swing. */
export class DuckGait {
  touchdown?: {position:Vector3; yaw:number};
  readonly feet = [-1, 1].map(side => ({
    side, position: new Vector3(), from: new Vector3(), target: new Vector3(),
    yaw: 0, fromYaw: 0, targetYaw: 0, progress: 1, duration: .2, height: .04, lift: 0,
  }));
  private previous = new Vector3();
  private velocity = new Vector3();
  private neutral = new Vector3();
  private initialized = false;
  private next = 0;

  update(dt: number, position: Vector3, heading: number, enabled: boolean, groundHeight?:(x:number,z:number)=>number): void {
    this.touchdown=undefined;
    const support=(p:Vector3,yaw:number)=>{
      if(!groundHeight)return position.y+.0032;
      let height=groundHeight(p.x,p.z);
      // Sample the webbed sole, not only its ankle, at the raised floor edge.
      for(const forward of [-.03,.08,.16])for(const side of [-.08,.08])
        height=Math.max(height,groundHeight(p.x+Math.sin(yaw)*forward+Math.cos(yaw)*side,p.z+Math.cos(yaw)*forward-Math.sin(yaw)*side));
      return height+.0032;
    };
    const relocated = this.initialized && position.distanceTo(this.previous) > .65;
    this.velocity.copy(position).sub(this.previous);
    this.velocity.y = 0;
    if (dt > 0) this.velocity.divideScalar(dt); else this.velocity.set(0,0,0);
    this.velocity.clampLength(0,2);
    const speed = this.velocity.length();
    const neutralFor = (side: number) => this.neutral.set(
      position.x + Math.cos(heading)*side*.0968 - Math.sin(heading)*.056,
      position.y + .0032,
      position.z - Math.sin(heading)*side*.0968 - Math.cos(heading)*.056,
    );
    if (!this.initialized || relocated || !enabled) {
      for (const foot of this.feet) {
        foot.position.copy(neutralFor(foot.side));
        if(enabled)foot.position.y=support(foot.position,heading);
        foot.yaw = heading; foot.progress = 1; foot.lift = 0;
      }
      this.initialized = true;
      this.previous.copy(position);
      return;
    }
    let swinging = false;
    for (const foot of this.feet) {
      if (foot.progress >= 1) continue;
      foot.progress = Math.min(1, foot.progress + dt/foot.duration);
      // Pick the web up before swinging it through, and stop translating
      // before touchdown. The late part of a step used to skid at ground level.
      const u = smooth(Math.min(1,Math.max(0,(foot.progress-.06)/.88)));
      foot.position.lerpVectors(foot.from, foot.target, u);
      foot.lift = Math.sin(Math.PI*foot.progress)**2;
      foot.position.y += foot.lift*foot.height;
      foot.yaw = foot.fromYaw + turn(foot.targetYaw-foot.fromYaw)*u;
      if(foot.progress===1)this.touchdown=foot;
      swinging ||= foot.progress < 1;
    }
    if (!swinging) {
      // Alternate steps, including short repositioning steps during turns.
      for (const index of [this.next, 1-this.next]) {
        const foot = this.feet[index];
        // Start the first recovery early if BOTH feet are trailing on launch.
        const other = this.feet[1-index];
        const threshold = this.velocity.dot(neutralFor(other.side).sub(other.position)) > .03
          ? .068 : .074 + speed*.042;
        const offset = foot.position.distanceTo(neutralFor(foot.side));
        if (offset < threshold && Math.abs(turn(heading-foot.yaw)) < .18) continue;
        foot.from.copy(foot.position); foot.fromYaw = foot.yaw;
        // Land ahead of the hip so it passes over the planted web. Aiming
        // behind the hip at touchdown forced an immediate corrective step.
        foot.duration = Math.max(.122, .202-speed*.067);
        // A straight support leg still needs a clear raised recovery step.
        // Walking reference 2026-10-05 10.50.29, 13.20–13.30 s.
        foot.height = .060+speed*.025;
        const lead = Math.min(.105, .062 / Math.max(speed,.01));
        foot.target.copy(this.neutral).addScaledVector(this.velocity, foot.duration+lead);
        foot.target.y = support(foot.target,heading);
        foot.targetYaw = heading; foot.progress = 0;
        this.next = 1-index;
        break;
      }
    }
    for(const foot of this.feet)foot.position.y=Math.max(foot.position.y,support(foot.position,foot.yaw));
    this.previous.copy(position);
  }
}
