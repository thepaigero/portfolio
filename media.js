/* Procedural preview media. No external assets. Real work videos can replace the TV canvas.
   initSceneMedia({windowCanvas,tvCanvas,motionQuery,onChannelChange}) returns
   {setSeason,cycleChannel,togglePower,setPower,toggleMotion,destroy,getState}. */
window.initSceneMedia = function initSceneMedia(options) {
  const {windowCanvas, tvCanvas, onChannelChange} = options;
  const motionQuery = options.motionQuery || window.matchMedia('(prefers-reduced-motion: reduce)');
  const wc = windowCanvas.getContext('2d'), tc = tvCanvas?.getContext('2d');
  const W = 984, H = 810, TW = 372, TH = 320;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  windowCanvas.width = W * ratio; windowCanvas.height = H * ratio;
  if(tvCanvas){tvCanvas.width = TW; tvCanvas.height = TH;}
  wc.scale(ratio,ratio);
  const months = ['winter','winter','spring','spring','spring','summer','summer','summer','autumn','autumn','autumn','winter'];
  const state = {season: months[new Date().getMonth()], channel:0,power:true,paused:motionQuery.matches};
  const palettes = {
    autumn: {sky:['#8b9692','#c5b8a2','#d6c5a6'],distant:'#66726e',ridge:'#596b66',trees:['#795940','#8e6945','#a67a48','#5b6550','#ad7f4b'],water:'#889590',leaf:'#c59a63'},
    winter: {sky:['#8597a3','#becbd1','#dce1df'],distant:'#788e9b',ridge:'#667f8b',trees:['#556b6e','#738281','#576e6b','#87958f'],water:'#9bafb4',leaf:'#eff3f0'},
    spring: {sky:['#91aaa9','#ccd5c6','#e2d9bd'],distant:'#7d9c91',ridge:'#66887a',trees:['#68825c','#8a9b65','#9aab79','#5e7d5f','#b8ad98'],water:'#94aaa0',leaf:'#ddd0bd'},
    summer: {sky:['#849f9f','#c0cec1','#d2ccb0'],distant:'#739086',ridge:'#52786a',trees:['#506d47','#637f4a','#7c8c54','#446c50','#87945e'],water:'#819f94',leaf:'#d0c5a0'}
  };
  const plate=document.createElement('canvas');plate.width=W;plate.height=H;
  const b=plate.getContext('2d');
  const random=(seed)=>{let x=seed;return()=>{x=(x*1664525+1013904223)>>>0;return x/4294967296;};};
  const rnd=random(49122);
  const particles=Array.from({length:46},()=>({x:rnd()*W,y:rnd()*H,s:1+rnd()*3,v:8+rnd()*18,p:rnd()*6.28}));
  function ridge(context,y,color,seed,amp){
    const r=random(seed);context.fillStyle=color;context.beginPath();context.moveTo(0,H);
    for(let x=-70;x<W+80;x+=55)context.lineTo(x,y+(r()-.5)*amp);
    context.lineTo(W,H);context.closePath();context.fill();
  }
  function tree(context,x,y,height,palette,seed,alpha=1){
    const r=random(seed);context.save();context.globalAlpha=alpha;
    context.strokeStyle='#4b5145';context.lineWidth=Math.max(1,height/70);context.beginPath();context.moveTo(x,y);context.lineTo(x-2,y-height*.77);context.stroke();
    const evergreen=r()>.64;
    if(evergreen){context.fillStyle=palette[Math.floor(r()*palette.length)];context.beginPath();context.moveTo(x,y-height);for(let i=1;i<8;i++){const yy=y-height+i*height*.11;const span=i*height*.034;context.lineTo(x-span,yy);context.lineTo(x-span*.4,yy-height*.035);}context.lineTo(x-height*.25,y-height*.04);context.lineTo(x+height*.25,y-height*.04);for(let i=7;i>0;i--){const yy=y-height+i*height*.11;const span=i*height*.034;context.lineTo(x+span*.4,yy-height*.035);context.lineTo(x+span,yy);}context.closePath();context.fill();}
    else {for(let i=0;i<21;i++){let angle=r()*Math.PI*2,rad=r()*height*.22;let xx=x+Math.cos(angle)*rad,yy=y-height*.61+Math.sin(angle)*rad*1.3;context.fillStyle=palette[Math.floor(r()*palette.length)];context.beginPath();context.ellipse(xx,yy,height*(.07+r()*.1),height*(.08+r()*.1),r(),0,Math.PI*2);context.fill();}}
    context.restore();
  }
  function paintLandscape(){
    const p=palettes[state.season],r=random(24680);let g=b.createLinearGradient(0,0,0,H);p.sky.forEach((c,i)=>g.addColorStop(i/2,c));b.fillStyle=g;b.fillRect(0,0,W,H);
    let sun=b.createRadialGradient(740,155,2,740,155,300);sun.addColorStop(0,'rgba(255,241,208,.53)');sun.addColorStop(1,'rgba(255,241,208,0)');b.fillStyle=sun;b.fillRect(0,0,W,H);
    b.save();b.filter='blur(5px)';ridge(b,300,p.distant,12,85);ridge(b,355,p.ridge,42,95);b.restore();
    for(let i=0;i<100;i++)tree(b,i*11-15,490+r()*23,65+r()*100,p.trees,i+300,.48);
    g=b.createLinearGradient(0,430,0,H);g.addColorStop(0,p.water);g.addColorStop(.5,p.water);g.addColorStop(1,'#4e6663');b.fillStyle=g;b.fillRect(0,475,W,H-475);
    b.save();b.globalAlpha=.21;b.translate(0,990);b.scale(1,-1);for(let i=0;i<75;i++)tree(b,i*14-15,490,65+r()*100,p.trees,i+300,.5);b.restore();
    b.save();b.strokeStyle='rgba(216,222,205,.15)';for(let i=0;i<150;i++){let yy=490+r()*320,xx=r()*W;b.lineWidth=.3+r();b.beginPath();b.moveTo(xx,yy);b.lineTo(xx+5+r()*85,yy);b.stroke();}b.restore();
    const land=state.season==='winter'?'#aeb9b0':'#555e44';b.fillStyle=land;b.beginPath();b.moveTo(0,560);b.bezierCurveTo(50,520,110,548,180,560);b.bezierCurveTo(300,600,370,632,455,640);b.bezierCurveTo(240,649,180,720,0,760);b.closePath();b.fill();
    for(let i=0;i<22;i++)tree(b,-25+r()*310,555+r()*70,110+r()*200,p.trees,650+i,.92);
    b.fillStyle=state.season==='winter'?'#c5cec5':'#4b5843';b.beginPath();b.moveTo(0,H);b.lineTo(0,737);b.bezierCurveTo(150,710,170,757,300,760);b.bezierCurveTo(460,790,580,781,670,H);b.closePath();b.fill();
    const fog=b.createLinearGradient(0,360,0,600);fog.addColorStop(0,'rgba(222,224,208,0)');fog.addColorStop(.5,'rgba(222,224,208,.34)');fog.addColorStop(1,'rgba(222,224,208,0)');b.fillStyle=fog;b.fillRect(0,360,W,240);
    // A sparse foreground branch makes the view feel close to the window.
    b.strokeStyle='rgba(44,45,36,.65)';b.lineCap='round';b.lineWidth=7;b.beginPath();b.moveTo(W+15,30);b.bezierCurveTo(850,90,860,180,773,230);b.stroke();
    for(let i=0;i<8;i++){let xx=954-i*20,yy=68+i*17;b.lineWidth=2.5;b.beginPath();b.moveTo(xx,yy);b.quadraticCurveTo(xx-30,yy-8,xx-66,yy-45);b.stroke();if(state.season!=='winter'){b.fillStyle=p.trees[i%p.trees.length];for(let j=0;j<4;j++){b.beginPath();b.ellipse(xx-18-j*12,yy-13-j*8,10,5,-.7,0,Math.PI*2);b.fill();}}}
    // Fine deterministic grain softens the digital gradients.
    b.save();b.globalAlpha=.035;for(let i=0;i<17000;i++){b.fillStyle=r()>.5?'#fff':'#111';b.fillRect(r()*W,r()*H,1,1);}b.restore();
  }
  function drawWindow(t){
    wc.clearRect(0,0,W,H);wc.drawImage(plate,0,0);
    const fogX=Math.sin(t*.025)*90;const haze=wc.createRadialGradient(490+fogX,490,20,490+fogX,490,550);haze.addColorStop(0,'rgba(229,228,208,.11)');haze.addColorStop(1,'rgba(229,228,208,0)');wc.fillStyle=haze;wc.fillRect(0,300,W,400);
    for(const f of particles){let yy=(f.y+t*f.v)%H,xx=f.x+Math.sin(t*.5+f.p)*25;wc.save();wc.translate(xx,yy);wc.rotate(t*.4+f.p);wc.fillStyle=palettes[state.season].leaf;wc.globalAlpha=state.season==='summer'?.23:.6;wc.beginPath();if(state.season==='winter')wc.arc(0,0,f.s*.65,0,Math.PI*2);else wc.ellipse(0,0,f.s*1.5,f.s*.55,0,0,Math.PI*2);wc.fill();wc.restore();}
    let shade=wc.createLinearGradient(0,0,W,H);shade.addColorStop(0,'rgba(20,35,29,.04)');shade.addColorStop(1,'rgba(20,35,29,.21)');wc.fillStyle=shade;wc.fillRect(0,0,W,H);
  }
  const names=['Motion studies','World building','Design in motion'];
  function drawTV(t){
    if(!tc)return;
    tc.fillStyle='#101615';tc.fillRect(0,0,TW,TH);
    if(!state.power){let glow=tc.createRadialGradient(TW*.5,TH*.4,0,TW*.5,TH*.4,200);glow.addColorStop(0,'#23302a');glow.addColorStop(1,'#0b0e0c');tc.fillStyle=glow;tc.fillRect(0,0,TW,TH);return;}
    if(state.channel===0){
      tc.fillStyle='#c7b99a';tc.fillRect(0,0,TW,TH);tc.save();tc.translate(TW*.5,TH*.46);tc.rotate(Math.sin(t*.3)*.16);for(let i=5;i>=0;i--){tc.strokeStyle=['#283d38','#6c7b68','#b36e48'][i%3];tc.lineWidth=13;tc.beginPath();tc.ellipse(Math.sin(t*.5+i)*7,0,28+i*16,33+i*11,t*.14+i*.13,0,Math.PI*2);tc.stroke();}tc.restore();
    }else if(state.channel===1){
      let g=tc.createLinearGradient(0,0,0,TH);g.addColorStop(0,'#c8b59a');g.addColorStop(1,'#60766c');tc.fillStyle=g;tc.fillRect(0,0,TW,TH);for(let i=0;i<4;i++){tc.fillStyle=['#8b9582','#6e8070','#4a6459','#304d43'][i];tc.beginPath();tc.moveTo(0,TH);for(let x=0;x<=TW;x+=6)tc.lineTo(x,130+i*38+Math.sin(x*.013+i+t*.035)*25+Math.cos(x*.03+i)*9);tc.lineTo(TW,TH);tc.fill();}tc.fillStyle='#dfd0ad';tc.beginPath();tc.arc(290,65,22,0,Math.PI*2);tc.fill();
    }else{
      tc.fillStyle='#d7c9a6';tc.fillRect(0,0,TW,TH);tc.save();tc.translate(TW/2,TH*.46);tc.rotate(Math.sin(t*.4)*.1);for(let i=0;i<4;i++){tc.save();tc.rotate(i*Math.PI/2+t*.13);tc.fillStyle=i%2?'#a65c3d':'#2c5148';tc.beginPath();tc.ellipse(0,-38,35,68,0,0,Math.PI*2);tc.fill();tc.restore();}tc.fillStyle='#d7c9a6';tc.beginPath();tc.arc(0,0,26,0,Math.PI*2);tc.fill();tc.restore();
    }
    tc.fillStyle='rgba(11,21,18,.76)';tc.fillRect(0,260,TW,60);tc.fillStyle='#f3ead4';tc.font='19px Georgia,serif';tc.fillText(names[state.channel],18,285);tc.font='10px Arial,sans-serif';tc.fillStyle='#c0c8b4';tc.fillText('SAMPLE VISUAL • CH 0'+(state.channel+1),19,305);
    tc.fillStyle='rgba(0,0,0,.09)';for(let y=0;y<TH;y+=4)tc.fillRect(0,y,TW,1);
    const vignette=tc.createRadialGradient(TW/2,TH/2,70,TW/2,TH/2,230);vignette.addColorStop(0,'rgba(0,0,0,0)');vignette.addColorStop(1,'rgba(0,0,0,.35)');tc.fillStyle=vignette;tc.fillRect(0,0,TW,TH);
  }
  let raf=0,elapsed=0,last=0,dead=false;
  function draw(){if(windowCanvas.style?.visibility!=='hidden')drawWindow(elapsed);drawTV(elapsed);}
  function loop(ms){raf=0;if(dead)return;if(!state.paused&&!document.hidden){elapsed+=last?Math.min((ms-last)/1000,.08):0;draw();}last=ms;if(!state.paused&&!document.hidden)raf=requestAnimationFrame(loop);}
  function schedule(){last=0;if(!state.paused&&!document.hidden&&!raf&&!dead)raf=requestAnimationFrame(loop);}
  function stop(){if(raf)cancelAnimationFrame(raf);raf=0;last=0;}
  function emit(){if(typeof onChannelChange==='function')onChannelChange(state.channel,names[state.channel],state.power);}
  function changeMotion(){state.paused=motionQuery.matches;stop();draw();schedule();}
  function visibility(){if(document.hidden)stop();else schedule();}
  document.addEventListener('visibilitychange',visibility);
  if(motionQuery.addEventListener)motionQuery.addEventListener('change',changeMotion);else motionQuery.addListener(changeMotion);
  paintLandscape();draw();schedule();emit();
  return {
    setSeason(season){if(palettes[season]){state.season=season;paintLandscape();draw();}return state.season;},
    cycleChannel(){state.channel=(state.channel+1)%names.length;state.power=true;drawTV(elapsed);emit();return state.channel;},
    togglePower(){state.power=!state.power;drawTV(elapsed);emit();return state.power;},
    setPower(value){state.power=!!value;drawTV(elapsed);emit();return state.power;},
    toggleMotion(){state.paused=!state.paused;stop();draw();schedule();return state.paused;},
    getState(){return {...state,channelName:names[state.channel]};},
    destroy(){dead=true;stop();document.removeEventListener('visibilitychange',visibility);if(motionQuery.removeEventListener)motionQuery.removeEventListener('change',changeMotion);else motionQuery.removeListener(changeMotion);}
  };
};
