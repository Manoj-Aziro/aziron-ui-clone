// Canvas Studio "building your app" state — shown in the preview while the agent is still
// generating the app (pod provisioning / dev server booting / app route still 404ing).
// Skeleton dashboard background + a top progress bar & diagonal shimmer (your app taking shape),
// a Branded Orbit Aziron mark, and a build-log that resolves to "dev server :9301 live". Pure CSS,
// token-driven (light + dark), scoped under .cb-root, and honors prefers-reduced-motion.

const CSS = `
.cb-root{position:absolute;inset:0;width:100%;height:100%;font-family:var(--font-sans,'Inter',system-ui,-apple-system,sans-serif);color:var(--foreground);background:var(--background);overflow:hidden;}

/* top indeterminate progress bar */
.cb-root .cb-prog{position:absolute;top:0;left:0;right:0;height:3px;background:color-mix(in oklch,var(--muted) 70%,transparent);overflow:hidden;z-index:5;}
.cb-root .cb-prog::after{content:"";position:absolute;top:0;left:0;height:100%;width:38%;border-radius:0 3px 3px 0;
  background:linear-gradient(90deg,transparent,var(--primary),color-mix(in oklch,var(--primary) 50%,transparent));
  animation:cb-prog 1.7s cubic-bezier(.65,.05,.36,1) infinite;will-change:transform;}
@keyframes cb-prog{0%{transform:translateX(-105%)}100%{transform:translateX(330%)}}

/* ===== Skeleton Dashboard background (p1) ===== */
.cb-root .cb-skel{position:absolute;inset:18px;display:grid;grid-template-rows:auto auto 1fr;gap:15px;}
.cb-root .cb-sk{display:block;background:var(--muted);border-radius:6px;position:relative;overflow:hidden;animation:cb-breathe2 2.8s ease-in-out infinite;}
.cb-root .cb-sk-head{display:flex;align-items:center;gap:12px;}
.cb-root .cb-sk-logo{width:34px;height:34px;flex:none;border-radius:10px;}
.cb-root .cb-sk-tcol{display:flex;flex-direction:column;gap:7px}
.cb-root .cb-sk-title{width:152px;height:12px;border-radius:5px}
.cb-root .cb-sk-sub{width:96px;height:8px;border-radius:5px;opacity:.7}
.cb-root .cb-sk-sp{flex:1}
.cb-root .cb-sk-chip{width:120px;height:26px;border-radius:8px;opacity:.85}
.cb-root .cb-sk-av{width:30px;height:30px;border-radius:50%}
.cb-root .cb-sk-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}
.cb-root .cb-tile{background:var(--background);border:1px solid var(--border);border-radius:var(--radius);padding:13px;display:flex;flex-direction:column;gap:9px;opacity:0;transform:translateY(10px) scale(.985);animation:cb-rise2 4.8s cubic-bezier(.22,1,.36,1) infinite;animation-delay:var(--cb-d)}
.cb-root .cb-tile .l{width:62%;height:8px;border-radius:4px;opacity:.7}
.cb-root .cb-tile .v{width:50%;height:18px;border-radius:6px;background:var(--accent)}
.cb-root .cb-tile .t{width:38%;height:8px;border-radius:4px;opacity:.55}
.cb-root .cb-sk-main{display:grid;grid-template-columns:1.7fr 1fr;gap:14px;min-height:0}
.cb-root .cb-sk-chart,.cb-root .cb-sk-side{border:1px solid var(--border);border-radius:12px;background:var(--card);padding:15px;display:flex;flex-direction:column;gap:13px;overflow:hidden}
.cb-root .cb-sk-chhead{display:flex;align-items:center;justify-content:space-between}
.cb-root .cb-sk-ctitle{width:130px;height:11px;border-radius:5px}
.cb-root .cb-sk-cleg{width:78px;height:9px;border-radius:5px;opacity:.6}
.cb-root .cb-bars{flex:1;display:flex;align-items:flex-end;gap:9px;min-height:104px}
.cb-root .cb-bar{flex:1;height:var(--cb-h);min-height:8px;border-radius:6px 6px 3px 3px;background:linear-gradient(180deg,var(--primary) 0%,var(--accent) 130%);transform-origin:bottom center;transform:scaleY(.18);opacity:.55;animation:cb-grow 4.8s cubic-bezier(.22,1,.36,1) infinite;animation-delay:var(--cb-d)}
.cb-root .cb-sk-stitle{width:58%;height:10px;border-radius:5px}
.cb-root .cb-sk-row{display:flex;align-items:center;gap:10px}
.cb-root .cb-sk-dot{width:22px;height:22px;border-radius:7px;flex:none}
.cb-root .cb-sk-line{flex:1;height:9px;border-radius:5px}
.cb-root .cb-sk-line.short{max-width:62%}
.cb-root .cb-shim{position:absolute;inset:0;pointer-events:none;background:linear-gradient(105deg,transparent 32%,color-mix(in oklab,var(--primary) 15%,transparent) 46%,color-mix(in oklab,#fff 48%,transparent) 50%,color-mix(in oklab,var(--primary) 15%,transparent) 54%,transparent 68%);background-size:260% 100%;mix-blend-mode:plus-lighter;animation:cb-shim 3s linear infinite}
@keyframes cb-shim{0%{background-position:140% 0}100%{background-position:-140% 0}}
@keyframes cb-breathe2{0%,100%{opacity:1}50%{opacity:.64}}
@keyframes cb-rise2{0%,74%,100%{opacity:0;transform:translateY(10px) scale(.985)}10%,64%{opacity:1;transform:translateY(0) scale(1)}}
@keyframes cb-grow{0%,74%,100%{transform:scaleY(.16);opacity:.4}14%,64%{transform:scaleY(1);opacity:.9}}

/* center focus glass card */
.cb-root .cb-focus{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);z-index:6;
  display:grid;grid-template-columns:auto 1px 1fr;align-items:center;gap:24px;
  width:min(820px,calc(100% - 44px));padding:26px 32px;
  background:color-mix(in oklch,var(--card) 82%,transparent);backdrop-filter:blur(12px) saturate(1.1);
  border:1px solid color-mix(in oklch,var(--primary) 18%,var(--border));border-radius:18px;
  box-shadow:0 24px 60px -22px color-mix(in oklch,var(--primary) 30%,transparent),var(--shadow-lg);}
.cb-root .cb-divider{align-self:stretch;width:1px;background:linear-gradient(var(--border),transparent);}

/* left: orbit + headline */
.cb-root .cb-left{display:flex;flex-direction:column;align-items:center;gap:16px;width:188px;}
.cb-root .cb-orbit{position:relative;width:150px;height:150px;display:flex;align-items:center;justify-content:center;}
.cb-root .cb-glow{position:absolute;width:120px;height:120px;border-radius:50%;background:radial-gradient(circle,color-mix(in oklch,var(--primary) 40%,transparent),transparent 68%);filter:blur(6px);animation:cb-breathe 4s ease-in-out infinite;}
.cb-root .cb-ring{position:absolute;top:50%;left:50%;border:1px solid color-mix(in oklch,var(--primary) 38%,transparent);border-radius:50%;}
.cb-root .cb-ring::after{content:"";position:absolute;top:-3px;left:50%;width:6px;height:6px;margin-left:-3px;border-radius:50%;background:var(--primary);box-shadow:0 0 8px 1px color-mix(in oklch,var(--primary) 70%,transparent);}
.cb-root .cb-ring.r1{width:150px;height:150px;margin:-75px 0 0 -75px;animation:cb-spin1 7s linear infinite;}
.cb-root .cb-ring.r2{width:124px;height:124px;margin:-62px 0 0 -62px;border-style:dashed;border-color:color-mix(in oklch,var(--primary) 26%,transparent);animation:cb-spin2 10s linear infinite reverse;}
.cb-root .cb-ring.r3{width:138px;height:138px;margin:-69px 0 0 -69px;animation:cb-spin3 13s linear infinite;}
@keyframes cb-spin1{from{transform:rotateX(72deg) rotateZ(0)}to{transform:rotateX(72deg) rotateZ(360deg)}}
@keyframes cb-spin2{from{transform:rotateX(66deg) rotateY(36deg) rotateZ(0)}to{transform:rotateX(66deg) rotateY(36deg) rotateZ(360deg)}}
@keyframes cb-spin3{from{transform:rotateX(62deg) rotateY(-42deg) rotateZ(0)}to{transform:rotateX(62deg) rotateY(-42deg) rotateZ(360deg)}}
@keyframes cb-breathe{0%,100%{transform:scale(.92);opacity:.55}50%{transform:scale(1.08);opacity:.9}}
/* the Aziron logo card */
.cb-root .cb-logo{position:relative;z-index:2;width:64px;height:64px;border-radius:17px;display:grid;place-items:center;
  background:var(--card);border:1px solid color-mix(in oklch,var(--primary) 30%,var(--border));
  box-shadow:0 10px 26px -8px color-mix(in oklch,var(--primary) 45%,transparent);animation:cb-bob 4.2s ease-in-out infinite;}
@keyframes cb-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
.cb-root .cb-amark{width:34px;height:34px;display:block;}
.cb-root .cb-headline{font-size:18px;font-weight:700;letter-spacing:-.01em;text-align:center;display:flex;align-items:baseline;gap:1px;}
.cb-root .cb-dots i{font-style:normal;opacity:0;animation:cb-dots 1.4s steps(1,end) infinite;}
.cb-root .cb-dots i:nth-child(2){animation-delay:.2s}
.cb-root .cb-dots i:nth-child(3){animation-delay:.4s}
@keyframes cb-dots{0%,100%{opacity:.2}40%{opacity:1}}

/* right: build log terminal */
.cb-root .cb-term{font-family:var(--font-mono,'Space Mono',ui-monospace,monospace);font-size:12.5px;line-height:1.5;width:100%;min-width:0;}
.cb-root .cb-row{display:flex;align-items:center;gap:10px;padding:2.5px 0;white-space:nowrap;animation:cb-rise .5s ease both;}
.cb-root .cb-row .g{flex:0 0 12px;text-align:center;font-weight:700;}
.cb-root .cb-row .g.ok{color:var(--success)}
.cb-root .cb-row .g.run{color:var(--primary);animation:cb-runpulse 1.1s ease-in-out infinite}
.cb-root .cb-row .g.arr{color:var(--primary)}
.cb-root .cb-row .g.pr{color:var(--muted-foreground)}
.cb-root .cb-row .tx{color:var(--foreground);overflow:hidden;text-overflow:ellipsis}
.cb-root .cb-row .tx b{font-weight:700}
.cb-root .cb-row.muted .tx{color:var(--muted-foreground)}
.cb-root .cb-row .num{color:var(--muted-foreground)}
.cb-root .cb-row .prim{color:var(--primary);font-weight:700}
.cb-root .cb-row .okc{color:var(--success);font-weight:700}
.cb-root .cb-row.live{animation:cb-rise .5s ease both, cb-livepop 2.6s ease-in-out .9s infinite}
.cb-root .cb-row .minibar{display:inline-block;width:80px;height:5px;border-radius:3px;background:color-mix(in oklch,var(--muted-foreground) 22%,transparent);overflow:hidden;vertical-align:middle;position:relative}
.cb-root .cb-row .minibar::after{content:"";position:absolute;inset:0;width:40%;border-radius:3px;background:var(--primary);animation:cb-mini 1.4s ease-in-out infinite}
.cb-root .cb-caret{display:flex;align-items:center;gap:8px;padding-top:3px}
.cb-root .cb-caret .g{flex:0 0 12px;text-align:center;color:var(--primary);font-weight:700}
.cb-root .cb-caret .blk{display:inline-block;width:8px;height:15px;background:var(--primary);border-radius:1px;animation:cb-blink 1s steps(1) infinite}
@keyframes cb-rise{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
@keyframes cb-blink{50%{opacity:0}}
@keyframes cb-mini{0%{transform:translateX(-100%)}100%{transform:translateX(250%)}}
@keyframes cb-runpulse{0%,100%{opacity:.4}50%{opacity:1}}
@keyframes cb-livepop{0%,100%{filter:none}50%{filter:drop-shadow(0 0 6px color-mix(in oklch,var(--success) 55%,transparent))}}

/* stagger terminal rows */
.cb-root .cb-row:nth-child(1){animation-delay:.05s}
.cb-root .cb-row:nth-child(2){animation-delay:.15s}
.cb-root .cb-row:nth-child(3){animation-delay:.25s}
.cb-root .cb-row:nth-child(4){animation-delay:.35s}
.cb-root .cb-row:nth-child(5){animation-delay:.45s}
.cb-root .cb-row:nth-child(6){animation-delay:.55s}
.cb-root .cb-row:nth-child(7){animation-delay:.65s}

@media (max-width:760px){
  .cb-root .cb-focus{grid-template-columns:1fr;gap:18px}
  .cb-root .cb-divider{display:none}
  .cb-root .cb-left{width:auto}
}
@media (prefers-reduced-motion:reduce){
  .cb-root *{animation-duration:0s!important;animation-iteration-count:1!important}
  .cb-root .cb-tile{opacity:1!important;transform:none!important}
  .cb-root .cb-bar{transform:scaleY(1)!important;opacity:.85!important}
}
`;

const MARKUP = `<style>${CSS}</style><div class="cb-root" role="status" aria-label="Building your app">
        <div class="cb-prog"></div>

        <!-- Skeleton Dashboard background (p1) -->
        <div class="cb-skel" aria-hidden="true">
          <div class="cb-sk-head">
            <span class="cb-sk cb-sk-logo"></span>
            <span class="cb-sk-tcol"><span class="cb-sk cb-sk-title"></span><span class="cb-sk cb-sk-sub"></span></span>
            <span class="cb-sk-sp"></span>
            <span class="cb-sk cb-sk-chip"></span><span class="cb-sk cb-sk-av"></span>
          </div>
          <div class="cb-sk-kpis">
            <div class="cb-tile" style="--cb-d:0s"><span class="cb-sk l"></span><span class="cb-sk v"></span><span class="cb-sk t"></span></div>
            <div class="cb-tile" style="--cb-d:.15s"><span class="cb-sk l"></span><span class="cb-sk v"></span><span class="cb-sk t"></span></div>
            <div class="cb-tile" style="--cb-d:.3s"><span class="cb-sk l"></span><span class="cb-sk v"></span><span class="cb-sk t"></span></div>
            <div class="cb-tile" style="--cb-d:.45s"><span class="cb-sk l"></span><span class="cb-sk v"></span><span class="cb-sk t"></span></div>
          </div>
          <div class="cb-sk-main">
            <div class="cb-sk-chart">
              <div class="cb-sk-chhead"><span class="cb-sk cb-sk-ctitle"></span><span class="cb-sk cb-sk-cleg"></span></div>
              <div class="cb-bars">
                <span class="cb-bar" style="--cb-h:46%;--cb-d:0s"></span>
                <span class="cb-bar" style="--cb-h:68%;--cb-d:.08s"></span>
                <span class="cb-bar" style="--cb-h:40%;--cb-d:.16s"></span>
                <span class="cb-bar" style="--cb-h:84%;--cb-d:.24s"></span>
                <span class="cb-bar" style="--cb-h:56%;--cb-d:.32s"></span>
                <span class="cb-bar" style="--cb-h:73%;--cb-d:.4s"></span>
                <span class="cb-bar" style="--cb-h:50%;--cb-d:.48s"></span>
                <span class="cb-bar" style="--cb-h:90%;--cb-d:.56s"></span>
                <span class="cb-bar" style="--cb-h:62%;--cb-d:.64s"></span>
                <span class="cb-bar" style="--cb-h:44%;--cb-d:.72s"></span>
              </div>
            </div>
            <div class="cb-sk-side">
              <span class="cb-sk cb-sk-stitle"></span>
              <div class="cb-sk-row"><span class="cb-sk cb-sk-dot"></span><span class="cb-sk cb-sk-line"></span></div>
              <div class="cb-sk-row"><span class="cb-sk cb-sk-dot"></span><span class="cb-sk cb-sk-line short"></span></div>
              <div class="cb-sk-row"><span class="cb-sk cb-sk-dot"></span><span class="cb-sk cb-sk-line"></span></div>
              <div class="cb-sk-row"><span class="cb-sk cb-sk-dot"></span><span class="cb-sk cb-sk-line short"></span></div>
            </div>
          </div>
          <div class="cb-shim"></div>
        </div>

        <!-- center focus card -->
        <div class="cb-focus">
          <div class="cb-left">
            <div class="cb-orbit">
              <span class="cb-glow"></span>
              <span class="cb-ring r1"></span>
              <span class="cb-ring r2"></span>
              <span class="cb-ring r3"></span>
              <div class="cb-logo"><svg class="cb-amark" viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="cbA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="color-mix(in oklch, var(--primary) 72%, white)"/><stop offset="1" stop-color="var(--primary)"/></linearGradient></defs><path d="M20 7 L32.5 33 L25.6 33 L20 19.8 L14.4 33 L7.5 33 Z" fill="url(#cbA)"/></svg></div>
            </div>
            <div class="cb-headline">Building your app<span class="cb-dots"><i>.</i><i>.</i><i>.</i></span></div>
          </div>

          <div class="cb-divider"></div>

          <div class="cb-term">
            <div class="cb-row"><span class="g pr">&gt;</span><span class="tx">aziron studio · provisioning workspace</span></div>
            <div class="cb-row"><span class="g ok">✓</span><span class="tx">seed: <b>canvas-starter</b> @1.4.0 fetched</span></div>
            <div class="cb-row"><span class="g ok">✓</span><span class="tx">dependencies installed · <span class="num">248 pkgs · 6.2s</span></span></div>
            <div class="cb-row muted"><span class="g run">⠿</span><span class="tx">vite build · transforming modules <span class="num">(142/142)</span></span><span class="minibar"></span></div>
            <div class="cb-row"><span class="g ok">✓</span><span class="tx">bundle ready · routes registered</span></div>
            <div class="cb-row live"><span class="g arr">→</span><span class="tx"><span class="prim">dev server :9301 live</span> <span class="okc">✓</span></span></div>
            <div class="cb-caret"><span class="g">$</span><span class="blk"></span></div>
          </div>
        </div>
      </div>`;

export default function CanvasBuildingState({ className = 'relative h-full w-full' }) {
  // Static, presentational, CSS-only animation — safe to inject as raw HTML (no user input).
  return <div className={className} dangerouslySetInnerHTML={{ __html: MARKUP }} />;
}
