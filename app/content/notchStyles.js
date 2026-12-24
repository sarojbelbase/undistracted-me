/**
 * The notch lives inside other people's pages, so it cannot read the app's
 * stylesheet. It carries its own tokens: ink, hairline, surface and the app's
 * accent, which arrives from the theme mirror (`um_notch_theme`). Raw colors live
 * only in the two sets below, dark first.
 *
 * Sizes sit on a grid of 4 and match `LAYOUT` in notchModel.js, which packs the
 * strip without measuring it. `:where()` keeps the resets weaker than any class.
 */
export const NOTCH_CSS = `
.n{--accent:#7bc8a4;--on-accent:#0b1410;--amber:#e8a94a;--rose:#f0788c;--emerald:#5dd6a2;--sky:#7cc4f5;
--ink:#f1efea;--dim:rgba(241,239,234,.64);--line:rgba(255,255,255,.13);--hover:rgba(255,255,255,.08);--press:rgba(255,255,255,.14);
--surface:color-mix(in oklab,var(--accent) 5%,#141312);--pop:#1b1a18;--tile:#e7e5df;--tile-ink:#1a1917;--shadow:rgba(0,0,0,.5);
--ease:cubic-bezier(.23,1,.32,1);--rh:48px;--b:32px;
position:absolute;inset:0;z-index:5;overflow:clip;pointer-events:none;color:var(--ink);
font:500 12px/16px 'Google Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;-webkit-font-smoothing:antialiased;user-select:none}
.n[data-theme=light]{--amber:#9a5a06;--rose:#bf3a52;--emerald:#17784b;--sky:#1d6fb0;
--ink:#1c1b19;--dim:rgba(28,27,25,.66);--line:rgba(28,27,25,.13);--hover:rgba(28,27,25,.06);--press:rgba(28,27,25,.11);
--surface:color-mix(in oklab,var(--accent) 3%,#fdfcfa);--pop:#fdfcfa;--tile:#ebe8e1;--tile-ink:#1c1b19;--shadow:rgba(40,30,10,.22)}
:where(.n *){box-sizing:border-box;margin:0}
:where(.n) :where(button,a,input){all:unset;box-sizing:border-box;cursor:pointer}
.n [hidden]{display:none!important}
.n svg{display:block;flex:none}
:where(.n) :focus-visible{outline:2px solid var(--ink);outline-offset:-2px}

.n-hit{position:absolute;pointer-events:auto;padding:0 10px 10px;cursor:default}
.n[data-edge=top] .n-hit{top:0;left:50%;transform:translateX(-50%)}
.n[data-edge=bottom] .n-hit{bottom:0;left:50%;transform:translateX(-50%);padding:10px 10px 0}
.n[data-edge=left] .n-hit{left:0;top:calc(50% - 34px);padding:10px 10px 10px 0}
.n[data-edge=right] .n-hit{right:0;top:calc(50% - 34px);padding:10px 0 10px 10px}

.n-shell{--r:4px;position:relative;width:var(--w);height:var(--h);overflow:clip;background:var(--surface);
border-radius:0 0 var(--r) var(--r);box-shadow:inset 0 0 0 1px var(--line),0 6px 16px -8px var(--shadow);
transition:width .18s var(--ease),height .18s var(--ease),background .12s ease}
.n[data-edge=bottom] .n-shell{border-radius:var(--r) var(--r) 0 0}
.n[data-edge=left] .n-shell{border-radius:0 var(--r) var(--r) 0}
.n[data-edge=right] .n-shell{border-radius:var(--r) 0 0 var(--r)}
.n:not([data-view=rest]) .n-shell{--r:10px}
.n[data-view=rest] .n-shell{background:color-mix(in srgb,var(--ink) 42%,var(--surface));box-shadow:0 0 0 1px color-mix(in srgb,var(--surface) 70%,transparent)}
.n[data-view=rest] .n-hit:hover .n-shell{background:color-mix(in srgb,var(--ink) 64%,var(--surface))}

.n-tab{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;transition:opacity .12s ease}
.n:not([data-view=rest],[data-view=peek]) .n-tab{opacity:0;pointer-events:none}
.n-tab:focus-visible{outline-offset:-1px}
.n-tin{display:inline-flex;align-items:center;gap:8px;width:max-content;max-width:360px;padding:0 12px 0 10px;white-space:nowrap}
.n[data-view=rest] .n-tin{display:none}
.n-tin .n-t{max-width:240px}.n-tin .n-s{max-width:160px}
.n-dot{position:absolute;width:10px;height:10px;border-radius:50%;background:var(--accent);border:2px solid var(--surface);opacity:0;transition:opacity .12s ease;pointer-events:none}
.n[data-view=rest][data-unread] .n-dot{opacity:1}
.n[data-edge=top] .n-dot{top:1px;right:4px}.n[data-edge=bottom] .n-dot{bottom:1px;right:4px}
.n[data-edge=left] .n-dot{left:1px;top:4px}.n[data-edge=right] .n-dot{right:1px;top:4px}

.n-strip{position:absolute;display:flex;flex-direction:column;opacity:0;pointer-events:none;transition:opacity .1s ease}
.n[data-edge=top] .n-strip{top:0;left:50%;transform:translateX(-50%)}
.n[data-edge=bottom] .n-strip{bottom:0;left:50%;transform:translateX(-50%);flex-direction:column-reverse}
.n[data-edge=left] .n-strip{top:0;left:0}
.n[data-edge=right] .n-strip{top:0;right:0}
.n[data-view=open] .n-strip{opacity:1;pointer-events:auto;transition:opacity .14s ease .04s}
.n-row{flex:none;display:flex;align-items:center;height:var(--rh);padding:0 8px}
.n-row+.n-row{box-shadow:inset 0 1px 0 var(--line)}
.n[data-edge=bottom] .n-row+.n-row{box-shadow:inset 0 -1px 0 var(--line)}
.n-g{display:flex;align-items:center;gap:4px;min-width:0}
.n-g--things{flex:1}
.n-tools{flex:none;margin-left:auto}
.n-div{flex:none;width:1px;height:20px;margin:0 8px;background:var(--line)}

.n-ib{position:relative;flex:none;display:grid;place-items:center;width:var(--b);height:var(--b);border-radius:6px;color:var(--dim);transition:background .12s ease,color .12s ease}
.n-ib:hover,.n-ib[aria-expanded=true]{background:var(--hover);color:var(--ink)}
.n-ib:active{background:var(--press)}
.n-ib[data-on],.n-ib[aria-pressed=true]{color:var(--accent)}
.n-ib[aria-pressed=true]{background:color-mix(in srgb,var(--accent) 14%,transparent)}
.n-ib[data-on=rose]{color:var(--rose)}
.n-more{flex:none;width:36px;height:28px;border-radius:6px;background:var(--hover);color:var(--dim);font-weight:600;line-height:28px;text-align:center;transition:background .12s ease,color .12s ease}
.n-more:hover,.n-more[aria-expanded=true]{background:var(--press);color:var(--ink)}

.n-seg{flex:none;display:flex;align-items:center;gap:0;min-width:0}
.n-row:first-child .n-seg:not(.n-g){flex-grow:1}
.n-th{flex:1;display:flex;align-items:center;gap:8px;min-width:0;height:calc(var(--rh) - 8px);padding:0 8px;border-radius:6px;transition:background .12s ease}
button.n-th:hover,.n-th[aria-expanded=true]{background:var(--hover)}
button.n-th:active{background:var(--press)}
.n-tx{flex:1;display:flex;flex-direction:column;min-width:0}
.n-t{font-size:13px;line-height:18px;font-weight:600;color:var(--ink)}
.n-s{color:var(--dim)}
.n[data-density=compact] .n-t{font-size:12px;line-height:15px}
.n[data-density=compact] .n-th .n-s{line-height:14px}
.n-ell{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.n-num{font-variant-numeric:tabular-nums}
.n-l{display:flex;align-items:baseline;justify-content:space-between;gap:8px;min-width:0}
.n-l .n-t{font-size:12px;line-height:17px}.n[data-density=compact] .n-l .n-t{line-height:15px}
.n-l .n-s{flex:none}
.n-ico{display:grid;flex:none;color:var(--dim)}
.n [data-tone=amber]{color:var(--amber)}.n [data-tone=rose]{color:var(--rose)}.n [data-tone=accent]{color:var(--accent)}
.n [data-tone=emerald]{color:var(--emerald)}.n [data-tone=sky]{color:var(--sky)}
.n-ctl{flex:none;display:flex}
.n-ctl .n-ib{width:28px;height:28px}
.n-quiet{flex:1;padding:0 8px;white-space:nowrap;color:var(--dim)}

.n-fav{position:relative;overflow:hidden;display:grid;place-items:center;flex:none;width:16px;height:16px;border-radius:4px;background:var(--tile);color:var(--tile-ink);font-size:10px;font-weight:700;line-height:1}
.n-fav[data-pic]{background:none}
.n-fav img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;opacity:0}.n-fav[data-pic] img{opacity:1}

.n-one{position:absolute;inset:0;display:flex;align-items:center;gap:12px;padding:0 10px 0 14px;opacity:0;pointer-events:none;transition:opacity .12s ease}
.n[data-view=break] .n-brk,.n[data-view=bye] .n-bye{opacity:1;pointer-events:auto;transition:opacity .14s ease .06s}
.n-one .n-btn:not(.n-btn--text){background:var(--hover)}
.n-acts{flex:none;display:flex;gap:4px}
.n-ring{position:relative;flex:none;width:28px;height:28px}
.n-ring svg{width:28px;height:28px;transform:rotate(-90deg)}
.n-ring circle{fill:none;stroke-width:2.5;stroke:var(--line)}
.n-ring circle+circle{stroke:var(--accent);stroke-linecap:round;transition:stroke-dashoffset 1s linear}
.n-ring b{position:absolute;inset:0;display:grid;place-items:center;font-size:11px;font-weight:600;font-variant-numeric:tabular-nums}

.n-btn{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;padding:0 10px;border-radius:6px;color:var(--ink);font-weight:600;white-space:nowrap;transition:background .12s ease,filter .12s ease}
.n-btn{background:var(--hover)}.n-btn:hover{background:var(--press)}
.n-btn--text{background:none}.n-btn--text:hover{background:var(--hover)}.n-btn--text:active{background:var(--press)}
.n-btn--primary{background:var(--accent);color:var(--on-accent)}.n-btn--primary:hover{background:var(--accent);filter:brightness(1.08)}.n-btn--primary:active{filter:brightness(.94)}
.n-btn--danger{color:var(--rose)}
.n-btn--primary:focus-visible{outline-offset:2px}

.n-at{position:absolute;left:0;z-index:7;width:280px}
.n-at[data-move]{transition:transform .16s var(--ease)}
.n-pop{display:flex;flex-direction:column;overflow:hidden;border-radius:8px;background:var(--pop);box-shadow:inset 0 0 0 1px var(--line),0 8px 20px -10px var(--shadow);
opacity:0;transform:translateY(-4px);pointer-events:none;outline:none!important;transition:opacity .12s ease,transform .16s var(--ease)}
.n[data-edge=bottom] .n-pop{transform:translateY(4px)}
.n-pop[data-show]{opacity:1;transform:none;pointer-events:auto}
.n-pop[aria-busy=true] :is(.n-btn,.n-pr-m){opacity:.5;pointer-events:none}
.n-ph{flex:none;display:flex;align-items:center;gap:8px;height:36px;padding:4px 4px 0 12px}
.n-ph b{flex:1;font-size:13px;font-weight:600}
.n-ph .n-s{padding-right:8px}
.n-pb{display:flex;flex-direction:column;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:0 4px 4px}
.n-pf{flex:none;display:flex;align-items:center;gap:4px;padding:8px 8px 8px 12px;border-top:1px solid var(--line)}
.n-pf .n-sp{flex:1}
.n-pr{position:relative;flex:none;display:flex;align-items:center;border-radius:6px;transition:background .12s ease}
.n-pr[data-hit]:hover,.n-pr:focus-within{background:var(--hover)}
.n-pr-m{flex:1;display:flex;align-items:center;gap:8px;min-width:0;min-height:32px;padding:6px 8px}
.n-pr .n-t{font-size:12px;line-height:16px}
.n-pr .n-t[data-wrap]{overflow:hidden;white-space:normal;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow-wrap:anywhere}
.n-pr[data-read] .n-t{font-weight:500;color:var(--dim)}
.n-pr-e{flex:none;color:var(--dim)}
.n-pr>.n-ib{position:absolute;right:4px;top:calc(50% - 14px);width:28px;height:28px;opacity:0}
.n-pr:hover>.n-ib,.n-pr>.n-ib:focus-visible,.n-pr:focus-within>.n-ib{opacity:1}
.n-pr[data-act]:is(:hover,:focus-within) .n-pr-e{opacity:0}
.n-pr>.n-btn{margin-right:4px}
.n-tag{width:6px;height:6px;margin:0 5px;border-radius:50%;background:currentColor;flex:none;color:var(--dim)}

.n-sg{flex:none;display:flex;margin:0 8px 4px;padding:2px;border-radius:6px;background:var(--hover)}
.n-sg button{flex:1;height:28px;border-radius:4px;color:var(--dim);font-weight:600;text-align:center;transition:background .12s ease,color .12s ease}
.n-sg button:hover{color:var(--ink)}
.n-sg [aria-pressed=true]{background:var(--pop);color:var(--ink);box-shadow:0 0 0 1px var(--line)}
.n-fd{display:flex;flex-direction:column;gap:6px;padding:4px 8px}
.n-ch{display:flex;flex-wrap:wrap;gap:4px}
.n-ch button{max-width:100%;height:28px;padding:0 8px;border-radius:6px;box-shadow:inset 0 0 0 1px var(--line);color:var(--dim);line-height:28px;transition:background .12s ease,color .12s ease}
.n-ch button:hover{background:var(--hover);color:var(--ink)}
.n-ch [aria-pressed=true]{background:color-mix(in srgb,var(--accent) 14%,transparent);box-shadow:inset 0 0 0 1px var(--accent);color:var(--ink)}
.n-in{width:48px;height:28px;padding:0 8px;border-radius:6px;box-shadow:inset 0 0 0 1px var(--line);color:var(--ink);font-variant-numeric:tabular-nums;cursor:text;user-select:text}
.n-in::placeholder{color:var(--dim)}
.n-in:hover{box-shadow:inset 0 0 0 1px var(--dim)}
.n-in:focus,.n-in:focus-visible{outline:none;box-shadow:inset 0 0 0 2px var(--accent)}
.n-big{padding:0 8px;font-size:24px;line-height:32px;font-weight:600;font-variant-numeric:tabular-nums}
.n-pg{height:4px;margin:4px 8px 8px;border-radius:2px;background:var(--hover);overflow:hidden}
.n-pg i{display:block;height:100%;border-radius:2px;background:var(--accent)}
.n-pg i[data-tone=rose]{background:var(--rose)}
.n-say{padding:0 8px 6px;color:var(--dim)}
.n-nt{flex:none;display:flex;align-items:flex-start;gap:8px;margin:0 4px 4px;padding:6px 8px;color:var(--ink)}
.n-nt span:nth-child(2){flex:1;overflow-wrap:anywhere}
.n-nt--bad{border-radius:6px;background:color-mix(in srgb,var(--rose) 12%,transparent)}
.n-nt .n-acts{margin:-6px -4px -6px 0}
.n-nt--ok{margin:0;padding:2px 8px 10px 12px}

.n-tip{position:absolute;z-index:8;display:flex;gap:6px;padding:4px 8px;border-radius:6px;background:var(--ink);color:var(--pop);font-weight:600;white-space:nowrap;opacity:0;transition:opacity .12s ease}
.n-tip[data-show]{opacity:1}
.n-tip i{font-style:normal;opacity:.6}
.n-live{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
@media (prefers-reduced-motion:reduce){.n *{transition-duration:.01ms!important;transition-delay:0s!important}}
@media (forced-colors:active){.n-shell,.n-pop{border:1px solid}.n-pg i,.n-tag,.n-dot{forced-color-adjust:none}}
`;
