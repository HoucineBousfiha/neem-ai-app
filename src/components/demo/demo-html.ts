import { DEMO_CSS, DEMO_DEFS, DEMO_SCENES } from "./demo-art";

// The "How Neem works" demo as one HTML page, shown in a WebView (app) or an iframe (website).
// demo-art.ts holds the six illustrated scenes; this file adds the header, the step segments, the
// theme colors and the player. The website keeps a copy of both files (website/components/demo/):
// change them in the app (src/components/demo/) and copy them over.

export type DemoStrings = Record<string, string>;

export type DemoOptions = {
  /** Every {{key}} in the scenes, plus title, steps, step1…step6, play and pause. */
  strings: DemoStrings;
  dark: boolean;
  rtl: boolean;
  lang: string;
  /** Room kept free around the content, in px (safe areas, a native close button at the header's end). */
  insets?: { top?: number; bottom?: number; end?: number };
  /** CSS color behind the page; `transparent` lets the native screen's backdrop show through. */
  background?: string;
  /** Start playing at once (app), or wait for a "neem-demo:play" message (website, when scrolled into view). */
  autoplay?: boolean;
};

// Milliseconds each scene plays before the next one.
const DURATIONS = [4600, 4800, 5200, 5600, 9800, 6600];

/** One full run of the tour, in seconds (shown like a video's running time). */
export const DEMO_SECONDS = Math.round(DURATIONS.reduce((sum, ms) => sum + ms, 0) / 1000);

const THEME = `
.demo{
  --n-page:#FAF8F2;--n-stage:#F1EDE2;--n-card:#FFFFFF;--n-card-warm:#F7F2E6;--n-track:#E4DECF;--n-line:#ECE6D8;
  --n-glow:#E3EBD6;--n-off:#D9D3C4;--n-forest:#1F4A33;--n-leaf:#3D6B47;--n-on-forest:#FAF8F2;--n-ai:#A9C29A;
  --n-heading:#1F4A33;--n-ink:#17251C;--n-body:#4A5A4F;--n-muted:#5C6B61;--n-leaf-ink:#3D6B47;
  --n-mark-bottle:#0B3A24;--n-mark-leaf-hi:#86BF74;--n-mark-leaf-lo:#1F6B40;--n-mark-moon-hi:#2E7A45;--n-mark-moon-lo:#0B3A24;
}
.dark .demo{
  --n-page:#0E1411;--n-stage:#151E19;--n-card:#1E2924;--n-card-warm:#1A241F;--n-track:#2D3934;--n-line:#34413A;
  --n-glow:#1E3A2A;--n-off:#3A4740;--n-forest:#2C744E;--n-leaf:#7FB08A;--n-on-forest:#F7F2E8;--n-ai:#B9D6AE;
  --n-heading:#F1ECE0;--n-ink:#F5F3EC;--n-body:#C3CBC5;--n-muted:#A7B0AA;--n-leaf-ink:#8FB898;
  --n-mark-bottle:#F5EEDC;--n-mark-leaf-hi:#BFE0A2;--n-mark-leaf-lo:#4E9A5C;--n-mark-moon-hi:#C9E4AE;--n-mark-moon-lo:#7DB874;
}
html,body{margin:0;height:100%;background:var(--bg);-webkit-text-size-adjust:100%;-webkit-tap-highlight-color:transparent}
.demo{height:100%;box-sizing:border-box;padding:var(--top) 16px var(--bottom);background:var(--bg);color:var(--n-ink);
  font-family:Inter,system-ui,-apple-system,sans-serif;display:flex;flex-direction:column;gap:12px;overflow:hidden;user-select:none;-webkit-user-select:none}
.hdr{display:flex;align-items:center;justify-content:space-between;gap:12px;height:44px;padding-inline-end:var(--end)}
.brand{display:flex;align-items:center;gap:8px;min-width:0}
.title{font-family:'Playfair Display',Georgia,serif;font-weight:600;font-size:20px;color:var(--n-heading);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ctl{display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;width:44px;height:44px;padding:0;border-radius:22px;
  border:1px solid var(--n-track);background:var(--n-card);cursor:pointer}
.ctl svg{fill:var(--n-heading)}
.ctl .i-play,.is-paused .ctl .i-pause{display:none}
.is-paused .ctl .i-play{display:block}
.ctl:focus-visible,.seg:focus-visible{outline:2px solid var(--n-leaf);outline-offset:2px}
.segs{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px}
.seg{display:flex;align-items:center;height:44px;margin:-10px 0;padding:0;border:0;background:none;cursor:pointer;border-radius:4px}
.track{display:block;width:100%;height:4px;border-radius:2px;background:var(--n-track);overflow:hidden}
.fill{display:block;height:4px;background:var(--n-leaf);transform:scaleX(0);transform-origin:left center}
[dir=rtl] .fill{transform-origin:right center}
.seg[data-state=done] .fill{transform:none}
.seg[data-state=active] .fill{background:var(--n-forest);animation:a-rail var(--dur) linear both}
.scenes{flex:1;min-height:0;display:flex}
.scene{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;gap:18px}
.scene[hidden]{display:none}
.stage{position:relative}
.art{width:100%;height:100%;max-width:400px;max-height:444px;direction:ltr}
.scene>div:not(.stage){flex-shrink:0}
.scene h2{font-size:clamp(24px,7.4vw,30px)!important;line-height:1.2!important}
.rtl-only{display:none}
[dir=rtl] .ltr-only{display:none}
[dir=rtl] .rtl-only{display:inline}
[dir=rtl] .tl{transform:translateX(360px) scaleX(-1)}
[dir=rtl] .scene [style*="letter-spacing"]{letter-spacing:0!important}
@media (max-height:700px){.scene{gap:12px}.scene p{font-size:15px!important;line-height:21px!important}}
`;

// Pause and resume keep the time left in the scene; tapping a segment jumps to that step.
const PLAYER = `
(function(){
  var D=${JSON.stringify(DURATIONS)};
  var root=document.querySelector('.demo');
  var scenes=[].slice.call(document.querySelectorAll('.scene'));
  var segs=[].slice.call(document.querySelectorAll('.seg'));
  var btn=document.querySelector('.ctl');
  var cur=0,playing=false,remaining=D[0],startedAt=0,timer;
  function sync(){
    root.classList.toggle('is-paused',!playing);
    btn.setAttribute('aria-label',playing?btn.dataset.pause:btn.dataset.play);
  }
  function arm(){
    clearTimeout(timer);
    if(!playing)return;
    startedAt=Date.now();
    timer=setTimeout(function(){show((cur+1)%scenes.length,true)},remaining);
  }
  function paint(){
    // Hiding every scene and forcing a layout restarts the CSS animations of the one shown next.
    scenes.forEach(function(s){s.hidden=true});
    segs.forEach(function(s){s.removeAttribute('data-state')});
    void root.offsetWidth;
    scenes[cur].hidden=false;
    segs.forEach(function(s,i){
      s.style.setProperty('--dur',D[i]+'ms');
      s.setAttribute('data-state',i<cur?'done':i===cur?'active':'todo');
      s.setAttribute('aria-current',i===cur?'step':'false');
    });
  }
  function show(i,play){
    cur=i;remaining=D[i];paint();
    if(play){playing=true;sync()}
    arm();
  }
  function toggle(){
    if(playing){
      clearTimeout(timer);
      remaining=Math.max(300,remaining-(Date.now()-startedAt));
      playing=false;
    }else playing=true;
    sync();arm();
  }
  btn.addEventListener('click',toggle);
  segs.forEach(function(s,i){s.addEventListener('click',function(){show(i,true)})});
  window.addEventListener('message',function(e){
    if(e.data==='neem-demo:play'&&!playing)toggle();
    if(e.data==='neem-demo:pause'&&playing)toggle();
  });
  paint();sync();
  // Ready once the fonts are in (at most 1.5 s, e.g. offline): tell the app or the page around it,
  // which shows a skeleton until then, and start playing only now so step 1 isn't missed.
  var started=false;
  function start(){
    if(started)return;
    started=true;
    if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage('neem-demo:ready');
    else if(window.parent!==window)window.parent.postMessage('neem-demo:ready','*');
    if(root.dataset.autoplay==='true'&&!playing)toggle();
  }
  (document.fonts?document.fonts.ready:Promise.resolve()).then(function(){requestAnimationFrame(start)});
  setTimeout(start,1500);
})();
`;

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const MARK = `<svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><use href="#d-mark" width="26" height="26"></use></svg>`;
const PAUSE = `<svg class="i-pause" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="4" width="5" height="16" rx="1.5"></rect><rect x="14" y="4" width="5" height="16" rx="1.5"></rect></svg>`;
// Playback icons keep their direction in RTL, like media controls everywhere.
const PLAY = `<svg class="i-play" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5V19.5L19 12Z"></path></svg>`;

export function buildDemoHtml({ strings, dark, rtl, lang, insets = {}, background, autoplay = true }: DemoOptions) {
  const fill = (markup: string) => markup.replace(/\{\{(\w+)\}\}/g, (_, key: string) => escapeHtml(strings[key] ?? key));
  const segments = DURATIONS.map(
    (_, i) => `<button type="button" class="seg" aria-label="{{step${i + 1}}}"><span class="track"><span class="fill"></span></span></button>`,
  ).join("");
  const vars = [
    `--top:${insets.top ?? 0}px`,
    `--bottom:${insets.bottom ?? 0}px`,
    `--end:${insets.end ?? 0}px`,
    `--bg:${background ?? "var(--n-page)"}`,
  ].join(";");

  const body = fill(
    `<div class="demo" data-autoplay="${autoplay}" style="${vars}">${DEMO_DEFS}` +
      `<header class="hdr"><div class="brand">${MARK}<span class="title">{{title}}</span></div>` +
      `<button type="button" class="ctl" data-play="{{play}}" data-pause="{{pause}}" aria-label="{{pause}}">${PAUSE}${PLAY}</button></header>` +
      `<nav class="segs" aria-label="{{steps}}">${segments}</nav>` +
      `<div class="scenes">${DEMO_SCENES}</div></div>`,
  );

  return `<!doctype html><html lang="${lang}" dir="${rtl ? "rtl" : "ltr"}" class="${dark ? "dark" : ""}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@500;600&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>${DEMO_CSS}${THEME}</style></head><body>${body}<script>${PLAYER}</script></body></html>`;
}
