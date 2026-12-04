"""Rebuild the static RGBA16F window reflection using the game's own renderer."""
import argparse
import base64
import gzip
import struct
from pathlib import Path
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("--origin", default="http://127.0.0.1:18768")
parser.add_argument("--chrome", default=r"C:/Program Files/Google/Chrome/Application/chrome.exe")
args = parser.parse_args()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=args.chrome, args=["--no-proxy-server"])
    page = browser.new_page()
    page.route("**/_bake_window", lambda r: r.fulfill(content_type="text/html", body="""
      <script type="importmap">{"imports":{"three":"/vendor/three/three.module.min.js"}}</script>"""))
    page.goto(args.origin.rstrip("/") + "/_bake_window")
    width, height, raw = page.evaluate("""async()=>{
      const T=await import('three'),{bakeWeighProbe}=await import('/js/world/weigh_lighting.js');
      const r=new T.WebGLRenderer(),rt=bakeWeighProbe(r);
      const pixels=new Uint16Array(rt.width*rt.height*4);
      r.readRenderTargetPixels(rt,0,0,rt.width,rt.height,pixels);
      if(!pixels.some((x,i)=>i%4!==3 && x!==0))throw Error('Empty reflection');
      const bytes=new Uint8Array(pixels.buffer);let str='';
      for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));
      return [rt.width,rt.height,btoa(str)];
    }""")
    browser.close()
out = Path(__file__).resolve().parents[3] / "game/assets/shore/weigh_window_ibl.bin.gz"
out.write_bytes(gzip.compress(b"GWIB" + struct.pack("<II", width, height) + base64.b64decode(raw), mtime=0))
print(width, height, out.stat().st_size, out)
