"""Check walnut registration against the actual background's transparent holes."""
from pathlib import Path
from PIL import Image
import json, subprocess

root=Path(__file__).resolve().parent.parent
js="""
const fs=require('fs'),vm=require('vm');const c={window:{}};vm.createContext(c);
for(const file of ['content.js','objects.js'])vm.runInContext(fs.readFileSync(file,'utf8'),c);
const d=c.window.PAIGE_CONTENT,m=c.window.PAIGE_OBJECT_GEOMETRY;
console.log(JSON.stringify({layout:d.sceneLayout,feet:d.books.map(i=>m.vertices(i.geometry,0).slice(2,4))}));
"""
data=json.loads(subprocess.check_output(['node','-e',js],cwd=root,text=True))
layout=data['layout']
desk=Image.open(root/'assets/desk.png').convert('RGBA')
holes=desk.getchannel('A').point(lambda a:255 if a<128 else 0)
window=holes.crop((600,0,2048,1152)).getbbox()
window=(window[0]+600,window[1],window[2]+600,window[3])
tv=holes.crop((0,300,600,800)).getbbox()
tv=(tv[0],tv[1]+300,tv[2],tv[3]+300)
w=layout['window']
assert w['left']<=window[0] and w['top']<=window[1]
assert w['left']+w['width']>=window[2] and w['top']+w['height']>=window[3]

frame=Image.open(root/'assets/television.png').convert('RGBA')
screen=frame.getchannel('A').point(lambda a:255 if a<128 else 0).getbbox()
t=layout['television']
mapped=((104+screen[0])*t['scaleX']+t['translateX'],(480+screen[1])*t['scaleY']+t['translateY'],(104+screen[2])*t['scaleX']+t['translateX'],(480+screen[3])*t['scaleY']+t['translateY'])
assert max(abs(a-b) for a,b in zip(mapped,tv))<1,'TV frame and controls must align with the new screen hole'
for pair in data['feet']:
 for foot in pair:
  assert desk.getpixel((round(foot['x']),round(foot['y'])))[3]>250,'Books must sit on the desk, not within the transparent window'
first=data['feet'][0][1]
assert abs(first['x']-637)<2 and abs(first['y']-917)<2,'Retain the book group at the window corner in the wider view'
print('PASS: walnut window coverage, TV opening alignment, and book placement on the desk.')
