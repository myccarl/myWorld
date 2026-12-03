"""Bake GPU height/land masks for the shipped map's supported material variants.

Run with Python 3, Playwright and Chromium installed. --browser can select a
local Chrome executable. Only the generator needs Playwright; the game uses
the same WebGL fallback for other maps or a stale/missing cache.
"""
import argparse
import base64
import gzip
import json
import struct
import tempfile
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[3]
GAME = ROOT / 'game'


class GameFiles(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def do_GET(self):
        if urlsplit(self.path).path == '/__bake__':
            html = b'<script type="importmap">{"imports":{"three":"./vendor/three/three.module.min.js","three/addons/":"./vendor/three/addons/"}}</script>'
            self.send_response(200)
            self.send_header('Content-Type', 'text/html')
            self.end_headers()
            self.wfile.write(html)
        else:
            super().do_GET()


BUILD = """async ({lambert,styled})=>{
  const T=await import('three');
  const {loadWorld}=await import('./js/world/loader.js');
  const {dressHouses}=await import('./js/world/house_dress.js');
  const {terrainSignature}=await import('./js/world/terrain_masks.js');
  const {Ocean}=await import('./js/world/ocean.js');
  const {bakeTopMask}=await import('./js/world/grass.js');
  const world={renderer:new T.WebGLRenderer(),scene:new T.Scene(),qualityName:lambert?'low':'medium'};
  const res=await loadWorld('assets/town.glb',{lambert,dress:styled?dressHouses:null});
  world.scene.add(res.root);
  const sea=res.anchors.waters.find(m=>m.name==='water_sea')||res.anchors.waters[0];
  const sig=terrainSignature(res.walkables,sea.getWorldPosition(new T.Vector3()).y);
  if(!sig)throw Error("Unsupported dynamic geometry in terrain archive");
  const ocean=new Ocean({world,sea,walkables:res.walkables,tideProfile:res.tideProfile});
  const {px,...shore}=ocean.shore;
  const {px:grassPixels,...grass}=bakeTopMask(world,res.walkables);
  const bits=new Uint8Array(Math.ceil(grass.W*grass.H/8));
  for(let i=0;i<grass.W*grass.H;i++)if(grassPixels[i*4]>128)bits[i>>3]|=1<<(i&7);
  function encode(a){
    let chunks=[];for(let i=0;i<a.length;i+=16384)chunks.push(String.fromCharCode(...a.subarray(i,i+16384)));
    return btoa(chunks.join(''));
  }
  return {sig,shore,grass,pixels:encode(px),bits:encode(bits)};
}"""


def bake(browser_path):
    entries, payloads = {}, {}
    binary = bytearray()
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(GameFiles, directory=str(GAME))) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(executable_path=browser_path, args=['--enable-webgl', '--enable-unsafe-swiftshader'])
                variants = [('foundry', True, (False, True)), ('stylized', True, (False, True)),
                            ('real', False, (False,)), ('classic', False, (True,))]
                for look, styled, material_modes in variants:
                    for lambert in material_modes:
                        page = browser.new_page()
                        page.goto(f'http://127.0.0.1:{server.server_port}/__bake__?look={look}')
                        result = page.evaluate(BUILD, dict(lambert=lambert, styled=styled))
                        page.close()
                        entry = {}
                        for name, raw in [('shore', 'pixels'), ('grass', 'bits')]:
                            data = base64.b64decode(result[raw])
                            if data not in payloads:
                                payloads[data] = len(binary)
                                binary.extend(data)
                            entry[name] = dict(**result[name], offset=payloads[data])
                        entries[result['sig']] = entry
                        print(look, 'lambert', lambert, result['sig'], flush=True)
                browser.close()
        finally:
            server.shutdown()
    header = json.dumps({'version': 1, 'entries': entries}, separators=(',', ':'), sort_keys=True).encode()
    archive = gzip.compress(struct.pack('<I', len(header)) + header + binary, mtime=0)
    target = GAME / 'assets/shore/terrain_masks.bin.gz'
    with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as tmp:
        tmp.write(archive)
    Path(tmp.name).replace(target)
    print(target.name, len(archive), 'bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--browser', help='Path to a local Chromium or Chrome executable')
    bake(parser.parse_args().browser)
