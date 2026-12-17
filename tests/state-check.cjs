// State integration check in a lightweight DOM. This does not replace a real
// browser layout/accessibility check. It checks the actual app event handlers.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'..');
class Element {
  constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.listeners={};this.attributes={};this.dataset={};this.style={setProperty(k,v){this[k]=v}};this.className='';this.open=false;this.disabled=false;this.inert=false;this.hidden=false;this._text='';}
  get classList(){const self=this;return{contains(n){return self.className.split(/\s+/).includes(n)},add(...ns){self.className=[...new Set([...self.className.split(/\s+/).filter(Boolean),...ns])].join(' ')},remove(n){self.className=self.className.split(/\s+/).filter(c=>c!==n).join(' ')},toggle(n,on){on=on===undefined?!this.contains(n):on;on?this.add(n):this.remove(n);return on}};}
  append(...nodes){for(let n of nodes){if(typeof n==='string')n=new Text(n);n.parentElement=this;this.children.push(n)}}
  replaceChildren(...nodes){this.children.forEach(n=>n.parentElement=null);this.children=[];this._text='';this.append(...nodes)}
  get textContent(){return this._text+this.children.map(n=>n.textContent||'').join('')}
  set textContent(v){this.children=[];this._text=String(v)}
  set innerHTML(v){this.children=[];this._text=String(v)}
  setAttribute(k,v){this.attributes[k]=String(v);if(k==='id')this.id=String(v);if(k==='class')this.className=String(v);if(k.startsWith('data-'))this.dataset[k.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=String(v)}
  getAttribute(k){return this.attributes[k]??null}
  addEventListener(k,handler){(this.listeners[k]??=[]).push(handler)}
  async dispatch(k,props={}){const event={target:this,currentTarget:this,preventDefault(){},...props};await Promise.all((this.listeners[k]||[]).map(fn=>fn(event)))}
  click(){if(!this.disabled)return this.dispatch('click')}
  contains(n){return n===this||this.children.some(c=>c.contains&&c.contains(n))}
  all(){return this.children.flatMap(c=>c instanceof Element?[c,...c.all()]:[])}
  matches(s){if(s==='dialog[open]')return this.tagName==='DIALOG'&&this.open;if(s==='[data-close]')return!!this.dataset.close;if(s[0]==='.')return this.classList.contains(s.slice(1));if(s[0]==='#')return this.id===s.slice(1);return this.tagName===s.toUpperCase()}
  querySelector(s){return this.all().find(c=>c.matches(s))||null}
  querySelectorAll(s){return this.all().filter(c=>c.matches(s))}
  get isConnected(){return document.body.contains(this)}
  focus(){document.activeElement=this}
  showModal(){this.open=true;this.focus()}
  close(){this.open=false}
  getBoundingClientRect(){return{x:100,y:100,left:100,top:100,width:200,height:300,right:300,bottom:400}}
  animate(){return{finished:Promise.resolve(),cancel(){}}}
  play(){return Promise.resolve()}
  pause(){}
}
class Text{constructor(text){this.textContent=text}}
const body=new Element('body');
const document={body,activeElement:body,hidden:false,createElement:t=>new Element(t),createTextNode:t=>new Text(t),getElementById:id=>body.all().find(e=>e.id===id),querySelector:s=>body.querySelector(s),querySelectorAll:s=>body.querySelectorAll(s),addEventListener(){}};
// Parse only the source document's static element structure, not its scripts.
const html=fs.readFileSync(path.join(root,'index.html'),'utf8').split('<body>')[1].split('</body>')[0];
const stack=[body],voids=new Set(['IMG','INPUT','META','LINK','BR','HR']);
for(const match of html.matchAll(/<(\/)?([\w-]+)([^>]*)>/g)){
 if(match[1]){if(stack.length>1)stack.pop();continue}
 const n=new Element(match[2]);
 for(const a of match[3].matchAll(/([\w-]+)(?:="([^"]*)")?/g))n.setAttribute(a[1],a[2]||'');
 stack.at(-1).append(n);if(!voids.has(n.tagName))stack.push(n);
}
const queries={};
const matchMedia=q=>queries[q]??=( {matches:q.includes('reduced-motion'),addEventListener(){}} );
const state={channel:0,power:true,paused:true};
const context={window:{PAIGE_CONTENT:null,initSceneMedia:()=>({getState:()=>({...state}),setSeason(){},cycleChannel(){state.channel=(state.channel+1)%3},togglePower(){state.power=!state.power},toggleMotion(){state.paused=!state.paused}})},document,matchMedia,innerWidth:1440,innerHeight:900,addEventListener(){},getComputedStyle:()=>({transform:'none'}),requestAnimationFrame:()=>1,cancelAnimationFrame(){},setTimeout:()=>0,clearTimeout(){},URL,console,Date};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root,'content.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(root,'objects.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(root,'app.js'),'utf8'),context);
const $=id=>document.getElementById(id);
(async()=>{
 assert.equal(body.querySelectorAll('.scene-object').length,14);
 assert.equal(body.querySelectorAll('.index-item').length,14);
 for(const book of context.window.PAIGE_CONTENT.books){
  await $('source-'+book.id).click();assert.equal($('readerDialog').open,true);assert.equal($('readerTitle').textContent,book.title);assert($('source-'+book.id).classList.contains('is-taken'));assert.equal($('prevPage').disabled,true);
  const cover=$('readerStage').querySelector('.cover-button');cover.focus();await cover.click();assert($('readerStage').querySelector('.book-spread'));assert.equal(document.activeElement,$('nextPage'));
  await $('readerStage').querySelector('.turn-left').click();assert.equal($('pageIndicator').textContent,'Cover');await $('readerStage').querySelector('.cover-button').click();await $('readerStage').querySelector('.turn-right').click();assert.equal($('pageIndicator').textContent,'02 / 02');await $('readerStage').querySelector('.turn-left').click();assert.equal($('pageIndicator').textContent,'01 / 02');
  await $('nextPage').click();assert.equal($('nextPage').disabled,false);await $('readerStage').querySelector('.turn-right').click();assert.equal($('pageIndicator').textContent,'Back cover');assert($('readerStage').querySelector('.back-cover'));if(book.back)assert.equal($('readerStage').querySelector('img').src,book.back);assert.equal($('nextPage').disabled,true);assert.equal(document.activeElement,$('prevPage'));
  await $('readerDialog').dispatch('keydown',{key:'ArrowLeft'});assert.equal($('pageIndicator').textContent,'02 / 02');await $('nextPage').click();
  await $('readerDialog').dispatch('cancel');assert.equal($('readerDialog').open,false);assert(!$('source-'+book.id).classList.contains('is-taken'));assert.equal(document.activeElement,$('source-'+book.id));
 }
 for(const dvd of context.window.PAIGE_CONTENT.dvds){
  await $('source-'+dvd.id).click();const cover=$('readerStage').querySelector('.dvd-case');assert.equal(cover.getAttribute('aria-expanded'),'false');await cover.click();assert($('readerStage').querySelector('.dvd-layout').classList.contains('revealed'));assert.equal($('certificatePanel').inert,false);await cover.click();assert.equal($('certificatePanel').inert,true);await $('closeReader').click();
 }
 await $('browseButton').click();assert.equal($('indexDialog').open,true);await $('indexBooks').children[0].click();assert.equal($('indexDialog').open,false);assert.equal($('readerDialog').open,true);await $('closeReader').click();assert.equal(document.activeElement,$('browseButton'));
 await $('aboutButton').click();assert.equal($('aboutDialog').open,true);await $('aboutDialog').dispatch('cancel');assert.equal($('aboutDialog').open,false);
 await $('channelKnob').click();assert.equal(state.channel,1);assert.match($('channelLabel').textContent,/World building/);
 await $('powerKnob').click();assert.equal($('powerKnob').getAttribute('aria-pressed'),'false');assert.equal($('channelLabel').textContent,'Television off');
 await $('motionButton').click();assert.equal($('motionButton').getAttribute('aria-pressed'),'false');
 await $('source-illustrative-works').click();const file=new Blob(['demo'],{type:'image/png'});file.name='my-cover.png';$('coverInput').files=[file];await $('coverInput').dispatch('change');assert.match(context.window.PAIGE_CONTENT.books[0].cover,/^blob:/);assert($('readerStage').querySelector('img'));await $('closeReader').click();
 console.log('PASS: eleven books, page navigation, focus recovery, three DVD reveals, dialog returns, index, about, TV, motion, and cover trial.');
})().catch(e=>{console.error(e);process.exitCode=1});
