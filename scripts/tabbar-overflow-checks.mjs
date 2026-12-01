import assert from "node:assert/strict";
import { listKey } from "./list-presentation-checks.mjs";

/** Actual React/ResizeObserver lifecycle in the existing compiled fixture runner. */
export async function verifyTabBarOverflow({ send, evaluate, visit }) {
  const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", {
    source: `
    window.tabOverflowProbe={observers:0,disconnects:0,scrollListeners:0,resizeListeners:0,deliveries:0,targets:[],errors:[],fetches:0};
    const Original=window.ResizeObserver;
    window.ResizeObserver=class extends Original{constructor(callback){super((...args)=>{window.tabOverflowProbe.deliveries++;callback(...args);});window.tabOverflowProbe.observers++;}observe(target,options){window.tabOverflowProbe.targets.push(target.getAttribute('role')==='tablist'?'list':String(target.className).includes('scrollTrack')?'track':'outer');super.observe(target,options);}disconnect(){window.tabOverflowProbe.disconnects++;super.disconnect();}};
    const add=EventTarget.prototype.addEventListener,remove=EventTarget.prototype.removeEventListener;
    const relevant=(target,type)=>type==='resize'&&target===window?'resizeListeners':type==='scroll'&&String(target.className).includes('scrollTrack')?'scrollListeners':null;
    EventTarget.prototype.addEventListener=function(type,...args){const k=relevant(this,type);if(k)window.tabOverflowProbe[k]++;return add.call(this,type,...args);};
    EventTarget.prototype.removeEventListener=function(type,...args){const k=relevant(this,type);if(k)window.tabOverflowProbe[k]--;return remove.call(this,type,...args);};
    window.addEventListener('error',e=>window.tabOverflowProbe.errors.push(e.message.includes('ResizeObserver')?'RESIZE_OBSERVER_LOOP':'UNCAUGHT_ERROR'));
    const originalFetch=window.fetch;window.fetch=(...args)=>{window.tabOverflowProbe.fetches++;return originalFetch(...args);};
  `,
  });
  const frames = async (n = 16) =>
    evaluate(
      `new Promise(resolve=>{let n=${n};const frame=()=>--n?requestAnimationFrame(frame):resolve(true);requestAnimationFrame(frame);})`,
    );
  const mode = async (value) => {
    await evaluate(
      `document.querySelector('[data-count-mode="${value}"]').click();true`,
    );
    await frames();
  };
  const capacity = async (value) => {
    await evaluate(
      `document.querySelector('[data-tab-overflow-host]').style.width='${value}px';true`,
    );
    await frames();
  };
  const geometry = () =>
    evaluate(
      `(()=>{const list=document.querySelector('[role=tablist]'),track=list.parentElement,outer=track.parentElement,arrows=[...outer.querySelectorAll('button:not([role=tab])')];return {content:list.getBoundingClientRect().width,capacity:outer.clientWidth,track:track.clientWidth,scrollWidth:track.scrollWidth,left:track.scrollLeft,arrows:arrows.length,disabled:arrows.map(b=>b.disabled),focus:document.activeElement.id||document.activeElement.getAttribute('aria-label'),focusVisible:document.activeElement.getAttribute('role')!=='tab'||(()=>{const r=document.activeElement.getBoundingClientRect(),t=track.getBoundingClientRect();return r.left>=t.left-1&&r.right<=t.right+1;})(),state:JSON.parse(document.querySelector('[data-tab-overflow-state]').textContent),probe:window.tabOverflowProbe};})()`,
    );
  try {
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await visit("/components?tabOverflow");
    const initial = await geometry();
    const fit = initial.content + 24;
    await capacity(fit);
    await mode("100000");
    const expansion = await geometry();
    // Initialize baseline arrows via a real resize only for the independent shrink case.
    await capacity(fit - 1);
    await capacity(fit);
    const forced = await geometry();
    await mode("undefined");
    const shrink = await geometry();
    console.log(
      "TABBAR_DYNAMIC_BASELINE",
      JSON.stringify({ initial, fit, expansion, forced, shrink }),
    );
    assert.ok(
      expansion.content > expansion.capacity + 2,
      "fixture must actually expand beyond capacity",
    );
    assert.equal(
      expansion.arrows,
      2,
      "dynamic count expansion must reveal arrows without resize/scroll",
    );
    assert.ok(
      shrink.content < shrink.capacity,
      "small content must fit the full no-controls capacity",
    );
    assert.equal(
      shrink.arrows,
      0,
      "dynamic shrink must remove arrows, without hysteresis",
    );
    assert.equal(shrink.state.changes, 0);

    await capacity(initial.content - 50);
    await mode("100000");
    await evaluate(
      "document.querySelector('[role=tablist]').parentElement.scrollLeft=100000;true",
    );
    await frames();
    const atEnd = await geometry();
    assert.equal(atEnd.disabled[1], true);
    await mode("1000000000");
    const wider = await geometry();
    assert.equal(wider.disabled[1], false);
    assert.ok(wider.left > 0, "count growth must not reset scroll to start");
    await mode("1");
    const narrower = await geometry();
    assert.equal(narrower.disabled[1], true);
    assert.ok(narrower.left <= narrower.scrollWidth - narrower.track + 2);

    await capacity(fit);
    const sequence = [];
    for (const value of ["undefined", "0", "999", "100000", "1", "undefined"]) {
      await mode(value);
      const a = await geometry();
      await frames();
      const b = await geometry();
      assert.deepEqual(
        [a.arrows, a.track, a.content, a.disabled],
        [b.arrows, b.track, b.content, b.disabled],
        "bounded frames reach stable geometry",
      );
      assert.equal(
        a.probe.deliveries,
        b.probe.deliveries,
        "no continuous observer updates after geometry settles",
      );
      assert.equal(b.state.changes, 0);
      sequence.push({ value, ...b });
    }
    await mode("100000");
    await evaluate("document.querySelector('input').focus();true");
    await mode("undefined");
    assert.equal(
      (await geometry()).focus,
      "Outside tab focus",
      "do not steal external focus",
    );
    await mode("100000");
    await evaluate(
      `document.querySelector('[aria-label="Cuộn sang phải"]').focus();document.querySelector('[role=tablist]').parentElement.scrollLeft=100000;true`,
    );
    await frames(30);
    assert.equal(
      (await geometry()).focus,
      "overflow-tab-all",
      "recover focused arrow before disabling",
    );
    await mode("100000");
    await evaluate(
      "document.querySelector('[aria-label=\"Cuộn sang phải\"]').focus();true",
    );
    await mode("undefined");
    assert.equal(
      (await geometry()).focus,
      "overflow-tab-all",
      "recover focused arrow before unmount",
    );
    await mode("100000");
    await evaluate("document.querySelector('#overflow-tab-all').focus();true");
    await listKey(send, "End", 35);
    await frames(30);
    assert.equal((await geometry()).focus, "overflow-tab-inactive");
    assert.equal((await geometry()).state.selection, "all");
    assert.equal((await geometry()).focusVisible, true);
    await listKey(send, "Enter", 13);
    await frames();
    assert.equal((await geometry()).state.selection, "inactive");
    await listKey(send, "Home", 36);
    await frames();
    assert.equal((await geometry()).state.selection, "inactive");
    await listKey(send, " ", 32);
    await frames();
    assert.equal((await geometry()).state.selection, "all");
    await listKey(send, "ArrowRight", 39);
    await frames();
    assert.equal((await geometry()).focus, "overflow-tab-active");
    await listKey(send, "ArrowRight", 39);
    await frames();
    assert.equal(
      (await geometry()).focus,
      "overflow-tab-inactive",
      "skip disabled tab",
    );
    await evaluate("document.querySelector('#overflow-tab-all').click();true");
    await frames();
    assert.equal((await geometry()).state.changes, 2, "active click no-op");
    await evaluate("document.querySelector('[data-toggle-tabs]').click();true");
    await frames();
    const cleanup = await evaluate("window.tabOverflowProbe");
    assert.equal(
      cleanup.observers,
      cleanup.disconnects,
      "StrictMode and unmount disconnect every observer",
    );
    assert.deepEqual([...new Set(cleanup.targets)].sort(), [
      "list",
      "outer",
      "track",
    ]);
    assert.equal(cleanup.resizeListeners, 0);
    assert.equal(cleanup.scrollListeners, 0);
    assert.deepEqual(cleanup.errors, []);
    assert.equal(cleanup.fetches, 0);
    await evaluate("window.dispatchEvent(new Event('resize'));true");
    await frames();
    assert.deepEqual(await evaluate("window.tabOverflowProbe"), cleanup);
    console.log(
      "TABBAR_DYNAMIC_OVERFLOW_PASS",
      JSON.stringify({ atEnd, wider, narrower, sequence, cleanup }),
    );
    await visit("/components?tabOverflow&carrierBadge");
    const defaultBadges = await evaluate(
      `([...document.querySelectorAll('[data-tab-count-badge]')].map(e=>({reserved:e.hasAttribute('data-reserve-digits'),minimum:getComputedStyle(e).minWidth,weight:getComputedStyle(e).fontWeight,width:e.getBoundingClientRect().width})))`,
    );
    assert.ok(defaultBadges.every((b) => !b.reserved && b.minimum === "20px"));
    assert.equal(defaultBadges[0].weight, "700");
    console.log(
      "TABBAR_DEFAULT_BADGE_COMPATIBILITY",
      JSON.stringify(defaultBadges),
    );
  } finally {
    await send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
  }
}
