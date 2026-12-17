// Behavioral geometry regressions: shelf orientation, retained depth, planted
// feet, one readable binding spine, paper fore-edges, and unmirrored artwork.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const c={window:{}};vm.createContext(c);
for(const name of ['content.js','objects.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',name),'utf8'),c);
const content=c.window.PAIGE_CONTENT,model=c.window.PAIGE_OBJECT_GEOMETRY;
const midpoint=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const inside=(p,quad,tolerance=2)=>{
 const signs=quad.map((a,i)=>{const b=quad[(i+1)%quad.length];return((b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x))/Math.hypot(b.x-a.x,b.y-a.y)});
 return signs.every(n=>n>=-tolerance)||signs.every(n=>n<=tolerance);
};
const bounds={x:0,y:0,width:2048,height:1152};
for(const item of [...content.books,...content.dvds]){
 const g=item.geometry,isBook=content.books.includes(item),kind=isBook?'book':'dvd';
 const aspect=item.artwork?.frontAspect||(isBook?1600/2200:1530/2175);
 assert(Math.abs(g.depth/g.height-aspect)<1e-9,`${item.id}: cover depth must match the supplied artwork proportions`);
 if(item.artwork?.spineAspect)assert(Math.abs(g.width/g.height-item.artwork.spineAspect)<1e-9,`${item.id}: spine thickness must match the supplied artwork proportions`);
 const rest=model.vertices(g,0),frontTop=midpoint(rest[0],rest[1]),rearTop=midpoint(rest[4],rest[5]);
 assert((rearTop.x-frontTop.x)*(isBook?1:-1)>30,
  `${item.id}: book depth must run toward the window; DVD depth must recede left`);
 for(const hover of [0,.25,.5,.75,1]){
  const p=model.vertices(g,hover);
  assert(p.every(v=>Number.isFinite(v.x)&&Number.isFinite(v.y)));
  const box=model.objectBounds(g,hover,0);
  assert(box.width>10 && box.height>150);

  // A tilt may change orientation, but it must not withdraw the complete
  // object from its row or lift its front foot off its supporting surface.
  const foot=model.vertex(g,0,0,0,hover),restFoot=model.vertex(g,0,0,0,0);
  assert(distance(foot,restFoot)<1,`${item.id}: hover must keep the front foot planted`);
  const rear=model.vertex(g,0,0,g.depth,hover);
  assert(rear.z-(g.z||0)>.9*g.depth,`${item.id}: at least 90% of the depth must remain in the row`);
  assert(rear.z-(g.z||0)<1.1*g.depth,`${item.id}: hover must not push the case out behind its neighbors`);

  const svg=model.bookSvg(item,kind,g,hover,bounds);
  assert(!/NaN|Infinity/.test(svg));
  assert.equal((svg.match(/<text\b/g)||[]).length,item.spine?0:1,`${item.id}: custom spine artwork replaces the placeholder title`);
  assert.equal(svg.includes('class="book-fore-edge"'),isBook,`${item.id}: book paper is distinct from a DVD case edge`);
  if(!isBook)assert(!svg.includes('class="book-page-top"'),`${item.id}: DVD cases must not receive book-page styling`);

  // Confirm the single title's transformed anchor lies on the front spine,
  // rather than adding readable binding art to the window-facing edge.
  if(!item.spine){
   const title=svg.match(/<g transform="matrix\(([^)]+)\)">[\s\S]*?<text x="([\d.]+)" y="([\d.]+)"/);
   assert(title,`${item.id}: readable front-spine title is present`);
   const [a,b,cc,d,e,f]=title[1].trim().split(/\s+/).map(Number),x=Number(title[2]),y=Number(title[3]);
   assert(inside({x:a*x+cc*y+e,y:b*x+d*y+f},[p[0],p[1],p[2],p[3]]),`${item.id}: the title stays on the front spine`);
  }
 }
 const hover=model.vertices(g,1),hoverTop=midpoint(hover[0],hover[1]),topMovement=hoverTop.x-frontTop.x;
 assert(topMovement*(isBook?-1:1)>1,`${item.id}: DVD and desk-book inspection leans must move in opposite directions`);
 assert(Math.abs(topMovement)<Math.abs(rest[1].x-rest[0].x)*.8,`${item.id}: inspection must remain a partial lean within the row`);

 const svg=model.bookSvg({...item,cover:'data:image/svg+xml,%3Csvg/%3E',spine:'data:image/svg+xml,%3Csvg/%3E'},kind,g,1,bounds);
 assert(!/NaN|Infinity/.test(svg));
 assert.equal((svg.match(/<clipPath /g)||[]).length,112,'Both artwork surfaces must be mapped over the 3D faces');
 for(const face of ['cover','spine']){
  const match=svg.match(new RegExp(`<use href="#object-${item.id}-${face}-image" transform="matrix\\(([^)]+)\\)"`));
  assert(match,`${item.id}: ${face} artwork is mapped`);
  const [a,b,cc,d]=match[1].trim().split(/\s+/).map(Number);
  assert(a>0&&d>0&&a*d-b*cc>0,`${item.id}: ${face} art must stay upright and unmirrored`);
 }
}
// The supplied full wrap has two equal 921px covers and a 206px spine.
// Checking those measured dimensions catches accidental template-ratio crops.
const finished=content.books.find(item=>item.id==='illustrative-works');
assert(finished?.artwork,'The illustration book uses the finished artwork metadata');
assert.equal(finished.artwork.frontWidth,921);
assert.equal(finished.artwork.spineWidth,206);
assert.equal(finished.artwork.height,1309);
assert.equal(finished.artwork.frontWidth*2+finished.artwork.spineWidth,2048);
assert(Math.abs(finished.artwork.frontAspect-921/1309)<1e-12);
assert(Math.abs(finished.artwork.spineAspect-206/1309)<1e-12);
for(const face of ['cover','spine','back'])assert.equal(typeof finished[face],'string',`The original ${face} panel is connected`);
for(const hover of [0,1]){
 const svg=model.bookSvg(finished,'book',finished.geometry,hover,bounds);
 for(const face of ['cover','spine']){
  assert.equal(svg.split(`<image id="object-${finished.id}-${face}-image"`).length-1,1,`The finished ${face} texture is defined once per pose`);
  assert(svg.includes(finished[face]),`The finished ${face} uses its actual exported artwork`);
 }
 assert.equal((svg.match(/<text\b/g)||[]).length,0,'Finished spine art must not receive an extra placeholder title');
}
const last=content.books.find(b=>b.id==='typography-editorial'),p=model.vertices(last.geometry,0);
assert((p[0].x+p[1].x)/2<(p[2].x+p[3].x)/2,'The last book leans back toward its neighbors');
assert.equal(content.decorativeBooks.length,0);
assert.equal(content.books.length,11);
const row=[...content.books].sort((a,b)=>a.geometry.x-b.geometry.x);
assert.equal(row.at(-1).id,'typography-editorial');
for(let i=1;i<row.length;i++){
 const a=row[i-1].geometry,b=row[i].geometry;
 if(i===row.length-1){
  const top=model.vertex(b,-b.width/2,-b.height,0,0);
  const neighbor=model.vertex(a,a.width/2,top.y-a.y,0,0);
  assert(Math.abs(top.x-neighbor.x)<3,'Leaning book touches its neighbor near the top without intersecting');
  assert(b.lean===-12,'Last book has a pronounced resting lean');
 }else assert(Math.abs((b.x-b.width/2)-(a.x+a.width/2)-.8)<1e-8,'Books retain only the original narrow seam');
}
const shelf=[...content.dvds,...content.decorativeDvds].sort((a,b)=>a.geometry.x-b.geometry.x);
assert.equal(shelf.length,12,'The shelf keeps three interactive cases and nine matching filler cases');
for(const item of shelf){
 for(const dimension of ['width','height','depth'])assert.equal(item.geometry[dimension],shelf[0].geometry[dimension],`${item.id}: every DVD case must have the same ${dimension}`);
}
for(let i=1;i<shelf.length;i++)assert(shelf[i-1].geometry.order>shelf[i].geometry.order,'Left-facing DVD covers must paint from right to left behind readable spines');
console.log('PASS: opposite shelf perspective/lean, planted feet, retained depth, partial inspection, finished cover/spine proportions and textures, book paper edges, unmirrored artwork, and DVD painter order.');
