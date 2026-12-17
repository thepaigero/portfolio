(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const content = window.PAIGE_CONTENT;
  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const mobileQuery = matchMedia('(max-width: 560px)');
  const scene = $('scene');
  const reader = $('readerDialog');
  const stage = $('readerStage');
  const tooltip = $('objectTooltip');
  const itemMap = new Map();
  // The standalone file embeds artwork once. Short-lived in-page URLs keep
  // animation frames from reparsing the full image data on every hover update.
  [...content.books,...content.dvds].forEach(item=>{
    ['cover','spine','back'].forEach(key=>{
      const src=item[key];
      if(typeof src!=='string'||!src.startsWith('data:image/'))return;
      try{
        const comma=src.indexOf(','),header=src.slice(0,comma);
        const decoded=atob(src.slice(comma+1));
        const bytes=Uint8Array.from(decoded,c=>c.charCodeAt(0));
        item[key]=URL.createObjectURL(new Blob([bytes],{type:header.slice(5,header.indexOf(';'))}));
      }catch(_){/* The original embedded image remains a usable fallback. */}
    });
  });
  let activeItem = null;
  let activeKind = null;
  let pageIndex = 0;
  let returnFocus = null;
  let isTransitioning = false;
  let tooltipTimeout;
  let toastTimeout;
  let welcomeDismissed = false;
  let channelRotation = 0;
  let media;

  if(content.sceneLayout){
    const layout=content.sceneLayout;
    [$('windowCanvas'),$('windowVideo')].forEach(node=>{
      Object.entries(layout.window).forEach(([key,value])=>node.style[key]=value+'px');
    });

  }

  const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function resizeScene() {
    const scale = Math.min(innerWidth / 2048, innerHeight / 1152);
    document.documentElement.style.setProperty('--scene-scale', scale);
  }
  resizeScene();
  addEventListener('resize', resizeScene, {passive:true});

  function toast(message) {
    clearTimeout(toastTimeout);
    $('toast').textContent = message;
    $('toast').classList.add('visible');
    toastTimeout = setTimeout(() => $('toast').classList.remove('visible'), 3800);
  }

  function dismissWelcome() {
    if (welcomeDismissed) return;
    welcomeDismissed = true;
    $('welcomeNote').classList.add('is-dismissed');
  }

  function hideTooltip() {
    clearTimeout(tooltipTimeout);
    tooltip.hidden = true;
  }

  function showTooltip(source, title, subtitle, immediate = false) {
    hideTooltip();
    tooltipTimeout = setTimeout(() => {
      if (document.querySelector('dialog[open]')) return;
      tooltip.replaceChildren(document.createTextNode(title), el('small', '', subtitle));
      tooltip.hidden = false;
      const rect = source.getBoundingClientRect();
      const width = tooltip.getBoundingClientRect().width;
      tooltip.style.left = Math.max(width / 2 + 12, Math.min(innerWidth - width / 2 - 12, rect.x + rect.width / 2)) + 'px';
      tooltip.style.top = Math.max(90, rect.top - 20) + 'px';
    }, immediate ? 60 : 850);
  }

  function makeObject(item, kind, index) {
    itemMap.set(item.id, {item, kind});
    const object=window.createDeskObject(item,kind);
    const button=object.element;
    button.id = 'source-' + item.id;
    button.setAttribute('aria-label', `Open ${item.title}${kind === 'dvd' ? ', certificate case preview' : ', portfolio book'}`);
    button.setAttribute('aria-haspopup', 'dialog');
    button.addEventListener('pointerenter', event => {
      if (event.pointerType === 'touch') return;
      showTooltip(button,item.title,kind === 'book' ? 'CLICK TO OPEN THE BOOK' : 'CLICK TO SEE THE CASE');
    });
    button.addEventListener('focus', () => {if(window.PAIGE_DESK_INPUT?.isKeyboard())showTooltip(button,item.title,'ENTER TO OPEN',true);});
    button.addEventListener('pointerleave',hideTooltip);
    button.addEventListener('blur',hideTooltip);
    button.addEventListener('click', () => openItem(item.id,button));
    $('objects').append(button);

    const row = el('button','index-item');
    row.setAttribute('aria-haspopup','dialog');
    row.append(el('span','index-number',String(index+1).padStart(2,'0')),el('span','index-name',item.title),el('span','index-arrow','↗'));
    row.addEventListener('click', () => {
      closePanel($('indexDialog'),false);
      openItem(item.id,$('browseButton'));
    });
    $(kind === 'book' ? 'indexBooks' : 'indexDvds').append(row);
  }
  content.books.forEach((item,i) => makeObject(item,'book',i));
  content.dvds.forEach((item,i) => makeObject(item,'dvd',i));
  (content.decorativeBooks||[]).forEach(item=>$('objects').append(window.createDeskObject(item,'book',false).element));
  (content.decorativeDvds||[]).forEach(item=>$('objects').append(window.createDeskObject(item,'dvd',false).element));
  addEventListener('blur',hideTooltip);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)hideTooltip();});

  function wrapTitle(title, limit = 16) {
    const lines = [];
    title.split(' ').forEach(word => {
      if (!lines.length || lines[lines.length-1].length + word.length + 1 > limit) lines.push(word);
      else lines[lines.length-1] += ' ' + word;
    });
    return lines;
  }

  // A demonstration cover. Finished covers replace the entire face as one image.
  function coverSvg(item,kind) {
    const lines = wrapTitle(item.title, kind === 'book' ? 15 : 17);
    const titleY = 1040 - (lines.length-1)*85;
    return `<svg class="cover-illustration" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 2200" aria-hidden="true">
      <defs><pattern id="grain-${escape(item.id)}" width="13" height="13" patternUnits="userSpaceOnUse"><path d="M0 3h13M0 9h13" stroke="#fff" opacity=".025"/></pattern></defs>
      <rect width="1600" height="2200" fill="${escape(item.color)}"/><rect width="1600" height="2200" fill="url(#grain-${escape(item.id)})"/>
      <g fill="none" stroke="${escape(item.accent)}"><rect x="94" y="100" width="1412" height="2000" rx="3" stroke-width="3" opacity=".65"/><rect x="113" y="120" width="1374" height="1960" stroke-width="1" opacity=".45"/><path d="M145 330H1455M145 1860H1455" opacity=".4" stroke-width="2"/>
      <path d="M710 495 Q800 430 890 495 L890 690 Q800 625 710 690Z M800 466V658 M670 585Q615 535 640 490Q690 510 670 585Z M925 585Q980 535 955 490Q905 510 925 585Z" stroke-width="4" opacity=".75"/>
      <path d="M715 1670Q800 1610 885 1670M740 1705Q800 1660 860 1705" stroke-width="3" opacity=".7"/></g>
      <g fill="${escape(item.accent)}" text-anchor="middle"><text x="800" y="252" font-size="29" font-family="Arial,sans-serif" letter-spacing="12">PAGE BY PAIGE</text>
      ${lines.map((line,i) => `<text x="800" y="${titleY+i*175}" font-family="Georgia,serif" font-size="${line.length>14?105:125}">${escape(line)}</text>`).join('')}
      <text x="800" y="1435" font-size="24" font-family="Arial,sans-serif" letter-spacing="7">${kind==='book'?'A COLLECTION OF CREATIVE WORK':'LEARNING, COLLECTED'}</text>
      <text x="800" y="1960" font-size="23" font-family="Arial,sans-serif" letter-spacing="7">DEMONSTRATION COVER</text></g></svg>`;
  }

  function coverFace(item,kind,back=false) {
    const face = el('span','cover-face');
    face.style.setProperty('--cover-color',item.color);
    if(back ? item.back : item.cover) {
      const image=el('img');image.src=back?item.back:item.cover;image.alt=item.title+(back?' back cover':' cover');image.style.objectFit='contain';face.append(image);
      image.addEventListener('error',()=>{face.innerHTML=coverSvg(item,kind);toast('That cover could not be loaded. Showing the demonstration cover.');},{once:true});
    } else if(!back) face.innerHTML=coverSvg(item,kind);
    return face;
  }

  function makeCover(item,kind,back=false) {
    const cover=el('button',kind==='book'?'cover-button':'dvd-case');
    cover.setAttribute('aria-label',kind==='book'?(back?`Reopen ${item.title} from the back`:`Open ${item.title}`):`Reveal ${item.title}`);
    cover.style.setProperty('--cover-color',item.color);
    if(kind==='book'&&item.artwork)cover.style.aspectRatio=`${item.artwork.frontWidth} / ${item.artwork.height}`;
    cover.append(coverFace(item,kind,back));
    if(back)cover.classList.add('back-cover');
    if(kind==='dvd'&&!item.cover) cover.append(el('span','dvd-banner','PAGE BY PAIGE · COLLECTION'));
    return cover;
  }

  function demoArt(item,index) {
    const bg = index === 0 ? '#e8dbc0' : item.color;
    const ink = index === 0 ? item.color : item.accent;
    const accent = index === 0 ? '#b4774d' : '#e8dbc0';
    let shapes = '';
    if(item.theme==='botanical') {
      shapes=`<circle cx="460" cy="580" r="280" fill="${ink}" opacity=".08"/><g fill="none" stroke="${ink}" stroke-width="5"><path d="M450 1000Q500 650 430 300"/>${[0,1,2,3,4,5].map(i=>`<path d="M${456+i*3} ${900-i*100}q${i%2?'-170':'170'} -40 ${i%2?'-140':'140'} -170q${i%2?'150':'-150'} 20 ${i%2?'140':'-140'} 170Z" fill="${ink}" opacity="${.45+i*.06}"/>`).join('')}</g>`;
    } else if(item.theme==='world') {
      shapes=`<circle cx="620" cy="430" r="130" fill="${accent}" opacity=".7"/><path d="M50 850L300 470L460 720L600 530L880 910Z" fill="${ink}" opacity=".25"/><path d="M0 1000L245 700L470 950L680 710L950 1060Z" fill="${ink}" opacity=".55"/>${[0,1,2,3,4,5].map(i=>`<path d="M${i*155} 1130l65 -290 65 290Z" fill="${ink}"/>`).join('')}`;
    } else if(item.theme==='poster') {
      shapes=`<g fill="none" stroke="${accent}" stroke-width="20">${[0,1,2,3,4].map(i=>`<ellipse cx="460" cy="620" rx="${260-i*40}" ry="${400-i*43}" transform="rotate(${i*13-25} 460 620)"/>`).join('')}</g><circle cx="460" cy="620" r="95" fill="${ink}"/>`;
    } else if(item.theme==='identity') {
      shapes=`<circle cx="470" cy="610" r="245" fill="none" stroke="${ink}" stroke-width="2"/><text x="470" y="690" text-anchor="middle" fill="${ink}" font-family="Georgia,serif" font-style="italic" font-size="270">p.</text><path d="M190 940H750" stroke="${ink}" stroke-width="2"/><text x="470" y="1020" text-anchor="middle" fill="${ink}" font-size="21" letter-spacing="12" font-family="Arial,sans-serif">MAKE YOUR MARK</text>`;
    } else if(item.theme==='editorial') {
      shapes=`<rect x="100" y="340" width="720" height="530" fill="${ink}"/><circle cx="460" cy="600" r="170" fill="${accent}" opacity=".9"/><path d="M130 1050h560M130 1090h400M130 1130h480" stroke="${ink}" stroke-width="12" opacity=".5"/><text x="130" y="980" fill="${ink}" font-family="Georgia,serif" font-size="60">Ideas, beautifully told.</text>`;
    } else {
      shapes=`<g transform="translate(470 650)" stroke="${ink}" fill="none" stroke-width="3">${[0,1,2,3,4,5,6,7].map(i=>`<ellipse rx="110" ry="300" transform="rotate(${i*22.5})"/>`).join('')}</g><text x="470" y="1100" text-anchor="middle" fill="${ink}" font-size="23" letter-spacing="9" font-family="Arial,sans-serif">IDEAS THAT CONNECT</text>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 940 1320" role="img" aria-label="Demonstration ${escape(item.short)} layout; replace with your artwork"><rect width="940" height="1320" fill="${bg}"/><rect x="35" y="35" width="870" height="1250" fill="none" stroke="${ink}" opacity=".4"/><text x="85" y="115" fill="${ink}" font-family="Arial,sans-serif" font-size="16" letter-spacing="6">PAGE BY PAIGE · DESIGN PLACEHOLDER</text><text x="85" y="230" fill="${ink}" font-family="Georgia,serif" font-size="76">${index===0?'An idea takes shape.':'A different perspective.'}</text>${shapes}<text x="85" y="1235" fill="${ink}" font-family="Arial,sans-serif" font-size="15" letter-spacing="4">SAMPLE ART / ${escape(item.short.toUpperCase())} / 0${index+1}</text></svg>`;
  }

  function totalPages() {
    if(!activeItem) return 0;
    if(!activeItem.pages.length) return 2;
    return Math.ceil(activeItem.pages.length/(mobileQuery.matches?1:2));
  }

  // Fetch only the next spread, never the entire portfolio.
  const upcomingImages = new Map();
  function preloadNextSpread(item) {
    if(document.hidden || !item.pages.length) return;
    const count=mobileQuery.matches?1:2;
    const next=pageIndex+1;
    const assets=next>totalPages()?[item.back]:item.pages.slice((next-1)*count,next*count);
    for(const asset of assets.flatMap(a=>a?.photos?[a,...a.photos]:[a])){
      const src=typeof asset==='string'?asset:asset?.src;
      if(!src || upcomingImages.has(src))continue;
      const image=new Image();
      image.decoding='async';image.fetchPriority='low';
      image.onerror=()=>upcomingImages.delete(src);
      upcomingImages.set(src,image);image.src=src;
      while(upcomingImages.size>6)upcomingImages.delete(upcomingImages.keys().next().value);
    }
  }
  function renderBook(animate=false) {
    const item=activeItem;
    const previousFocus=document.activeElement;
    const replacedFocus=stage.contains(previousFocus);
    stage.replaceChildren();
    const atBack=pageIndex===totalPages()+1;
    if(pageIndex===0 || atBack) {
      const cover=makeCover(item,'book',atBack);
      if(animate && atBack)cover.classList.add('back-flip');
      cover.addEventListener('click',()=>setPage(atBack?totalPages():1));
      stage.append(cover);
    } else {
      const spread=el('div','book-spread'+(animate?' spread-flip':''));
      spread.style.setProperty('--cover-color',item.color);
      if(item.pages.length) {
        const count=mobileQuery.matches?1:2;
        const start=(pageIndex-1)*count;
        const first=item.pages[start];
        const full=first?.kind==='full-bleed'?first:first?.kind==='full-bleed-continuation'?item.pages[start-1]:null;
        if(full){
          spread.classList.add('full-bleed-spread');
          if(full.galleryMargin)spread.classList.add('gallery-margin-spread');
          const image=el('img','full-bleed-art');image.decoding='async';image.src=full.src;image.alt=full.alt;if(full.position)image.style.objectPosition=full.position;spread.append(image);
          if(full.caption)spread.append(el('div','full-bleed-caption',full.caption));
          if(full.title){
            spread.classList.add('campaign-spread');
            const formatted=(node,text)=>{for(const part of text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g)){if(part.startsWith('**')&&part.endsWith('**'))node.append(el('strong','',part.slice(2,-2)));else if(part.startsWith('*')&&part.endsWith('*'))node.append(el('em','',part.slice(1,-1)));else node.append(document.createTextNode(part));}return node;};
            const header=el('div','campaign-heading');header.append(el('span','eyebrow campaign-volume',`VOLUME ${String(content.books.indexOf(item)+1).padStart(2,'0')} / ${item.short.toUpperCase()}`),el('h2','',full.title),formatted(el('h3',''),full.subtitle));spread.append(header);
            const description=el('div','campaign-description');for(const paragraph of full.paragraphs)description.append(formatted(el('p',''),paragraph));spread.append(description);
          }

        } else for(let i=0;i<count;i++) {
          const page=el('div','book-page actual-page'+(count===1?' only-one':''));
          const asset=item.pages[start+i];
          if(asset && asset.kind==='project-text') {
            page.classList.add('project-text-page');
            const formatted=(node,text)=>{for(const part of text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g)){if(part.startsWith('**')&&part.endsWith('**'))node.append(el('strong','',part.slice(2,-2)));else if(part.startsWith('*')&&part.endsWith('*'))node.append(el('em','',part.slice(1,-1)));else node.append(document.createTextNode(part));}return node;};
            page.append(el('span','eyebrow',`VOLUME ${String(content.books.indexOf(item)+1).padStart(2,'0')} / ${item.short.toUpperCase()}`),el('h2','project-title',asset.title),formatted(el('h3','project-subtitle'),asset.subtitle));
            for(const paragraph of asset.paragraphs)page.append(formatted(el('p','project-paragraph'),paragraph));
            if(asset.photos?.length){page.classList.add('project-with-photos');const photos=el('div','project-evidence');for(const photo of asset.photos){const img=el('img','');img.src=photo.src;img.alt=photo.alt;img.decoding='async';photos.append(img);}page.append(photos);}
          } else if(asset && asset.kind==='captioned-art') {
            page.classList.add('captioned-art-page');
            const image=el('img','captioned-art-image');image.decoding='async';image.src=asset.src;image.alt=asset.alt||asset.caption;page.append(image,el('div','captioned-art-caption',asset.caption));
          } else if(asset && asset.kind==='construction') {
            page.classList.add('gallery-blank-page');
            page.style.display='flex';page.style.alignItems='center';page.style.justifyContent='center';
            const notice=el('h2','','Under Construction - Check Back Soon');
            notice.style.cssText='text-align:center;font-size:clamp(16px,2vw,28px);font-weight:400;padding:1em;line-height:1.4;';page.append(notice);
          } else if(asset && asset.kind==='gallery-blank') {
            page.classList.add('gallery-blank-page');
          } else if(asset && asset.kind==='event-art') {
            page.classList.add('event-art-page');
            for(const photo of asset.photos){const image=el('img','event-art-image');image.decoding='async';image.src=photo.src;image.alt=photo.alt;page.append(image);}
          } else if(asset && asset.kind==='stacked-art') {
            page.classList.add('stacked-art-page');
            for(const photo of asset.photos){const image=el('img','stacked-art-image');image.decoding='async';image.src=photo.src;image.alt=photo.alt;page.append(image);}
          } else if(asset && asset.kind==='sample-text') {
            page.classList.add('page-left');page.append(el('h2','','Room for your next idea.'),el('p','',item.description),el('p','demo-disclaimer','LAYOUT PREVIEW — Your images or PDF pages go here.'));
          } else if(asset && asset.kind==='sample-art') {
            page.classList.add('page-right');page.innerHTML=demoArt(item,1);
          } else if(asset) {
            const image=el('img','asset-page');image.decoding='async';image.src=typeof asset==='string'?asset:asset.src;image.alt=typeof asset==='string'?`${item.title}, page ${start+i+1}`:asset.alt||`${item.title}, page ${start+i+1}`;page.append(image);
          } else {page.classList.add('blank-page');page.textContent='Fin.';}
          spread.append(page);
        }
      } else {
        const left=el('div','book-page page-left');
        left.append(el('span','eyebrow',`VOLUME ${String(content.books.indexOf(item)+1).padStart(2,'0')} / ${item.short.toUpperCase()}`),el('h2','',pageIndex===1?item.title:'Room for your next idea.'),el('p','',item.description),el('p','demo-disclaimer','LAYOUT PREVIEW — Your images or PDF pages go here. These illustrations demonstrate the reading experience.'),el('span','folio',`PAGE BY PAIGE · ${String(pageIndex*2-1).padStart(2,'0')}`));
        const right=el('div','book-page page-right');right.innerHTML=demoArt(item,pageIndex-1);
        spread.append(left,right);
      }
      // Invisible page-turn targets: full pages on desktop, halves on mobile.
      for(const direction of [-1,1]) {
        const target=el('button','page-turn-target '+(direction<0?'turn-left':'turn-right'));
        target.type='button';
        target.setAttribute('aria-label',direction<0?'Previous page':'Next page');
        target.addEventListener('click',()=>setPage(pageIndex+direction));
        spread.append(target);
      }
      stage.append(spread);
    }
    if(!atBack)preloadNextSpread(item);
    $('prevPage').disabled=pageIndex===0;
    $('nextPage').disabled=atBack;
    $('nextPage').setAttribute('aria-label',pageIndex===0?'Open the book':pageIndex===totalPages()?'Close to back cover':'Next pages');
    $('pageIndicator').textContent=pageIndex===0?'Cover':atBack?'Back cover':`${String(pageIndex).padStart(2,'0')} / ${String(totalPages()).padStart(2,'0')}`;
    $('readerHelp').textContent=pageIndex===0?'Click the cover or use the arrow to open.':atBack?'Click the back cover to reopen, or close to return to the desk.':pageIndex===totalPages()?'Turn once more to close the book and see its back cover.':`Click either side of the book to turn pages. Escape returns to the desk.`;
    if(replacedFocus || (previousFocus===$('prevPage') && $('prevPage').disabled) || (previousFocus===$('nextPage') && $('nextPage').disabled)) {
      (!$('nextPage').disabled?$('nextPage'):$('prevPage')).focus({preventScroll:true});
    }
  }

  function setPage(next) {
    if(!activeItem || activeKind!=='book' || isTransitioning) return;
    pageIndex=Math.max(0,Math.min(totalPages()+1,next));
    renderBook(true);
  }

  function renderDvd() {
    stage.replaceChildren();
    const layout=el('div','dvd-layout');
    const cover=makeCover(activeItem,'dvd');
    cover.setAttribute('aria-expanded','false');
    cover.setAttribute('aria-controls','certificatePanel');
    const panel=el('div','certificate-panel');panel.id='certificatePanel';panel.setAttribute('aria-hidden','true');panel.inert=true;
    if(activeItem.certificate) {
      const image=el('img','certificate-actual');image.src=activeItem.certificate;image.alt=activeItem.title+' original certificate';panel.append(image);
    } else {
      const cert=el('div','certificate-preview');
      cert.append(el('span','cert-ornament','✧'),el('h2','','Currently in Progress'));
      panel.append(cert);
    }
    const caption=el('div','certificate-caption');
    
    caption.append(el('h3','',activeItem.title));
    const description=el('p','');
    activeItem.description.split('**').forEach((part,i)=>{if(i%2) description.append(el('strong','',part));else description.append(document.createTextNode(part));});
    description.style.whiteSpace='pre-line';caption.append(description);panel.append(caption);
    cover.addEventListener('click',()=>{
      const reveal=!layout.classList.contains('revealed');
      layout.classList.toggle('revealed',reveal);cover.setAttribute('aria-expanded',String(reveal));
      cover.setAttribute('aria-label',reveal?'Return to the case cover':`Reveal ${activeItem.title}`);
      panel.setAttribute('aria-hidden',String(!reveal));panel.inert=!reveal;
      $('readerHelp').textContent=reveal?'Click the case to return to its cover.':'Click the case to reveal the certificate.';
    });
    layout.append(cover,panel);stage.append(layout);
    $('readerHelp').textContent='Click the case to reveal the certificate.';
  }

  async function fly(element,sourceRect,reverse=false) {
    if(!element || motionQuery.matches) return;
    const target=element.getBoundingClientRect();
    const dx=sourceRect.x+sourceRect.width/2-target.x-target.width/2;
    const dy=sourceRect.y+sourceRect.height/2-target.y-target.height/2;
    const sx=Math.max(.025,sourceRect.width/target.width);
    const sy=Math.max(.025,sourceRect.height/target.height);
    // Animate the same face from its scene coordinates. CSS handles the resting tilt.
    const center=getComputedStyle(element).transform;
    const resting=center==='none'?'':center;
    const flight=`translate(${dx}px,${dy}px) ${resting} scale(${sx},${sy}) rotateY(-35deg)`;
    const frames=[{transform:flight,opacity:.15},{transform:center==='none'?'none':center,opacity:1}];
    if(reverse) frames.reverse();
    const animation=element.animate(frames,{duration:reverse?330:520,easing:'cubic-bezier(.22,.8,.25,1)',fill:'both'});
    try {await animation.finished;} catch (_) {}
    animation.cancel();
  }

  async function openItem(id,trigger) {
    if(isTransitioning || reader.open) return;
    const entry=itemMap.get(id);if(!entry) return;
    isTransitioning=true;
    activeItem=entry.item;activeKind=entry.kind;pageIndex=0;
    returnFocus=trigger||$('browseButton');
    dismissWelcome();hideTooltip();
    const source=$('source-'+id);
    const sourceRect=source._deskObject?source._deskObject.getVisualRect():source.getBoundingClientRect();
    $('readerTitle').textContent=activeItem.title;
    $('readerEyebrow').textContent=(activeKind==='book'?'FROM THE BOOKSHELF / ':'FROM THE DVD SHELF / ')+activeItem.title.toUpperCase();
    $('readerNavigation').hidden=activeKind==='dvd';
    $('readerNavigation').style.display=activeKind==='dvd'?'none':'flex';
    if(activeKind==='book') renderBook(); else renderDvd();
    if(source._deskObject)source._deskObject.setTaken(true);else source.classList.add('is-taken');
    document.body.classList.add('modal-open');
    reader.showModal();
    await fly(stage.querySelector(activeKind==='book'?'.cover-button':'.dvd-case'),sourceRect);
    isTransitioning=false;
    $('closeReader').focus({preventScroll:true});
  }

  async function closeReader() {
    if(!reader.open || isTransitioning) return;
    isTransitioning=true;
    const source=$('source-'+activeItem.id);
    if(activeKind==='book') {if(pageIndex!==totalPages()+1)pageIndex=0;renderBook();}
    else renderDvd();
    const restingRect=source._deskObject?source._deskObject.getRestingRect():source.getBoundingClientRect();
    await fly(stage.querySelector(activeKind==='book'?'.cover-button':'.dvd-case'),restingRect,true);
    reader.close();if(source._deskObject)source._deskObject.setTaken(false);else source.classList.remove('is-taken');document.body.classList.remove('modal-open');
    activeItem=null;activeKind=null;isTransitioning=false;
    if(returnFocus?.isConnected) returnFocus.focus({preventScroll:true});
  }

  $('prevPage').addEventListener('click',()=>setPage(pageIndex-1));
  $('nextPage').addEventListener('click',()=>setPage(pageIndex+1));
  $('closeReader').addEventListener('click',closeReader);
  reader.addEventListener('cancel',event=>{event.preventDefault();closeReader();});
  reader.addEventListener('click',event=>{
    if(event.target===reader || event.target===stage) closeReader();
  });
  reader.addEventListener('keydown',event=>{
    if(event.target.tagName==='INPUT') return;
    if(event.key==='ArrowRight' && activeKind==='book') {event.preventDefault();setPage(pageIndex+1);}
    if(event.key==='ArrowLeft' && activeKind==='book') {event.preventDefault();setPage(pageIndex-1);}
  });
  let wasMobile=mobileQuery.matches;
  mobileQuery.addEventListener('change',event=>{
    if(reader.open && activeKind==='book') {
      const oldTotal=activeItem.pages.length?Math.ceil(activeItem.pages.length/(wasMobile?1:2)):2;
      if(pageIndex===oldTotal+1)pageIndex=totalPages()+1;
      else if(activeItem.pages.length && pageIndex>0) {
        const firstImage=(pageIndex-1)*(wasMobile?1:2);
        pageIndex=Math.floor(firstImage/(event.matches?1:2))+1;
      }
      pageIndex=Math.min(pageIndex,totalPages()+1);renderBook();
    }
    wasMobile=event.matches;
  });

  let touchStart=null;
  stage.addEventListener('touchstart',event=>{const t=event.touches[0];touchStart={x:t.clientX,y:t.clientY};},{passive:true});
  stage.addEventListener('touchend',event=>{
    if(!touchStart || activeKind!=='book') return;
    const t=event.changedTouches[0],dx=t.clientX-touchStart.x,dy=t.clientY-touchStart.y;
    if(Math.abs(dx)>60 && Math.abs(dx)>Math.abs(dy)*1.6) {if(event.cancelable)event.preventDefault();setPage(pageIndex+(dx<0?1:-1));}
    touchStart=null;
  },{passive:false});

  function openPanel(dialog,trigger) {
    hideTooltip();dismissWelcome();
    dialog._returnFocus=trigger;
    document.body.classList.add('modal-open');dialog.showModal();
  }
  function closePanel(dialog,restore=true) {
    dialog.close();document.body.classList.remove('modal-open');
    if(restore && dialog._returnFocus) dialog._returnFocus.focus({preventScroll:true});
  }
  const portraitSource=$('portraitSource'), portraitDialog=$('portraitDialog'), portraitFull=$('portraitFull'), portraitInfo=$('portraitInfo'), portraitClose=$('portraitClose'), portraitLayout=portraitFull.parentElement;
  let portraitBusy=false, portraitTrigger=null, portraitTimers=[];
  const waitPortrait=(fn,ms)=>portraitTimers.push(setTimeout(fn,ms));
  function clearPortraitTimers(){portraitTimers.forEach(clearTimeout);portraitTimers=[];}
  async function portraitFlight(from,to,reverse=false){
    if(motionQuery.matches)return;
    const dx=from.x+from.width/2-to.x-to.width/2,dy=from.y+from.height/2-to.y-to.height/2;
    const small=`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(${from.width/to.width},${from.height/to.height})`;
    const large='translate(-50%,-50%)';
    const a=portraitFull.animate((reverse?[large,small]:[small,large]).map(transform=>({transform})),{duration:reverse?520:650,easing:'cubic-bezier(.22,.8,.25,1)',fill:'both'});
    try{await a.finished;}catch(_){}a.cancel();
  }
  async function openPortrait(trigger){
    if(portraitBusy||portraitDialog.open||document.querySelector('dialog[open]'))return;
    portraitBusy=true;portraitTrigger=trigger;hideTooltip();
    const source=portraitSource.getBoundingClientRect();portraitSource.classList.add('taken');
    portraitLayout.classList.remove('revealed');portraitInfo.inert=true;portraitClose.classList.remove('ready');portraitClose.disabled=true;
    document.body.classList.add('modal-open');portraitDialog.showModal();
    await portraitFlight(source,portraitFull.getBoundingClientRect());portraitBusy=false;
    waitPortrait(()=>{portraitLayout.classList.add('revealed');portraitInfo.inert=false;},motionQuery.matches?0:180);
    waitPortrait(()=>{portraitClose.disabled=false;portraitClose.classList.add('ready');portraitClose.focus({preventScroll:true});},motionQuery.matches?0:850);
  }
  async function closePortrait(){
    if(portraitBusy||!portraitDialog.open)return;portraitBusy=true;clearPortraitTimers();
    portraitClose.classList.remove('ready');portraitClose.disabled=true;portraitInfo.inert=true;portraitLayout.classList.remove('revealed');
    if(!motionQuery.matches)await new Promise(r=>setTimeout(r,650));
    document.body.classList.remove('modal-open');
    await portraitFlight(portraitSource.getBoundingClientRect(),portraitFull.getBoundingClientRect(),true);
    portraitDialog.close();portraitSource.classList.remove('taken');portraitBusy=false;portraitTrigger?.focus({preventScroll:true});
  }
  portraitSource.addEventListener('pointerenter',()=>showTooltip(portraitSource,'About Me','',true));
  portraitSource.addEventListener('pointerleave',hideTooltip);
  portraitSource.addEventListener('focus',()=>showTooltip(portraitSource,'About Me','',true));
  portraitSource.addEventListener('blur',hideTooltip);
  portraitSource.addEventListener('click',()=>openPortrait(portraitSource));
  portraitClose.addEventListener('click',closePortrait);
  portraitDialog.addEventListener('cancel',e=>{e.preventDefault();closePortrait();});
  const scruffySource=$('scruffySource'), scruffyDialog=$('scruffyDialog'), scruffyFull=$('scruffyFull'), scruffyInfo=$('scruffyInfo'), scruffyClose=$('scruffyClose'), scruffyLayout=scruffyFull.parentElement;
  let scruffyBusy=false, scruffyTrigger=null, scruffyTimers=[];
  const waitScruffy=(fn,ms)=>scruffyTimers.push(setTimeout(fn,ms));
  function clearScruffyTimers(){scruffyTimers.forEach(clearTimeout);scruffyTimers=[];}
  async function scruffyFlight(from,to,reverse=false){
    if(motionQuery.matches)return;
    const dx=from.x+from.width/2-to.x-to.width/2,dy=from.y+from.height/2-to.y-to.height/2;
    const small=`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(${from.width/to.width},${from.height/to.height})`;
    const large='translate(-50%,-50%)';
    const a=scruffyFull.animate((reverse?[large,small]:[small,large]).map(transform=>({transform})),{duration:reverse?520:650,easing:'cubic-bezier(.22,.8,.25,1)',fill:'both'});
    try{await a.finished;}catch(_){}a.cancel();
  }
  async function openScruffy(trigger){
    if(scruffyBusy||scruffyDialog.open||document.querySelector('dialog[open]'))return;
    scruffyBusy=true;scruffyTrigger=trigger;hideTooltip();
    const source=scruffySource.getBoundingClientRect();scruffySource.classList.add('taken');
    scruffyLayout.classList.remove('revealed');scruffyInfo.inert=true;scruffyClose.classList.remove('ready');scruffyClose.disabled=true;
    document.body.classList.add('modal-open');scruffyDialog.showModal();
    await scruffyFlight(source,scruffyFull.getBoundingClientRect());scruffyBusy=false;
    waitScruffy(()=>{scruffyLayout.classList.add('revealed');scruffyInfo.inert=false;},motionQuery.matches?0:180);
    waitScruffy(()=>{scruffyClose.disabled=false;scruffyClose.classList.add('ready');scruffyClose.focus({preventScroll:true});},motionQuery.matches?0:850);
  }
  async function closeScruffy(){
    if(scruffyBusy||!scruffyDialog.open)return;scruffyBusy=true;clearScruffyTimers();
    scruffyClose.classList.remove('ready');scruffyClose.disabled=true;scruffyInfo.inert=true;scruffyLayout.classList.remove('revealed');
    if(!motionQuery.matches)await new Promise(r=>setTimeout(r,650));
    document.body.classList.remove('modal-open');
    await scruffyFlight(scruffySource.getBoundingClientRect(),scruffyFull.getBoundingClientRect(),true);
    scruffyDialog.close();scruffySource.classList.remove('taken');scruffyBusy=false;scruffyTrigger?.focus({preventScroll:true});
  }
  scruffySource.addEventListener('pointerenter',()=>showTooltip(scruffySource,'Scruffy Doo','',true));
  scruffySource.addEventListener('pointerleave',hideTooltip);
  scruffySource.addEventListener('focus',()=>showTooltip(scruffySource,'Scruffy Doo','',true));
  scruffySource.addEventListener('blur',hideTooltip);
  scruffySource.addEventListener('click',()=>openScruffy(scruffySource));
  scruffyClose.addEventListener('click',closeScruffy);
  scruffyDialog.addEventListener('cancel',e=>{e.preventDefault();closeScruffy();});
  $('browseButton').addEventListener('click',event=>openPanel($('indexDialog'),event.currentTarget));
  [$('aboutButton'),$('homeButton')].forEach(button=>button.addEventListener('click',()=>openPortrait(button)));
  document.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>closePanel($(button.dataset.close))));
  [$('indexDialog'),$('aboutDialog')].forEach(dialog=>{
    dialog.addEventListener('cancel',event=>{event.preventDefault();closePanel(dialog);});
    dialog.addEventListener('click',event=>{
      if(event.target!==dialog) return;
      const r=dialog.getBoundingClientRect();
      if(event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom) closePanel(dialog);
    });
  });

  $('customCoverButton')?.addEventListener('click',()=>{
    $('coverInput').value='';$('coverInput').click();
  });
  $('coverInput').addEventListener('change',()=>{
    const file=$('coverInput').files[0];
    if(!file || !activeItem) return;
    if(file.size>20*1024*1024) return toast('Please use a cover image under 20 MB for this preview.');
    if(!/\.(png|jpe?g|webp|svg)$/i.test(file.name)) return toast('Choose a PNG, JPG, WebP, or SVG cover image.');
    if(activeItem._previewUrl) URL.revokeObjectURL(activeItem._previewUrl);
    activeItem._previewUrl=URL.createObjectURL(file);activeItem.cover=activeItem._previewUrl;
    $('source-'+activeItem.id)?._deskObject?.refresh();
    if(activeKind==='book') {pageIndex=0;renderBook();} else renderDvd();
    toast('Your cover is loaded for this session. Send me the file to make it part of the finished site.');
  });

  function playSafely(video) {
    if(video.src) video.play().catch(()=>{});
  }
  function syncVideos() {
    if(!media) return;
    const state=media.getState();
    scene.classList.toggle('ambient-paused',state.paused || document.hidden || motionQuery.matches);
    const seasonSrc=content.media.seasons[$('seasonSelect').value];
    const assign=(video,canvas,src,enabled)=>{
      if(src && enabled) {
        if(video.dataset.source!==src) {video.src=src;video.dataset.source=src;}
        video.style.display='block';canvas.style.visibility='hidden';
        if(state.paused || document.hidden) video.pause();else playSafely(video);
      } else {video.pause();video.style.display='none';canvas.style.visibility='visible';}
    };
    assign($('windowVideo'),$('windowCanvas'),seasonSrc,true);
    const laptop=$('laptopVideo');
    if(laptop){if(state.paused || document.hidden || motionQuery.matches) laptop.pause();else playSafely(laptop);}
    $('motionButton').textContent=state.paused?'▷':'Ⅱ';
    $('motionButton').setAttribute('aria-pressed',String(state.paused));
    $('motionButton').setAttribute('aria-label',state.paused?'Resume ambient motion':'Pause ambient motion');
  }
  media=window.initSceneMedia({windowCanvas:$('windowCanvas'),motionQuery,onChannelChange:()=>syncVideos()});
  const now=new Date(),month=now.getMonth();
  const seasonalDefault=month===11||month<2?'winter':month<5?'spring':month<8?'summer':'autumn';
  $('seasonSelect').value='winter';
  function selectSeason() {
    media.setSeason($('seasonSelect').value);
    $('seasonGlyph').textContent=({autumn:'❧',winter:'❄',spring:'❀',summer:'☼'})[$('seasonSelect').value];
    syncVideos();
  }
  $('seasonSelect').addEventListener('change',selectSeason);
  $('motionButton').addEventListener('click',()=>{media.toggleMotion();syncVideos();});
  [$('windowVideo')].forEach(video=>video.addEventListener('error',()=>{
    video.style.display='none';
    $(video.id==='windowVideo'?'windowCanvas':'tvCanvas').style.visibility='visible';
    toast('The video could not be loaded. Showing the ambient demo instead.');
  }));
  document.addEventListener('visibilitychange',syncVideos);
  motionQuery.addEventListener('change',()=>{syncVideos();});
  selectSeason();
  syncVideos();
})();
