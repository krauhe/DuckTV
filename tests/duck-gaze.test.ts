import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, Quaternion } from 'three';
import { DuckGaze } from '../src/duck-gaze';
import { createDuck } from '../src/duck-model';

const viewer={x:2,z:5};
const bird={x:0,z:0,heading:0,angularVelocity:0,speed:.35};

test('a fixation stays in garden coordinates until attention changes or a turn starts',()=>{
  const gaze=new DuckGaze(2);
  const a=gaze.update(.025,bird,0,false,viewer,[],false);
  const turning={...bird,heading:.08,angularVelocity:.3};
  const b=gaze.update(.025,turning,.08,false,viewer,[],false);
  assert.ok(Math.abs(a-b-.08)<1e-6);
  assert.ok(gaze.update(.025,turning,1.3,false,viewer,[],false)>.65);
  assert.ok(gaze.update(.025,turning,1.3,true,viewer,[],false)<=.72);
  assert.ok(Math.abs(gaze.update(.025,turning,1.3,false,viewer,[],true)+.08-Math.atan2(2,5))<1e-6);
});

test('swimmers pause, change interests at distinct times and never need a fixed scan cycle',()=>{
  const changes=(index:number)=>{
    const gaze=new DuckGaze(index),frames:number[]=[];
    let last=0;
    for(let i=0;i<600;i++){
      const look=gaze.update(1/30,bird,0,true,viewer,[],false);
      if(look!==last)frames.push(i);
      assert.ok(Math.abs(look)<=.68);
      last=look;
    }
    return frames;
  };
  const first=changes(0);
  assert.ok(first.length>5 && first.length<40);
  assert.ok(new Set(first.slice(1).map((f,i)=>f-first[i])).size>3);
  assert.notDeepEqual(first,changes(1));
  assert.deepEqual(first,changes(0));
});

test('30 Hz walking carries a stable head forward while the collar shifts, then settles at a stop',()=>{
  const {group,animate}=createDuck('drake');
  const skull=group.getObjectByName('duck-skull')!;
  const neck=group.getObjectByName('duck-neck')!;
  let previous=new Vector3(),min=Infinity,max=-Infinity;
  let movingReach=0;
  for(let i=1;i<=180;i++){
    const speed=i<=120 ? .65 : 0;
    group.position.z+=speed/30;
    animate({speed,time:i/30,state:speed?'wander':'rest',upright:1,peck:0,look:0,headTilt:0,displayDip:0});
    const p=skull.getWorldPosition(new Vector3());
    if(i>50 && i<=120){
      assert.ok(Math.abs(p.z-previous.z-.65/30)<.001,'no step-wise head arrests or thrusts');
      const x=neck.getWorldPosition(new Vector3()).x;
      min=Math.min(min,x);max=Math.max(max,x);
      movingReach=p.z-group.position.z;
    }
    if(i>120)assert.ok(p.distanceTo(previous)<.014);
    previous=p;
  }
  assert.ok(max-min>.02 && max-min<.065);
  assert.ok(movingReach-(previous.z-group.position.z)>.012,'head settles back over the feet');
});

test('an abrupt change of interest at the rear does not snap the bill across the body',()=>{
  const {group,animate}=createDuck('pied');
  const head=group.getObjectByName('duck-head')!;
  let last=new Quaternion();
  for(let i=1;i<=120;i++){
    animate({time:i/30,state:'swim',speed:.26,look:i<60?-1.1:1.1,lookDown:i<60?.12:-.05,
      peck:0,upright:0,headTilt:0,displayDip:0});
    const q=head.getWorldQuaternion(new Quaternion());
    if(i>=60)assert.ok(q.angleTo(last)<.15);
    last=q;
  }
  assert.ok(new Vector3(0,0,1).applyQuaternion(last).x>.7);
});
