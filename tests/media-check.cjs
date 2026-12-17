// Exercise the media API with a canvas test double (no browser required).
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
let drawCalls=0,scheduled=0;
const gradient={addColorStop(){}};
const ctx=new Proxy({},{get(o,k){if(k==='createLinearGradient'||k==='createRadialGradient')return()=>gradient;return()=>{drawCalls++}},set(){return true}});
const canvas=()=>({getContext:()=>ctx,width:0,height:0});
let onChange=0;
const mq={matches:true,addEventListener(){},removeEventListener(){}};
const document={hidden:false,createElement:()=>canvas(),addEventListener(){},removeEventListener(){}};
const scope={window:{devicePixelRatio:3},document,Date,requestAnimationFrame(){scheduled++;return scheduled},cancelAnimationFrame(){}};
vm.createContext(scope);vm.runInContext(fs.readFileSync(path.join(__dirname,'../media.js'),'utf8'),scope);
const wc=canvas(),tv=canvas();
const media=scope.window.initSceneMedia({windowCanvas:wc,tvCanvas:tv,motionQuery:mq,onChannelChange(){onChange++}});
assert.equal(wc.width,1968);assert.equal(media.getState().paused,true);assert.equal(scheduled,0);
for(const season of ['autumn','winter','spring','summer']){media.setSeason(season);assert.equal(media.getState().season,season)}
media.cycleChannel();assert.equal(media.getState().channel,1);media.cycleChannel();media.cycleChannel();assert.equal(media.getState().channel,0);
media.togglePower();assert.equal(media.getState().power,false);media.setPower(true);assert.equal(media.getState().power,true);
media.toggleMotion();assert.equal(media.getState().paused,false);assert.equal(scheduled,1);media.destroy();
assert(drawCalls>1000);assert(onChange>=6);
console.log('PASS: all seasons, channel cycling, TV power, reduced-motion initial state, DPR cap, animation scheduling, and cleanup.');
