"""Capture the shipping ledger shot at the approved reading pose (Playwright/Chrome)."""
import argparse
import base64
import json
from pathlib import Path

from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("out", type=Path)
parser.add_argument("--origin", default="http://127.0.0.1:18768")
parser.add_argument("--chrome", default=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
args = parser.parse_args()
args.out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=args.chrome, args=["--no-proxy-server"])
    page = browser.new_page(viewport={"width": 960, "height": 480}, device_scale_factor=2,
                            is_mobile=True, has_touch=True)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and
            not m.location.get("url", "").endswith(("favicon.ico", "voice/index.json")) else None)

    page.add_init_script("""
      localStorage.setItem('fengting:settings',JSON.stringify({textSpeed:'instant',sound:false}));
      let seed=3127;Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
      function watch(){
        const w=window.__world3d?.world,s=w?.storyStage;
        if(!s){requestAnimationFrame(watch);return;}
        const render=s.render.bind(s);let t=0;
        s.render=dt=>{
          render(dt);
          if(s.cue==='ledger'&&document.querySelector('#text')?.textContent.includes('二十七只袋')){
            t+=dt;
            if(t>=1.52){w.stop();window.stillLocked=true;}
          }
        };
      }
      requestAnimationFrame(watch);
    """)
    page.goto(args.origin.rstrip("/") + "/?mode=3d&quality=medium&excerpt=greylock&moment=ledger",
              wait_until="domcontentloaded")
    page.wait_for_function("window.stillLocked", timeout=120000)
    image, metrics = page.evaluate("""()=>{
      const w=__world3d.world,stage=w.storyStage,canvas=w.renderer.domElement;
      stage.render(0);
      return [canvas.toDataURL('image/png').split(',')[1],
        {tier:w.qualityName,ratio:w.renderer.getPixelRatio(),size:[canvas.width,canvas.height]}];
    }""")
    if errors:
        raise RuntimeError(errors)
    (args.out / "after.png").write_bytes(base64.b64decode(image))
    print(json.dumps(metrics, ensure_ascii=False))
    browser.close()
