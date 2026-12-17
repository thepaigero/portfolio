"""Build the self-contained prototype. No dependencies; no network requests.

Paige does not need to run this. The ready-to-open HTML is included in the kit.
"""
from pathlib import Path
import base64
import mimetypes

ROOT = Path(__file__).resolve().parent
data_uri = 'data:image/png;base64,' + base64.b64encode((ROOT/'assets/desk.png').read_bytes()).decode('ascii')
html = (ROOT/'index.html').read_text()
tv_uri='data:image/png;base64,'+base64.b64encode((ROOT/'assets/television.png').read_bytes()).decode('ascii')
css = (ROOT/'styles.css').read_text().replace('assets/desk.png',data_uri).replace('assets/television.png',tv_uri)
html = html.replace('<link rel="stylesheet" href="styles.css">','<style>\n'+css+'\n</style>')
html = html.replace('src="assets/desk.png"','src="'+data_uri+'"')
html=html.replace('src="assets/television.png"','src="'+tv_uri+'"')
for name in ['portrait-shelf.webp','portrait-full.webp','portrait-bio.webp','ivy.webp','scruffy-shelf.webp','scruffy-full.webp','scruffy-bio.webp','candle.webp']:
    uri='data:image/webp;base64,'+base64.b64encode((ROOT/'assets'/name).read_bytes()).decode('ascii')
    html=html.replace('src="assets/'+name+'"','src="'+uri+'"')
html=html.replace('assets/laptop-steep-dreams.mp4','data:video/mp4;base64,'+base64.b64encode((ROOT/'assets/laptop-steep-dreams.mp4').read_bytes()).decode('ascii'))
for script in ['content.js','objects.js','media.js','app.js']:
    js = (ROOT/script).read_text().replace('</script','<\\/script')
    if script == 'content.js':
        video=ROOT/'assets/window-winter.mp4'
        js=js.replace('assets/window-winter.mp4','data:video/mp4;base64,'+base64.b64encode(video.read_bytes()).decode('ascii'))
        # Keep finished artwork available when the single HTML is opened offline.
        for asset in sorted((ROOT/'assets').rglob('*')) if (ROOT/'assets/books').exists() else []:
            if asset.suffix.lower() in {'.png','.jpg','.jpeg','.webp','.svg'}:
                mime=mimetypes.guess_type(asset.name)[0] or 'application/octet-stream'
                uri='data:'+mime+';base64,'+base64.b64encode(asset.read_bytes()).decode('ascii')
                js=js.replace(asset.relative_to(ROOT).as_posix(),uri)
    html = html.replace('<script src="'+script+'"></script>','<script>\n'+js+'\n</script>')
out=ROOT/'Page-by-Paige.html'
out.write_text(html)
print(f'Built {out.name}: {out.stat().st_size:,} bytes')
