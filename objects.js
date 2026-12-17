/* Independent scene objects. Reference-matched desk/shelf perspectives, cuboid vertices and a bottom-edge
   pivot. Images map onto these same faces; the designer supplies only flat art. */
(function () {
  'use strict';
  const CAMERA = { x:1850, y:590, focal:2400 };
  const SHELF_CAMERA = { x:-1350, y:350, focal:2400 };
  const RAD = Math.PI / 180;
  const esc = v => String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const f = v => Math.round(v*100)/100;
  const pointString = points => points.map(p=>f(p.x)+','+f(p.y)).join(' ');
  const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
  const cameraFor = g => g&&g.surface==='shelf'?SHELF_CAMERA:CAMERA;
  let inputMode='pointer';
  const controllers=new Set();
  const keyboardInput=()=>inputMode==='keyboard';
  window.PAIGE_DESK_INPUT={isKeyboard:keyboardInput};
  if(typeof document!=='undefined'){
    document.addEventListener('pointerdown',()=>{inputMode='pointer';controllers.forEach(c=>c.clearKeyboardFocus());},true);
    document.addEventListener('keydown',event=>{
      if(['Tab','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))inputMode='keyboard';
    },true);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)controllers.forEach(c=>c.reset());});
    if(typeof addEventListener==='function')addEventListener('blur',()=>controllers.forEach(c=>c.reset()));
  }
  function shade(hex,factor) {
    const s=hex.replace('#','');
    return '#'+[0,2,4].map(i=>Math.round(clamp(parseInt(s.slice(i,i+2),16)*factor,0,255)).toString(16).padStart(2,'0')).join('');
  }
  function project(p,g) {
    const camera=cameraFor(g),k=camera.focal/(camera.focal+p.z);
    const x=camera.x+(p.x-camera.x)*k,y=camera.y+(p.y-camera.y)*k;
    const layout=g&&g.projection;
    const q=layout?{x:x*layout.scaleX+layout.translateX,y:y*layout.scaleY+layout.translateY}:{x,y};
    if(g&&g.deskSlope) q.y+=(q.x-g.deskSlope.anchorX)*g.deskSlope.slope;
    return q;
  }
  function vertex(g,x,y,z,hover) {
    // A small inspection tilt. There is no depth translation: the front foot
    // remains planted and most of the book stays between its neighbors.
    const shelf=g.surface==='shelf';
    const pitch=hover*(shelf?2.6:4.2)*RAD, yaw=hover*(shelf?-1.1:1.7)*RAD;
    const roll=((g.lean||0)+hover*(shelf?.6:-.12))*RAD;
    let yy=y*Math.cos(pitch)-z*Math.sin(pitch);
    let zz=y*Math.sin(pitch)+z*Math.cos(pitch);
    let xx=x*Math.cos(yaw)+zz*Math.sin(yaw);
    zz=-x*Math.sin(yaw)+zz*Math.cos(yaw);
    const xr=xx*Math.cos(roll)-yy*Math.sin(roll);
    yy=xx*Math.sin(roll)+yy*Math.cos(roll);
    // The lowest front corner stays on the desk even for a resting lean.
    const footCorrection=Math.abs(g.width*.5*Math.sin(roll));
    return {x:g.x+xr,y:g.y+yy-footCorrection,z:(g.z||0)+zz};
  }
  function vertices(g,hover) {
    const w=g.width/2,h=g.height,d=g.depth;
    return [[-w,-h,0],[w,-h,0],[w,0,0],[-w,0,0],[-w,-h,d],[w,-h,d],[w,0,d],[-w,0,d]].map(v=>project(vertex(g,...v,hover),g));
  }
  function faceMatrix(p0,p1,p3,w,h) {
    return `matrix(${f((p1.x-p0.x)/w)} ${f((p1.y-p0.y)/w)} ${f((p3.x-p0.x)/h)} ${f((p3.y-p0.y)/h)} ${f(p0.x)} ${f(p0.y)})`;
  }
  // Bilinear tessellation maps images onto projected planes without a dependency.
  // Vertices themselves are projected in 3D so artwork follows every pose.
  function mappedImage(id,src,g,hover,face) {
    const cols=4,rows=7;
    const uv=(u,v)=> face==='spine'
      ? project(vertex(g,-g.width/2+u*g.width,-g.height+v*g.height,0,hover),g)
      : g.surface==='shelf'
        ? project(vertex(g,-g.width/2,-g.height+v*g.height,(1-u)*g.depth,hover),g)
        : project(vertex(g,g.width/2,-g.height+v*g.height,u*g.depth,hover),g);
    let defs=`<image id="${id}-image" width="1" height="1" preserveAspectRatio="none" href="${esc(src)}"/>`,pieces='';
    let count=0;
    function triangle(a,b,c) {
      const pa=uv(...a),pb=uv(...b),pc=uv(...c),den=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]);
      const aa=((pb.x-pa.x)*(c[1]-a[1])-(pc.x-pa.x)*(b[1]-a[1]))/den;
      const cc=((pc.x-pa.x)*(b[0]-a[0])-(pb.x-pa.x)*(c[0]-a[0]))/den;
      const bb=((pb.y-pa.y)*(c[1]-a[1])-(pc.y-pa.y)*(b[1]-a[1]))/den;
      const dd=((pc.y-pa.y)*(b[0]-a[0])-(pb.y-pa.y)*(c[0]-a[0]))/den;
      const ee=pa.x-aa*a[0]-cc*a[1],ff=pa.y-bb*a[0]-dd*a[1],clip=id+'-tri-'+count++;
      defs+=`<clipPath id="${clip}" clipPathUnits="userSpaceOnUse"><polygon points="${pointString([pa,pb,pc])}"/></clipPath>`;
      pieces+=`<g clip-path="url(#${clip})"><use href="#${id}-image" transform="matrix(${aa} ${bb} ${cc} ${dd} ${ee} ${ff})"/></g>`;
    }
    for(let y=0;y<rows;y++)for(let x=0;x<cols;x++) {
      const a=[x/cols,y/rows],b=[(x+1)/cols,y/rows],c=[(x+1)/cols,(y+1)/rows],d=[x/cols,(y+1)/rows];
      triangle(a,b,c);triangle(a,c,d);
    }
    return {defs,markup:pieces};
  }
  function bookSvg(item,kind,g,hover,bounds) {
    const p=vertices(g,hover),id='object-'+item.id,color=item.color||'#35444a',accent=item.accent||'#dccca3';
    const isDvd=kind==='dvd',camera=cameraFor(g);
    const a=vertex(g,-g.width/2,-g.height,0,hover),b=vertex(g,g.width/2,-g.height,0,hover),c=vertex(g,-g.width/2,-g.height,g.depth,hover);
    const ab={x:b.x-a.x,y:b.y-a.y,z:b.z-a.z},ac={x:c.x-a.x,y:c.y-a.y,z:c.z-a.z};
    const normal={x:ab.y*ac.z-ab.z*ac.y,y:ab.z*ac.x-ab.x*ac.z,z:ab.x*ac.y-ab.y*ac.x};
    const topVisible=normal.x*(camera.x-a.x)+normal.y*(camera.y-a.y)+normal.z*(-camera.focal-a.z)>0;
    const cover=isDvd?[p[4],p[0],p[3],p[7]]:[p[1],p[5],p[6],p[2]],spine=[p[0],p[1],p[2],p[3]];
    const ground=[[-g.width/2,0,0],[g.width/2,0,0],[g.width/2,0,g.depth],[-g.width/2,0,g.depth]].map(v=>project({x:g.x+v[0],y:g.y+1,z:v[2]+(g.z||0)},g));
    const shelfCover=isDvd && item.back ? item.back : item.cover;
    const texCover=shelfCover?mappedImage(id+'-cover',shelfCover,g,hover,'cover'):null;
    const texSpine=item.spine?mappedImage(id+'-spine',item.spine,g,hover,'spine'):null;
    const inset=(u,v)=>isDvd
      ?project(vertex(g,-g.width/2-.04,-g.height+v*g.height,(1-u)*g.depth,hover),g)
      :project(vertex(g,g.width/2+.04,-g.height+v*g.height,u*g.depth,hover),g);
    const border=[inset(.07,.055),inset(.93,.055),inset(.93,.945),inset(.07,.945)];
    const faceTransform=faceMatrix(p[0],p[1],p[3],g.width,g.height);
    const label=item.title||'';
    const fontSize=isDvd?7.1:Math.min(9.6,g.height/(label.length*.59+9));
    const paperPoint=(x,y,z)=>project(vertex(g,x,y,z,hover),g);
    const pageTop=[paperPoint(-g.width/2+1.8,-g.height+.4,4),paperPoint(-g.width/2+1.8,-g.height+.4,g.depth-2.4),paperPoint(g.width/2-1.8,-g.height+.4,g.depth-2.4),paperPoint(g.width/2-1.8,-g.height+.4,4)];
    const pageLines=Array.from({length:isDvd?0:14},(_,i)=>{
      const x=-g.width/2+2.5+(i+1)*(g.width-5)/15;
      return [paperPoint(x,-g.height+.3,4),paperPoint(x,-g.height+.3,g.depth-2.5)];
    });
    // A light fore-edge bevel under the cover overhang marks the window end as
    // paper. It carries no title, binding bands, or duplicate spine decoration.
    // Finished front-cover artwork keeps its whole printed face. The paper
    // profile sits just beyond that edge instead of painting over its border.
    const edgeStart=item.cover?1:.944,edgeEnd=item.cover?1.009:1;
    const foreEdge=[inset(edgeStart,.018),inset(edgeEnd,.018),inset(edgeEnd,.985),inset(edgeStart,.985)];
    const edgeRules=Array.from({length:isDvd?0:62},(_,i)=>{const v=.023+i*.0153;return[inset(edgeStart,v),inset(edgeEnd,v)];});
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}" width="100%" height="100%" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="${id}-spine"><stop stop-color="${shade(color,.45)}"/><stop offset=".18" stop-color="${shade(color,.89)}"/><stop offset=".56" stop-color="${shade(color,1.17)}"/><stop offset=".9" stop-color="${shade(color,.98)}"/><stop offset="1" stop-color="${shade(color,.54)}"/></linearGradient>
        <linearGradient id="${id}-cover" x1="0" y1="0" x2="1" y2=".3"><stop stop-color="${shade(color,.60)}"/><stop offset=".6" stop-color="${shade(color,.90)}"/><stop offset="1" stop-color="${shade(color,1.12)}"/></linearGradient>
        <pattern id="${id}-cloth" patternUnits="userSpaceOnUse" width="3.4" height="3.4"><path d="M0 0H3.4M0 1.7H3.4M0 0V3.4M1.7 0V3.4" stroke="#edd8b4" stroke-width=".24" opacity=".11"/></pattern>
        <filter id="${id}-shadow" x="-40%" y="-100%" width="180%" height="300%"><feGaussianBlur stdDeviation="${3.2+hover*.25}"/></filter>
        ${texCover?texCover.defs:''}${texSpine?texSpine.defs:''}
      </defs>
      <polygon points="${pointString(ground)}" fill="#160c07" opacity="${.36-hover*.07}" filter="url(#${id}-shadow)"/>
      <polygon points="${pointString(cover)}" fill="url(#${id}-cover)" stroke="${shade(color,.36)}" stroke-width="1.3" stroke-linejoin="round"/>
      ${texCover?texCover.markup:`<polygon points="${pointString(cover)}" fill="url(#${id}-cloth)"/>${isDvd?`<polygon points="${pointString(border)}" fill="none" stroke="${accent}" stroke-opacity=".14" stroke-width=".5"/>`:''}`}
      <polygon points="${pointString(cover)}" fill="#2c180b" opacity=".09"/>
      ${!isDvd?`<polygon class="book-fore-edge" points="${pointString(foreEdge)}" fill="#ddd1b5"/>${edgeRules.map(line=>`<path d="M${f(line[0].x)} ${f(line[0].y)}L${f(line[1].x)} ${f(line[1].y)}" stroke="#867963" stroke-opacity=".6" stroke-width=".36"/>`).join('')}`:''}
      ${topVisible?`<polygon class="${isDvd?'dvd-case-top':'book-page-top'}" points="${pointString(pageTop)}" fill="${isDvd?'#575652':'#ded3ba'}" stroke="${shade(color,.6)}" stroke-width=".5" stroke-linejoin="round"/>
      ${pageLines.map(line=>`<path d="M${f(line[0].x)} ${f(line[0].y)}L${f(line[1].x)} ${f(line[1].y)}" stroke="#877b63" stroke-opacity=".42" stroke-width=".42"/>`).join('')}
      <path d="M${f(p[0].x)} ${f(p[0].y)}L${f(p[4].x)} ${f(p[4].y)}M${f(p[1].x)} ${f(p[1].y)}L${f(p[5].x)} ${f(p[5].y)}" fill="none" stroke="${shade(color,1.35)}" stroke-width="2.1"/>`:''}
      <polygon points="${pointString(spine)}" fill="url(#${id}-spine)" stroke="${shade(color,.49)}" stroke-width=".8" stroke-linejoin="round"/>
      ${texSpine?texSpine.markup:`<polygon points="${pointString(spine)}" fill="url(#${id}-cloth)"/>`}
      <g transform="${faceTransform}">
        <path d="M2 3V${g.height-2}M${g.width-2} 3V${g.height-2}" stroke="#fff" stroke-opacity=".11" stroke-width=".65"/>
        ${label&&!item.spine?`<g fill="${accent}" opacity=".94"><path d="M4 17H${g.width-4}M4 20H${g.width-4}M4 ${g.height-23}H${g.width-4}M4 ${g.height-20}H${g.width-4}" fill="none" stroke="${accent}" stroke-opacity=".65" stroke-width=".6"/><text x="${g.width/2}" y="${g.height*.48}" text-anchor="middle" dominant-baseline="middle" transform="rotate(-90 ${g.width/2} ${g.height*.48})" font-family="Georgia,serif" font-size="${fontSize}" letter-spacing=".65">${esc(label)}</text><circle cx="${g.width/2}" cy="${g.height-39}" r="1.4"/></g>`:''}
      </g>
      <path d="M${f(p[3].x)} ${f(p[3].y)}L${f(p[2].x)} ${f(p[2].y)}" stroke="#110a05" stroke-opacity=".65" stroke-width="1.8"/>
    </svg>`;
  }
  function objectBounds(g,hover,padding=7) {
    const p=vertices(g,hover);
    const minX=Math.min(...p.map(v=>v.x))-padding,minY=Math.min(...p.map(v=>v.y))-padding;
    return {x:minX,y:minY,width:Math.max(...p.map(v=>v.x))-minX+padding,height:Math.max(...p.map(v=>v.y))-minY+padding};
  }
  function combine(a,b){const x=Math.min(a.x,b.x),y=Math.min(a.y,b.y);return{x,y,width:Math.max(a.x+a.width,b.x+b.width)-x,height:Math.max(a.y+a.height,b.y+b.height)-y};}
  window.createDeskObject=function(item,kind,interactive=true) {
    const g=item.geometry;
    const root=document.createElement(interactive?'button':'div');
    root.className=(interactive?'scene-object ':'decorative-volume ')+kind+' solid-object';
    if(interactive)root.type='button';else root.setAttribute('aria-hidden','true');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const rest=objectBounds(g,0),frame=combine(rest,objectBounds(g,1));
    root.style.left=f(frame.x)+'px';root.style.top=f(frame.y)+'px';root.style.width=f(frame.width)+'px';root.style.height=f(frame.height)+'px';
    root.style.zIndex=String(g.order||1);
    let amount=0,target=0,raf=0,last=0,taken=false,over=false,focused=false;
    function render(){root.innerHTML=bookSvg(item,kind,g,amount,frame);}
    function tick(time){raf=0;const dt=last?Math.min((time-last)/1000,.04):1/60;last=time;amount+=(target-amount)*(1-Math.exp(-dt*13));if(Math.abs(amount-target)<.002)amount=target;render();if(amount!==target)raf=requestAnimationFrame(tick);else last=0;}
    function setHovered(value){target=value&&!taken?1:0;root.classList.toggle('is-inspected',target===1);root.style.zIndex=String(g.order||1);if(reduced.matches){amount=0;render();return;}if(!raf)raf=requestAnimationFrame(tick);}
    function reset(){over=false;focused=false;amount=0;target=0;last=0;if(raf)cancelAnimationFrame(raf);raf=0;root.classList.remove('is-inspected');render();}
    if(interactive){
      root.addEventListener('pointerenter',e=>{if(e.pointerType==='touch')return;over=true;setHovered(true);});
      root.addEventListener('pointerleave',()=>{over=false;setHovered(focused);});
      root.addEventListener('pointercancel',()=>{over=false;setHovered(focused);});
      root.addEventListener('focus',()=>{focused=keyboardInput();setHovered(over||focused);});
      root.addEventListener('blur',()=>{focused=false;setHovered(over);});
    }
    function screenRect(bounds){
      const s=document.getElementById('scene').getBoundingClientRect(),k=s.width/2048;
      return{x:s.x+bounds.x*k,y:s.y+bounds.y*k,left:s.x+bounds.x*k,top:s.y+bounds.y*k,width:bounds.width*k,height:bounds.height*k};
    }
    const api={element:root,refresh:render,setHovered,
      reset,
      clearKeyboardFocus(){focused=false;setHovered(over);},
      setTaken(value){taken=value;root.classList.toggle('is-taken',value);reset();},
      getVisualRect(){return screenRect(objectBounds(g,amount,0));},
      getRestingRect(){return screenRect(objectBounds(g,0,0));},
      destroy(){if(raf)cancelAnimationFrame(raf);controllers.delete(api);}
    };
    root._deskObject=api;if(interactive)controllers.add(api);render();return api;
  };
  window.PAIGE_OBJECT_GEOMETRY={camera:CAMERA,shelfCamera:SHELF_CAMERA,cameraFor,vertices,vertex,project,bookSvg,objectBounds};
})();
