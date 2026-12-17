// Hover/focus regressions against the real scene-object controller. This uses a
// deterministic animation clock and a DOM test double; it is not a layout test.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const roots=[],frames=new Map();let nextFrame=0,clock=0,modality='pointer';
class Events {
  constructor(){this.listeners={};}
  addEventListener(type,fn){(this.listeners[type]??=[]).push(fn);}
  removeEventListener(type,fn){this.listeners[type]=(this.listeners[type]||[]).filter(f=>f!==fn);}
  dispatch(type,props={}){
    if(type==='keydown')modality='keyboard';
    if(type==='pointerdown'||type==='mousedown'||type==='touchstart')modality='pointer';
    const event={type,target:this,currentTarget:this,preventDefault(){},...props};
    for(const fn of [...(this.listeners[type]||[])])fn(event);
  }
}
class Element extends Events {
  constructor(tag){super();this.tagName=tag.toUpperCase();this.className='';this.style={setProperty(k,v){this[k]=v}};this.attributes={};this.dataset={};this._hover=false;this.isConnected=true;}
  setAttribute(k,v){this.attributes[k]=String(v);}
  getAttribute(k){return this.attributes[k]??null;}
  get classList(){const e=this;return{
    contains(c){return e.className.split(/\s+/).includes(c)},
    add(...cs){e.className=[...new Set([...e.className.split(/\s+/).filter(Boolean),...cs])].join(' ')},
    remove(...cs){e.className=e.className.split(/\s+/).filter(c=>!cs.includes(c)).join(' ')},
    toggle(c,v){v=v===undefined?!this.contains(c):v;v?this.add(c):this.remove(c);return v}
  };}
  matches(selector){if(selector===':focus-visible')return document.activeElement===this&&modality==='keyboard';if(selector===':focus')return document.activeElement===this;if(selector===':hover')return this._hover;return selector.startsWith('.')&&this.classList.contains(selector.slice(1));}
  contains(other){return other===this;}
  focus(){document.activeElement=this;this.dispatch('focus');}
  blur(){if(document.activeElement===this)document.activeElement=null;this.dispatch('blur');}
  dispatch(type,props={}){if(type==='pointerenter')this._hover=true;if(type==='pointerleave'||type==='pointercancel')this._hover=false;super.dispatch(type,props);}
  getBoundingClientRect(){const x=parseFloat(this.style.left)||0,y=parseFloat(this.style.top)||0,width=parseFloat(this.style.width)||2048,height=parseFloat(this.style.height)||1152;return{x,y,left:x,top:y,width,height,right:x+width,bottom:y+height};}
}
const scene=new Element('div');scene.style.width='2048px';scene.style.height='1152px';
const document=new Events();Object.assign(document,{activeElement:null,hidden:false,visibilityState:'visible',createElement(tag){const e=new Element(tag);roots.push(e);return e},getElementById(id){return id==='scene'?scene:roots.find(e=>e.id===id)},querySelector(){return null},querySelectorAll(selector){return roots.filter(e=>e.matches(selector))},hasFocus(){return true}});
const win=new Events();win.document=document;win.window=win;win.devicePixelRatio=1;
const mq={matches:false,addEventListener(){},removeEventListener(){}};
const requestAnimationFrame=fn=>{const id=++nextFrame;frames.set(id,fn);return id};
const cancelAnimationFrame=id=>frames.delete(id);
const scope={window:win,document,matchMedia:()=>mq,requestAnimationFrame,cancelAnimationFrame,addEventListener:win.addEventListener.bind(win),removeEventListener:win.removeEventListener.bind(win),performance:{now:()=>clock},console};
Object.assign(win,{matchMedia:scope.matchMedia,requestAnimationFrame,cancelAnimationFrame});
vm.createContext(scope);for(const name of ['content.js','objects.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',name),'utf8'),scope);
function settle(){let n=0;while(frames.size){assert(n++<400,'Animation must settle instead of running indefinitely');clock+=1000/60;const work=[...frames.values()];frames.clear();for(const fn of work)fn(clock)}}
function rectArray(r){return[r.x,r.y,r.width,r.height]}
function atRest(api,message){settle();const a=rectArray(api.getVisualRect()),b=rectArray(api.getRestingRect());assert(a.every((v,i)=>Math.abs(v-b[i])<.02),message);assert(!api.element.classList.contains('is-inspected'),message+' (inspection class)')}
function inspected(api,message){settle();const a=rectArray(api.getVisualRect()),b=rectArray(api.getRestingRect());assert(a.some((v,i)=>Math.abs(v-b[i])>.2),message)}
const item=win.PAIGE_CONTENT.books.find(b=>b.id==='brand-design'),api=win.createDeskObject(item,'book'),button=api.element;

// A simple pointer hover always resets after leaving.
document.dispatch('pointerdown',{pointerType:'mouse'});
button.dispatch('pointerenter',{pointerType:'mouse'});inspected(api,'Pointer hover should inspect the book');
button.dispatch('pointerleave',{pointerType:'mouse'});atRest(api,'Pointer leave must return an unfocused book');

// A mouse click focuses a native button. That focus must not latch the pose.
document.dispatch('pointerdown',{pointerType:'mouse'});
button.dispatch('pointerenter',{pointerType:'mouse'});button.focus();settle();
button.dispatch('pointerleave',{pointerType:'mouse'});atRest(api,'Pointer-focused Brand Design must return after pointer leave');

// Modal close restores source focus. A mouse-origin restore stays at rest.
api.setTaken(true);settle();button.blur();api.setTaken(false);
document.dispatch('pointerdown',{pointerType:'mouse'});button.focus();
atRest(api,'Pointer-origin focus restoration must not pull the book out again');

// Keyboard users still get the same discovery cue until keyboard focus leaves.
button.blur();document.dispatch('keydown',{key:'Tab'});button.focus();
inspected(api,'Keyboard focus should inspect the book');
button.dispatch('pointerleave',{pointerType:'mouse'});inspected(api,'Pointer leave must preserve keyboard-only inspection');
button.blur();atRest(api,'Keyboard blur must return the book');

// Opening resets the visual pose immediately, including CSS inspection state.
document.dispatch('pointerdown',{pointerType:'mouse'});button.dispatch('pointerenter',{pointerType:'mouse'});settle();
api.setTaken(true);atRest(api,'Taking a book must clear its current hover pose');assert(button.classList.contains('is-taken'));
api.setTaken(false);atRest(api,'Returning an object starts at rest');

// Losing browser focus or hiding the page must not leave a raised object.
button.dispatch('pointerenter',{pointerType:'mouse'});settle();win.dispatch('blur');atRest(api,'Window blur must clear pointer inspection');
button.dispatch('pointerenter',{pointerType:'mouse'});settle();document.hidden=true;document.visibilityState='hidden';document.dispatch('visibilitychange');atRest(api,'A hidden page must clear pointer inspection');document.hidden=false;document.visibilityState='visible';
api.destroy();
console.log('PASS: pointer leave, mouse focus, modal focus restoration, keyboard focus, taken-state reset, window blur, and hidden-page hover recovery.');
