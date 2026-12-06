import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

export async function verifyTask06Acceptance({
  origin,
  ssrManifest,
  accessibility,
  outputDir,
  send,
  evaluate,
  until,
  clickCenter,
  keyPress,
  delay,
  snap,
}) {
  const hydrationErrors = [];
  const portalResults = {};
  const hydrationResults = {};
  const strictResults = {};
  const formResults = {};
  const overlayResults = {};
  const responsiveLowResults = {};

  // Listen to any console error mentioning hydration/mismatch
  const checkHydrationClean = async (label) => {
    const errs = await evaluate(`window.__hydrationErrors ?? []`);
    assert.deepEqual(errs, [], `Hydration errors (${label})`);
    hydrationErrors.push(...errs);
  };

  // =========================================================================
  // Impl 02 — Portal & Initial-Open Matrix (P01–P08)
  // =========================================================================
  const portalMeta = (caseId) =>
    evaluate(`(() => {
      const box = document.querySelector('[role="listbox"]');
      const pos = box?.closest('[data-side]')?.parentElement;
      const side = box?.closest('[data-side]');
      const dlg = document.querySelector('dialog');
      const inputA = document.querySelector('#portal-input-a');
      const inputB = document.querySelector('#portal-input-b');
      const boxRect = box ? box.getBoundingClientRect() : null;
      const bRect = inputB ? inputB.getBoundingClientRect() : null;
      const aRect = inputA ? inputA.getBoundingClientRect() : null;
      return {
        caseId: ${JSON.stringify(caseId)},
        state: JSON.parse(document.querySelector('[data-portal-probe-state]').textContent),
        wrongHostMutations: window.__portalWrongHostMutations ?? [],
        hasListbox: !!box,
        inDialog: !!(box && box.closest('dialog')),
        dialogOpen: !!(dlg && dlg.open),
        positionStyle: pos ? getComputedStyle(pos).position : null,
        side: side ? side.getAttribute('data-side') : null,
        boxRect: boxRect ? { x: boxRect.left, y: boxRect.top, width: boxRect.width, height: boxRect.height } : null,
        aRect: aRect ? { x: aRect.left, y: aRect.top, width: aRect.width, height: aRect.height } : null,
        bRect: bRect ? { x: bRect.left, y: bRect.top, width: bRect.width, height: bRect.height } : null,
        strictProbe: window.__strictProbe ?? null,
      };
    })()`);

  for (const caseId of [
    "P01",
    "P02",
    "P03",
    "P04",
    "P05",
    "P06",
    "P07",
    "P08",
  ]) {
    await send("Page.navigate", {
      url: `${origin}/?mode=portal-probe&case=${caseId}`,
    });
    await until(
      `!!document.querySelector('[data-portal-probe-state]')`,
      `portal probe ${caseId} ready`,
    );

    if (caseId === "P01") {
      const before = await portalMeta(caseId);
      assert.equal(before.hasListbox, false);
      await clickCenter("#portal-input-a");
      await until(`!!document.querySelector('[role="listbox"]')`, "P01 open");
      const after = await portalMeta(caseId);
      assert.equal(after.inDialog, false);
      assert.equal(after.positionStyle, "absolute");
      assert.ok(after.boxRect.width > 0 && after.boxRect.height > 0);
      portalResults[caseId] = after;
    } else if (caseId === "P02") {
      await until(
        `!!document.querySelector('[role="listbox"]')`,
        "P02 initial open",
      );
      const res = await portalMeta(caseId);
      assert.equal(res.inDialog, false);
      assert.equal(res.positionStyle, "absolute");
      assert.ok(res.boxRect.width > 0 && res.boxRect.height > 0);
      portalResults[caseId] = res;
    } else if (caseId === "P03") {
      const before = await portalMeta(caseId);
      assert.equal(before.hasListbox, false);
      assert.equal(before.dialogOpen, true);
      await clickCenter("#portal-input-a");
      await until(`!!document.querySelector('[role="listbox"]')`, "P03 open");
      const after = await portalMeta(caseId);
      assert.equal(after.inDialog, true);
      assert.equal(after.positionStyle, "fixed");
      assert.equal(after.wrongHostMutations.length, 0);
      portalResults[caseId] = after;
    } else if (caseId === "P04") {
      await until(
        `!!document.querySelector('[role="listbox"]')`,
        "P04 initial open dialog",
      );
      const res = await portalMeta(caseId);
      assert.equal(res.dialogOpen, true);
      assert.equal(res.inDialog, true);
      assert.equal(res.positionStyle, "fixed");
      assert.equal(
        res.wrongHostMutations.length,
        0,
        "Zero wrong-host body mounts before dialog PortalTarget resolves",
      );
      assert.ok(res.boxRect.width > 0 && res.boxRect.height > 0);
      await clickCenter('[role="option"]');
      await until(
        `JSON.parse(document.querySelector('[data-portal-probe-state]').textContent).selectedA === "ent-0001"`,
        "P04 selects item in dialog",
      );
      portalResults[caseId] = res;
    } else if (caseId === "P05") {
      await clickCenter("#portal-input-a");
      await until(`!!document.querySelector('[role="listbox"]')`, "P05 open 1");
      await keyPress("Escape", "Escape", 27);
      await until(
        `!document.querySelector('[role="listbox"]')`,
        "P05 closed popup",
      );
      assert.equal((await portalMeta(caseId)).dialogOpen, true);
      await clickCenter("#portal-input-a");
      await until(`!!document.querySelector('[role="listbox"]')`, "P05 reopen");
      const after = await portalMeta(caseId);
      assert.equal(after.inDialog, true);
      assert.equal(after.wrongHostMutations.length, 0);
      portalResults[caseId] = after;
    } else if (caseId === "P06") {
      await clickCenter("#portal-close-modal");
      await until(
        `!document.querySelector('dialog')?.open`,
        "P06 modal closed",
      );
      await clickCenter("#portal-reopen-modal");
      await until(
        `!!document.querySelector('dialog')?.open && !!document.querySelector('[role="listbox"]')`,
        "P06 modal reopened + combobox open",
      );
      const after = await portalMeta(caseId);
      assert.equal(after.inDialog, true);
      assert.equal(after.positionStyle, "fixed");
      assert.equal(after.wrongHostMutations.length, 0);
      portalResults[caseId] = after;
    } else if (caseId === "P07") {
      await clickCenter("#portal-input-a");
      await until(`!!document.querySelector('[role="listbox"]')`, "P07 open A");
      await clickCenter('[role="option"]');
      await until(
        `!document.querySelector('[role="listbox"]')`,
        "P07 select A",
      );
      await clickCenter("#portal-input-b");
      await until(`!!document.querySelector('[role="listbox"]')`, "P07 open B");
      const atB = await portalMeta(caseId);
      assert.equal(atB.inDialog, true);
      assert.equal(atB.wrongHostMutations.length, 0);
      assert.ok(
        atB.boxRect.y >= atB.bRect.y,
        "Second combobox popup anchors near B, not A",
      );
      await clickCenter('[role="option"]');
      await until(
        `JSON.parse(document.querySelector('[data-portal-probe-state]').textContent).selectedB !== null`,
        "P07 select B",
      );
      portalResults[caseId] = atB;
    } else if (caseId === "P08") {
      await until(
        `!!document.querySelector('dialog')?.open && !!document.querySelector('[role="listbox"]')`,
        "P08 plain native dialog initial open",
      );
      const res = await portalMeta(caseId);
      assert.equal(res.dialogOpen, true);
      assert.equal(res.inDialog, true);
      assert.equal(res.positionStyle, "fixed");
      assert.equal(res.wrongHostMutations.length, 0);
      portalResults[caseId] = res;
    }
  }

  for (const result of Object.values(portalResults)) {
    assert.deepEqual(result.wrongHostMutations, [], result.caseId);
  }

  await send("Page.navigate", {
    url: `${origin}/?mode=portal-observer-control`,
  });
  await until(`!!document.querySelector("#observer-control-dialog")`);
  const portalObserverControls = await evaluate(`(async () => {
    const host = document.querySelector("#observer-control-dialog");
    const direct = document.createElement("div");
    direct.role = "listbox";
    host.append(direct);
    await new Promise(resolve => setTimeout(resolve, 0));
    const directInsertion = [...window.__portalWrongHostMutations];
    const moved = document.createElement("div");
    moved.role = "listbox";
    document.body.append(moved);
    host.append(moved);
    await new Promise(resolve => setTimeout(resolve, 0));
    return { directInsertion, transientInsertion: window.__portalWrongHostMutations, finalHost: moved.parentElement.tagName };
  })()`);
  assert.deepEqual(portalObserverControls.directInsertion, []);
  assert.equal(portalObserverControls.finalHost, "DIALOG");
  assert.deepEqual(
    portalObserverControls.transientInsertion.map((row) => row.parentTag),
    ["BODY"],
  );

  // =========================================================================
  // Impl 03 — Real Chromium hydrateRoot() Verification
  // =========================================================================
  for (const source of ssrManifest.scenarios) {
    const { id: scenario, filename } = source;
    await send("Page.navigate", {
      url: `${origin}/${filename}?mode=hydration-probe`,
    });
    await until(
      `!!document.querySelector('[data-hydration-committed="true"]')`,
      `hydration ${scenario}`,
    );
    await delay(50);
    await checkHydrationClean(scenario);
    const h = await evaluate(`(() => ({
      meta: window.__hydrationMeta,
      sameInput: window.__hydrationMeta?.sameInput(),
      committed: document.querySelector("[data-hydration-state]")?.dataset.hydrationCommitted === "true",
      state: JSON.parse(document.querySelector('[data-hydration-state]').textContent),
      wrongHostMutations: window.__portalWrongHostMutations ?? [],
      inputValue: document.querySelector('#hydration-input')?.value ?? null,
      inputClass: document.querySelector('#hydration-input')?.className,
      hiddenValue: document.querySelector('input[name="hydratedChoice"]')?.value ?? null,
      hasListbox: !!document.querySelector('[role="listbox"]'),
      inDialog: !!document.querySelector('[role="listbox"]')?.closest('dialog'),
      dialogOpen: !!document.querySelector('dialog')?.open,
      disabled: !!document.querySelector('#hydration-input')?.disabled,
      labelForMatch: document.querySelector('label[for="hydration-input"]')?.control === document.querySelector('#hydration-input'),
    }))()`);
    assert.equal(
      h.meta.ssrHasListbox,
      false,
      `${scenario}: SSR HTML must never emit un-targeted listbox`,
    );
    assert.equal(h.meta.scenario, scenario);
    assert.equal(h.committed, true);
    assert.equal(
      h.sameInput,
      true,
      `${scenario}: hydration reused server input`,
    );
    assert.equal(
      h.labelForMatch,
      true,
      `${scenario}: native label stays bound to hydrated Combobox.Input`,
    );
    if (!h.hasListbox) {
      const { root: hDoc } = await send("DOM.getDocument", { depth: 0 });
      const { nodeId: hNodeId } = await send("DOM.querySelector", {
        nodeId: hDoc.nodeId,
        selector: "#hydration-input",
      });
      const { nodes: hAxNodes } = await send("Accessibility.getPartialAXTree", {
        nodeId: hNodeId,
        fetchRelatives: true,
      });
      const hAx = hAxNodes.find(
        (n) => !n.ignored && n.role?.value === "combobox",
      );
      assert.equal(
        hAx?.name?.value,
        "Hydration Combobox",
        `${scenario}: hydrated AX accessible name matches native label`,
      );
    }
    assert.ok(h.meta.ssrLength > 0);
    assert.ok(h.meta.serverInputClass);
    assert.equal(h.inputClass, h.meta.serverInputClass);
    assert.equal(h.state.changeCalls, 0);
    assert.equal(h.state.searchCalls, 0);
    if (scenario === "closed") {
      assert.equal(h.hasListbox, false);
      assert.equal(h.inputValue, "");
    } else if (scenario === "closed-selected") {
      assert.equal(h.hasListbox, false);
      assert.equal(h.inputValue, "Nguyễn Thị Lan");
      assert.equal(h.hiddenValue, "ent-0001");
    } else if (scenario === "initial-open") {
      assert.equal(h.hasListbox, true);
      assert.equal(h.inDialog, false);
    } else if (scenario === "initial-open-dialog") {
      assert.equal(h.dialogOpen, true);
      assert.equal(h.hasListbox, true);
      assert.equal(h.inDialog, true);
      assert.equal(h.wrongHostMutations.length, 0);
      await clickCenter('[role="option"]');
      await until(
        `JSON.parse(document.querySelector('[data-hydration-state]').textContent).changeCalls === 1`,
        "hydrated initial-open-dialog selectable",
      );
    } else if (scenario === "required-disabled") {
      assert.equal(h.hasListbox, false);
      assert.equal(h.disabled, true);
    }
    hydrationResults[scenario] = {
      status: "PASS",
      source,
      sameInput: h.sameInput,
      committed: h.committed,
      serverInputClass: h.meta.serverInputClass,
      clientInputClass: h.inputClass,
      ssrHasListbox: h.meta.ssrHasListbox,
      hydrationErrors: 0,
      spuriousCallbacks: 0,
      hasListboxAfterHydration: h.hasListbox,
      inDialog: h.inDialog,
    };
  }

  // =========================================================================
  // Impl 04 — React StrictMode (?strict=1) Matrix
  // =========================================================================
  const assertStrictActive = async (label) => {
    const probe = await evaluate(`window.__strictProbe`);
    assert.ok(
      probe && probe.setups >= 2 && probe.cleanups >= 1,
      `StrictMode double-invoke must execute in ${label}: ${JSON.stringify(probe)}`,
    );
    return probe;
  };

  // Strict initial-open portal in Overlay
  await send("Page.navigate", {
    url: `${origin}/?mode=portal-probe&case=P04&strict=1`,
  });
  await until(
    `!!document.querySelector('[role="listbox"]')`,
    "strict portal P04 ready",
  );
  const strictPortal = await portalMeta("P04-strict");
  assert.equal(strictPortal.inDialog, true);
  assert.equal(strictPortal.wrongHostMutations.length, 0);
  strictResults.portalP04 = await assertStrictActive("portal-probe");

  // Strict hydration in initial-open-dialog
  await send("Page.navigate", {
    url: `${origin}/hydration-initial-open-dialog.html?mode=hydration-probe&strict=1`,
  });
  await until(
    `!!document.querySelector('dialog [role="listbox"]') && !!document.querySelector('[data-hydration-committed="true"]')`,
    "strict hydration ready",
  );
  await delay(50);
  await checkHydrationClean("strict-hydration");
  assert.equal(await evaluate(`window.__hydrationMeta.sameInput()`), true);
  assert.deepEqual(await evaluate(`window.__portalWrongHostMutations`), []);
  strictResults.hydration = await assertStrictActive("hydration-probe");

  // Strict observer lifecycle (with controlled IntersectionObserver)
  const { identifier: strictObsId } = await send(
    "Page.addScriptToEvaluateOnNewDocument",
    {
      source: `(() => {
        window.__strictObservers = [];
        window.IntersectionObserver = class {
          constructor(cb, options = {}) {
            this.cb = cb;
            this.options = options;
            this.disconnected = false;
            if (options && options.rootMargin === "0px 0px 80px 0px") {
              window.__strictObservers.push(this);
            }
          }
          observe(target) { this.target = target; }
          disconnect() { this.disconnected = true; }
          unobserve() {}
          takeRecords() { return []; }
          fire() { if (!this.disconnected) this.cb([{ target: this.target, isIntersecting: true }], this); }
        };
      })()`,
    },
  );
  try {
    await send("Page.navigate", {
      url: `${origin}/?mode=observer-probe&strict=1`,
    });
    await until(
      `!!document.querySelector('#probe-input') && (window.__strictObservers?.length ?? 0) >= 1`,
      "strict observer mount ready",
    );
    strictResults.observer = await assertStrictActive("observer-probe");
    const obsCheck = await evaluate(`(() => {
      const obs = window.__strictObservers;
      const connected = obs.filter(o => !o.disconnected);
      return { total: obs.length, connected: connected.length };
    })()`);
    assert.equal(
      obsCheck.connected,
      1,
      "StrictMode setup/cleanup must leave exactly 1 active observer",
    );
    await evaluate(
      `window.__strictObservers.find(o => !o.disconnected).fire(); true;`,
    );
    await until(
      `JSON.parse(document.querySelector('[data-probe-state]').textContent).calls === 1`,
      "strict observer fires single loadMore",
    );
    await delay(30);
    const strictObsCalls = await evaluate(
      `JSON.parse(document.querySelector('[data-probe-state]').textContent).calls`,
    );
    assert.equal(strictObsCalls, 1, "Zero duplicate emissions in StrictMode");
    await evaluate(
      `document.querySelector('[data-probe-toggle-mount]').click(); true;`,
    );
    await until(
      `document.querySelector('[data-probe-next-req]') !== null && window.__strictObservers.every(o => o.disconnected)`,
      "unmount disconnects StrictMode observer",
    );
    await evaluate(
      `document.querySelector('[data-probe-toggle-mount]').click(); true;`,
    );
    await evaluate(
      `document.querySelector('[data-probe-next-req]').click(); true;`,
    );
    await until(
      `window.__strictObservers.filter(o => !o.disconnected).length === 1`,
      "remount under StrictMode attaches cleanly",
    );
  } finally {
    await send("Page.removeScriptToEvaluateOnNewDocument", {
      identifier: strictObsId,
    });
  }

  // Strict popup-actions
  await send("Page.navigate", {
    url: `${origin}/?mode=popup-actions&scenario=load&strict=1`,
  });
  await until(
    `!!document.querySelector('#action-input')`,
    "strict popup-actions ready",
  );
  await clickCenter("#action-input");
  await until(
    `!![...document.querySelectorAll('[data-side] button')].find(b => b.textContent.trim() === 'Tải thêm')`,
    "strict load-more visible",
  );
  await clickCenter('[data-side] button[data-variant="ghost"]');
  await until(
    `JSON.parse(document.querySelector('[data-popup-action-state]').textContent).calls === 1`,
    "strict popup-action clicked once",
  );
  strictResults.popupActions = await assertStrictActive("popup-actions");

  // =========================================================================
  // Impl 05 — Native Form Validation Matrix (FORM01–FORM15)
  // =========================================================================
  await send("Page.navigate", { url: `${origin}/?mode=form-matrix` });
  await until(
    `!!document.querySelector('[data-form-matrix-state]')`,
    "form-matrix ready",
  );
  const fmState = () =>
    evaluate(
      `JSON.parse(document.querySelector('[data-form-matrix-state]').textContent)`,
    );

  // FORM01: optional, unselected
  await clickCenter("#fm-toggle-required"); // required -> false
  await clickCenter("#matrix-check-validity");
  assert.equal((await fmState()).validNow, true, "FORM01 validity");
  await clickCenter("#matrix-submit");
  await until(
    `JSON.parse(document.querySelector('[data-form-matrix-state]').textContent).submitCount === 1`,
    "FORM01 submit",
  );
  assert.equal((await fmState()).lastValue, "", "FORM01 empty submit value");
  formResults.FORM01 = "PASS";

  // FORM02: required, unselected -> invalid + blocked
  await clickCenter("#fm-toggle-required"); // required -> true
  await clickCenter("#matrix-check-validity");
  assert.equal((await fmState()).validNow, false, "FORM02 checkValidity");
  await clickCenter("#matrix-request-submit");
  await until(
    `JSON.parse(document.querySelector('[data-form-matrix-state]').textContent).invalidCount >= 1`,
    "FORM02 invalid",
  );
  assert.equal((await fmState()).submitCount, 1, "FORM02 submit blocked");
  formResults.FORM02 = "PASS";

  // FORM03: required, select A -> valid + submit key
  await clickCenter("#matrix-input");
  await until(`!!document.querySelector('[role="option"]')`, "FORM03 open");
  await clickCenter('[role="option"]');
  await clickCenter("#matrix-submit");
  await until(
    `JSON.parse(document.querySelector('[data-form-matrix-state]').textContent).submitCount === 2`,
    "FORM03 submit",
  );
  assert.equal((await fmState()).lastValue, "ent-0001");
  formResults.FORM03 = "PASS";

  // FORM04: required, Clear Selection -> back to invalid + blocked
  await clickCenter('[aria-label="Xóa lựa chọn"]');
  await clickCenter("#matrix-submit");
  await until(
    `JSON.parse(document.querySelector('[data-form-matrix-state]').textContent).invalidCount >= 2`,
    "FORM04 invalid after clear",
  );
  assert.equal((await fmState()).submitCount, 2);
  formResults.FORM04 = "PASS";

  // FORM05: required, select A, open, type search, Escape -> A kept, valid, submits A
  await clickCenter("#matrix-input");
  await until(`!!document.querySelector('[role="option"]')`, "FORM05 open");
  await clickCenter('[role="option"]');
  await clickCenter("#matrix-input");
  await send("Input.insertText", { text: "zzzz" });
  await delay(40);
  await keyPress("Escape", "Escape", 27);
  await clickCenter("#matrix-submit");
  await until(
    `JSON.parse(document.querySelector('[data-form-matrix-state]').textContent).submitCount === 3`,
    "FORM05 submit A",
  );
  assert.equal((await fmState()).lastValue, "ent-0001");
  formResults.FORM05 = "PASS";

  // FORM06: required, unselected + search text only -> still invalid + blocked
  await clickCenter("#fm-reset-null");
  await clickCenter("#matrix-input");
  await send("Input.insertText", { text: "Lan" });
  await delay(40);
  await keyPress("Escape", "Escape", 27);
  await clickCenter("#matrix-submit");
  await until(
    `JSON.parse(document.querySelector('[data-form-matrix-state]').textContent).invalidCount >= 3`,
    "FORM06 blocked with search text only",
  );
  assert.equal((await fmState()).submitCount, 3);
  formResults.FORM06 = "PASS";

  // FORM07: required, out-of-window selected + error status -> valid + submits outside key
  await clickCenter("#fm-set-outside");
  await clickCenter("#fm-status-error");
  await clickCenter("#matrix-submit");
  await until(
    `JSON.parse(document.querySelector('[data-form-matrix-state]').textContent).submitCount === 4`,
    "FORM07 submit out-of-window",
  );
  assert.equal((await fmState()).lastValue, "ent-outside-9999");
  await clickCenter("#fm-status-ready");
  formResults.FORM07 = "PASS";

  // FORM08: required + disabled + unselected -> exempt per HTML spec (valid + submits without key)
  await clickCenter("#fm-reset-null");
  await clickCenter("#fm-toggle-disabled"); // disabled -> true
  await clickCenter("#matrix-submit");
  await until(
    `JSON.parse(document.querySelector('[data-form-matrix-state]').textContent).submitCount === 5`,
    "FORM08 disabled required submits",
  );
  assert.equal((await fmState()).lastHasKey, false);
  formResults.FORM08 = "PASS";

  // FORM09: disabled + selected -> excluded from FormData
  await clickCenter("#fm-set-outside");
  await clickCenter("#matrix-submit");
  await until(
    `JSON.parse(document.querySelector('[data-form-matrix-state]').textContent).submitCount === 6`,
    "FORM09 disabled excludes key",
  );
  assert.equal((await fmState()).lastHasKey, false);
  await clickCenter("#fm-toggle-disabled"); // disabled -> false
  formResults.FORM09 = "PASS";

  // FORM10: duplicate labels -> 2nd item ent-0002 submitted
  await clickCenter("#fm-reset-null");
  await clickCenter("#matrix-input");
  await until(
    `document.querySelectorAll('[role="option"]').length >= 2`,
    "FORM10 options",
  );
  await keyPress("ArrowDown", "ArrowDown", 40);
  await keyPress("ArrowDown", "ArrowDown", 40);
  await keyPress("Enter", "Enter", 13);
  await clickCenter("#matrix-submit");
  await until(
    `JSON.parse(document.querySelector('[data-form-matrix-state]').textContent).submitCount === 7`,
    "FORM10 submit 2nd duplicate label",
  );
  assert.equal((await fmState()).lastValue, "ent-0002");
  formResults.FORM10 = "PASS";

  // FORM11: Enter on option selects without submitting parent form
  await clickCenter("#fm-reset-null");
  await clickCenter("#matrix-input");
  await until(`!!document.querySelector('[role="option"]')`, "FORM11 open");
  await keyPress("ArrowDown", "ArrowDown", 40);
  await keyPress("Enter", "Enter", 13);
  await delay(40);
  const f11 = await fmState();
  assert.equal(f11.selectedId, "ent-0001");
  assert.equal(f11.submitCount, 7, "FORM11 Enter must not submit form");
  formResults.FORM11 = "PASS";

  // FORM12: Enter on Load More & Retry does not submit parent form
  await clickCenter("#fm-pag-more");
  await clickCenter("#matrix-input");
  await until(
    `!!document.querySelector('[data-side] button')`,
    "FORM12 load more visible",
  );
  await evaluate(
    `document.querySelector('[data-side] button[data-variant="ghost"]').focus(); true;`,
  );
  await keyPress("Enter", "Enter", 13);
  await delay(40);
  assert.ok((await fmState()).loadMoreCalls >= 1);
  assert.equal((await fmState()).submitCount, 7);
  await evaluate(`document.querySelector('#fm-pag-error').click(); true;`);
  await until(
    `!![...document.querySelectorAll('[data-side] button')].find(b => b.textContent.trim() === 'Thử lại')`,
    "FORM12 retry visible",
  );
  await evaluate(
    `document.querySelector('[data-side] button[data-variant="ghost"]').focus(); true;`,
  );
  await keyPress("Enter", "Enter", 13);
  await delay(40);
  assert.equal((await fmState()).retryCalls, 1);
  assert.equal((await fmState()).submitCount, 7);
  await keyPress("Escape", "Escape", 27);
  formResults.FORM12 = "PASS";

  // FORM13: active IME Enter neither selects nor submits
  await clickCenter("#fm-reset-null");
  await clickCenter("#matrix-input");
  await evaluate(`(() => {
    const el = document.querySelector('#matrix-input');
    el.focus();
    el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    true;
  })()`);
  await keyPress("Enter", "Enter", 13);
  await evaluate(
    `document.querySelector('#matrix-input').dispatchEvent(new CompositionEvent('compositionend', { bubbles: true })); true;`,
  );
  await delay(30);
  const f13 = await fmState();
  assert.equal(f13.selectedId, null);
  assert.equal(f13.submitCount, 7);
  await keyPress("Escape", "Escape", 27);
  formResults.FORM13 = "PASS";

  // FORM14: closed valid control + submit
  await clickCenter("#matrix-input");
  await until(`!!document.querySelector('[role="option"]')`, "FORM14 open");
  await clickCenter('[role="option"]');
  await clickCenter("#matrix-submit");
  await until(
    `JSON.parse(document.querySelector('[data-form-matrix-state]').textContent).submitCount === 8`,
    "FORM14 submit valid",
  );
  assert.equal((await fmState()).lastValue, "ent-0001");
  const { root: fmDoc } = await send("DOM.getDocument", { depth: 0 });
  const { nodeId: fmNodeId } = await send("DOM.querySelector", {
    nodeId: fmDoc.nodeId,
    selector: "#matrix-input",
  });
  const { nodes: fmAxNodes } = await send("Accessibility.getPartialAXTree", {
    nodeId: fmNodeId,
    fetchRelatives: true,
  });
  assert.equal(
    fmAxNodes.find((n) => !n.ignored && n.role?.value === "combobox")?.name
      ?.value,
    "Biểu mẫu xác thực",
    "form matrix combobox retains accessible name from native label",
  );
  formResults.FORM14 = "PASS";

  // FORM15: required inside native Overlay <form>
  await clickCenter("#fm-reset-null");
  await clickCenter("#fm-toggle-overlay");
  await until(
    `!!document.querySelector('dialog')?.open && !!document.querySelector('#matrix-submit')`,
    "FORM15 overlay form ready",
  );
  const prevInv = (await fmState()).invalidCount;
  await clickCenter("#matrix-submit");
  await until(
    `JSON.parse(document.querySelector('[data-form-matrix-state]').textContent).invalidCount > ${prevInv}`,
    "FORM15 invalid blocked inside Overlay",
  );
  assert.equal((await fmState()).submitCount, 8);
  await clickCenter("#matrix-input");
  await until(
    `!!document.querySelector('[role="option"]')`,
    "FORM15 open in dialog",
  );
  await clickCenter('[role="option"]');
  await clickCenter("#matrix-submit");
  await until(
    `JSON.parse(document.querySelector('[data-form-matrix-state]').textContent).submitCount === 9`,
    "FORM15 valid submit inside Overlay",
  );
  assert.equal((await fmState()).lastValue, "ent-0001");
  formResults.FORM15 = "PASS";

  // =========================================================================
  // Impl 06 — Native Overlay Acceptance (Centered, Side Drawer, Tab Trap, Escape, Reopen)
  // =========================================================================
  for (const sideMode of [0, 1]) {
    await send("Page.navigate", {
      url: `${origin}/?mode=overlay-matrix&side=${sideMode}&initialComboOpen=1&withMore=1`,
    });
    await until(
      `!!document.querySelector('dialog')?.open && !!document.querySelector('[role="listbox"]')`,
      `overlay-matrix side=${sideMode}`,
    );

    // 1st Escape closes initially-open popup, 2nd Escape closes dialog
    await evaluate(`document.querySelector('#ov-input').focus(); true;`);
    await keyPress("Escape", "Escape", 27);
    await until(
      `!document.querySelector('[role="listbox"]')`,
      `overlay side=${sideMode} 1st Escape`,
    );
    const afterEsc1 = await evaluate(
      `JSON.parse(document.querySelector('[data-overlay-matrix-state]').textContent)`,
    );
    assert.equal(afterEsc1.modalOpen, true);
    assert.equal(afterEsc1.open, false);

    await keyPress("Escape", "Escape", 27);
    await until(
      `!document.querySelector('dialog')?.open`,
      `overlay side=${sideMode} 2nd Escape`,
    );
    const afterEsc2 = await evaluate(
      `JSON.parse(document.querySelector('[data-overlay-matrix-state]').textContent)`,
    );
    assert.equal(afterEsc2.modalOpen, false);

    // Reopen Overlay + reopen Combobox, verify Tab/Shift+Tab trap containment & selection
    await clickCenter("#ov-open-btn");
    await until(
      `!!document.querySelector('dialog')?.open`,
      `overlay side=${sideMode} reopen`,
    );
    await clickCenter("#ov-input");
    await until(
      `!!document.querySelector('[role="listbox"]')`,
      `overlay side=${sideMode} combobox reopen`,
    );

    // Tab containment loop across focusable dialog controls & popup Load More action
    await evaluate(`document.querySelector('#ov-before').focus(); true;`);
    const tabTrace = [];
    for (let step = 0; step < 8; step++) {
      await keyPress("Tab", "Tab", 9);
      const active = await evaluate(`(() => {
        const a = document.activeElement;
        return {
          id: a?.id || null,
          text: a?.textContent?.trim() || null,
          inDialog: !!a?.closest('dialog'),
        };
      })()`);
      assert.equal(
        active.inDialog,
        true,
        `Overlay side=${sideMode} Tab step ${step} leaked outside dialog: ${JSON.stringify(active)}`,
      );
      tabTrace.push(active.id || active.text);
    }
    for (let step = 0; step < 5; step++) {
      await keyPress("Tab", "Tab", 9, true);
      const inDlg = await evaluate(
        `!!document.activeElement?.closest('dialog')`,
      );
      assert.equal(
        inDlg,
        true,
        `Overlay side=${sideMode} Shift+Tab leaked outside dialog`,
      );
    }

    await clickCenter("#ov-input");
    await until(
      `!!document.querySelector('[role="listbox"]')`,
      `overlay side=${sideMode} combobox reopen for selection`,
    );
    await clickCenter('[role="option"]');
    await until(
      `JSON.parse(document.querySelector('[data-overlay-matrix-state]').textContent).selectedId === "ent-0001"`,
      `overlay side=${sideMode} select after reopen`,
    );
    overlayResults[sideMode === 1 ? "sideDrawer" : "centeredDialog"] = {
      passed: true,
      tabTrace,
    };
  }

  // =========================================================================
  // Functional strict lifecycle and external filter transitions.
  await send("Page.navigate", {
    url: `${origin}/?mode=functional-lifecycle&strict=1`,
  });
  const stateExpr = `JSON.parse(document.querySelector('[data-state="functional"]').textContent)`;
  const state = () => evaluate(stateExpr);
  const commits = () =>
    evaluate(
      `JSON.parse(document.querySelector('[data-commit-log="functional"]').textContent)`,
    );
  const fixtureClick = (selector) =>
    evaluate(
      `document.querySelector(${JSON.stringify(selector)}).click(); true;`,
    );
  const complete = (owner) =>
    fixtureClick(`[data-complete-request="${owner.requestId}"]`);
  const waitState = (condition, label) =>
    until(`(() => { const s = ${stateExpr}; return ${condition}; })()`, label);
  const phases = (snapshot, owner) =>
    snapshot.events
      .filter(
        (e) =>
          e.generation === owner.generation && e.requestId === owner.requestId,
      )
      .map((e) => e.phase);
  const assertRaceOrder = (snapshot, stale, current, expected) => {
    assert.notEqual(stale.generation, current.generation);
    const events = snapshot.events.filter(
      (e) =>
        (e.generation === stale.generation &&
          e.requestId === stale.requestId) ||
        (e.generation === current.generation &&
          e.requestId === current.requestId),
    );
    assert.deepEqual(
      events.map(
        (e) =>
          `${e.requestId === stale.requestId ? "alpha" : "beta"}:${e.phase}`,
      ),
      expected,
    );
  };
  const assertReady = async (group) => {
    const snapshot = await state();
    const log = await commits();
    assert.equal(snapshot.open, true);
    assert.equal(snapshot.statusKind, "ready");
    assert.equal(snapshot.group, group);
    assert.equal(snapshot.total, group === "beta" ? 333 : 667);
    assert.equal(snapshot.paginationKind, "has-more");
    assert.equal(snapshot.acceptedGeneration, snapshot.activeGeneration);
    assert.deepEqual(log.at(-1).itemGroups, [group]);
    assert.equal(snapshot.selectedId, "ent-0001");
    assert.equal(
      await evaluate(
        `document.querySelector('input[name="functional-field"]').value`,
      ),
      "ent-0001",
    );
    assert.equal(
      await evaluate(`document.querySelectorAll('[role="option"]').length`),
      snapshot.loadedCount,
    );
    return { snapshot, commit: log.at(-1) };
  };

  await until(
    `!!document.querySelector('#functional-input')`,
    "functional fixture mounted",
  );
  const effectReplay = await assertStrictActive("functional lifecycle");
  const initial = await state();
  assert.equal(initial.open, true);
  assert.ok(
    initial.initialOwner,
    `initially open Strict Mode retains a live request owner: ${JSON.stringify(initial)}`,
  );
  assert.equal(initial.initialOwner.generation, initial.activeGeneration);
  assert.equal(initial.pendingRequests, 1);
  assert.equal(initial.acceptedGeneration, null);
  assert.equal(initial.lockOwner, null);
  assert.equal(initial.events.filter((e) => e.phase === "started").length, 2);
  await complete(initial.initialOwner);
  const alphaReady = await assertReady("alpha");
  assert.deepEqual(phases(alphaReady.snapshot, initial.initialOwner), [
    "started",
    "completed",
    "applied",
  ]);

  await fixtureClick('[data-clear-commits="functional"]');
  await fixtureClick('[data-filter-btn="functional-beta"]');
  const betaLoading = await state();
  assert.equal(betaLoading.open, true);
  assert.equal(betaLoading.statusKind, "loading");
  assert.equal(
    await evaluate(`document.querySelectorAll('[role="option"]').length`),
    0,
  );
  assert.equal(
    await evaluate(
      `[...document.querySelectorAll('[data-side] button')].some(b => b.textContent.trim() === "Tải thêm")`,
    ),
    false,
  );
  const loadingCommits = await commits();
  assert.ok(loadingCommits.length > 0);
  for (const row of loadingCommits) {
    assert.equal(row.group, "beta");
    assert.equal(row.open, true);
    assert.equal(row.disabled, false);
    assert.equal(row.exposedStatus, "loading");
    assert.equal(row.exposedItemCount, 0);
    assert.deepEqual(row.itemGroups, []);
    assert.equal(row.hasPagination, false);
    assert.equal(row.acceptedGeneration, null);
  }
  await complete(betaLoading.initialOwner);
  const betaReady = await assertReady("beta");
  assert.notEqual(alphaReady.commit.datasetKey, betaReady.commit.datasetKey);

  await fixtureClick('[data-toggle-fail-initial="functional"]');
  await complete((await state()).initialOwner);
  await waitState('s.statusKind === "error"', "strict initial failure");
  const beforeRetry = await state();
  await fixtureClick('[data-double-initial-retry="functional"]');
  const retry = await state();
  assert.equal(retry.pageRequests, beforeRetry.pageRequests + 1);
  assert.equal(retry.initialOwner.generation, beforeRetry.activeGeneration);
  await complete(retry.initialOwner);
  const retried = (await assertReady("beta")).snapshot;
  assert.deepEqual(phases(retried, retry.initialOwner), [
    "started",
    "completed",
    "applied",
  ]);

  await fixtureClick('[data-toggle-stale="functional"]');
  await fixtureClick('[data-filter-btn="functional-alpha"]');
  const staleInitial = (await state()).initialOwner;
  await fixtureClick('[data-filter-btn="functional-beta"]');
  const currentInitial = (await state()).initialOwner;
  await complete(currentInitial);
  const beforeLateInitial = (await assertReady("beta")).snapshot;
  await complete(staleInitial);
  const initialRace = (await assertReady("beta")).snapshot;
  assert.equal(initialRace.initialOwner, null);
  assert.equal(initialRace.acceptedGeneration, currentInitial.generation);
  assert.equal(initialRace.loadedCount, beforeLateInitial.loadedCount);
  assert.equal(initialRace.requestKey, beforeLateInitial.requestKey);
  assertRaceOrder(initialRace, staleInitial, currentInitial, [
    "alpha:started",
    "beta:started",
    "beta:completed",
    "beta:applied",
    "alpha:completed",
    "alpha:discarded",
  ]);

  await fixtureClick('[data-filter-btn="functional-alpha"]');
  await complete((await state()).initialOwner);
  await assertReady("alpha");
  const load = () =>
    evaluate(
      `[...document.querySelectorAll('[data-side] button')].find(b => b.textContent.trim() === "Tải thêm").click(); true;`,
    );
  await load();
  const staleAppend = (await state()).lockOwner;
  await fixtureClick('[data-clear-commits="functional"]');
  await fixtureClick('[data-filter-btn="functional-beta"]');
  const appendTransitionCommits = await commits();
  assert.ok(appendTransitionCommits.length);
  for (const row of appendTransitionCommits) {
    assert.equal(row.open, true);
    assert.equal(row.group, "beta");
    assert.equal(row.exposedItemCount, 0);
    assert.equal(row.hasPagination, false);
  }
  await complete((await state()).initialOwner);
  await assertReady("beta");
  await load();
  const currentAppend = (await state()).lockOwner;
  await complete(staleAppend);
  const appendRace = await state();
  assert.deepEqual(appendRace.lockOwner, currentAppend);
  assert.equal(appendRace.paginationKind, "loading-more");
  assert.equal(appendRace.loadedCount, 20);
  assert.deepEqual(phases(appendRace, staleAppend), [
    "started",
    "completed",
    "discarded",
  ]);
  await complete(currentAppend);
  const appended = (await assertReady("beta")).snapshot;
  assert.equal(appended.loadedCount, 40);
  assert.equal(appended.lockOwner, null);
  assertRaceOrder(appended, staleAppend, currentAppend, [
    "alpha:started",
    "beta:started",
    "alpha:completed",
    "alpha:discarded",
    "beta:completed",
    "beta:applied",
  ]);

  await evaluate(`document.querySelector('#functional-input').focus(); true;`);
  await send("Input.insertText", { text: "0" });
  await send("Input.insertText", { text: "0" });
  await send("Input.insertText", { text: "0" });
  const duringDebounce = await state();
  assert.equal(duringDebounce.searchValue, "000");
  assert.equal(duringDebounce.pageRequests, appended.pageRequests);
  await waitState(
    "s.initialOwner !== null",
    "strict debounced request started",
  );
  const debounced = await state();
  assert.equal(debounced.pageRequests, appended.pageRequests + 1);
  assert.deepEqual(
    debounced.events
      .filter((e) => e.query && e.phase === "started")
      .map((e) => e.query),
    ["000"],
  );

  await fixtureClick("#toggle-functional-mount");
  await until(
    `!document.querySelector('#functional-input') && !document.querySelector('[role="listbox"]')`,
    "functional fixture unmounted",
  );
  const cleanupExpr = `JSON.parse(document.querySelector('#functional-cleanup').textContent)`;
  await until(
    `${cleanupExpr}.length === 2`,
    "actual coordinator cleanup receipt",
  );
  const cleanup = await evaluate(cleanupExpr);
  const released = {
    pendingBefore: 1,
    pendingAfter: 0,
    debouncePending: false,
    initialOwner: null,
    appendOwner: null,
  };
  assert.deepEqual(
    cleanup,
    [released, released],
    "replay and real unmount both release pending work and ownership",
  );
  await fixtureClick("#toggle-functional-mount");
  await until(
    `!!document.querySelector('#functional-input')`,
    "functional fixture remounted",
  );
  const remount = await state();
  assert.equal(remount.open, true);
  assert.ok(remount.initialOwner);
  await complete(remount.initialOwner);
  await assertReady("alpha");

  strictResults.functionalLifecycle = {
    status: "PASS",
    effectReplay,
    initial,
    retry,
    retried,
    initialRace,
    appendRace,
    appended,
    duringDebounce,
    debounced,
    cleanup,
    remount,
  };

  // =========================================================================
  // Impl 08 — Low-Height Mobile Viewports (390x420 & 375x360)
  // =========================================================================
  for (const [vw, vh, snapName] of [
    [390, 420, "13-mobile-390x420"],
    [375, 360, "14-mobile-375x360"],
  ]) {
    await send("Emulation.setDeviceMetricsOverride", {
      width: vw,
      height: vh,
      deviceScaleFactor: 2,
      mobile: true,
      hasTouch: true,
    });
    await send("Page.navigate", {
      url: `${origin}/?mode=portal-probe&case=P01`,
    });
    await until(
      `!!document.querySelector('#portal-input-a')`,
      `${vw}x${vh} mount`,
    );
    await delay(80);
    const mobilePt = await evaluate(`(() => {
      const r = document.querySelector('#portal-input-a').getBoundingClientRect();
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    })()`);
    await send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: mobilePt.x, y: mobilePt.y }],
    });
    await send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await until(
      `!!document.querySelector('[role="listbox"]')`,
      `${vw}x${vh} open`,
    );
    const metrics = await evaluate(`(() => {
      const box = document.querySelector('[role="listbox"]');
      const popup = box.closest('[data-side]');
      const pr = popup.getBoundingClientRect();
      return {
        overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        popupWidth: pr.width,
        popupHeight: pr.height,
        popupTop: pr.top,
        popupBottom: pr.bottom,
        viewportHeight: window.innerHeight,
        viewportWidth: window.innerWidth,
      };
    })()`);
    assert.equal(metrics.overflowX, false, `${vw}x${vh} horizontal overflow`);
    assert.equal(metrics.clientWidth, vw, `${vw}x${vh} true unscaled width`);
    assert.ok(metrics.popupHeight > 40, `${vw}x${vh} popup visible`);
    assert.ok(metrics.popupTop >= 0, `${vw}x${vh} popup top inside viewport`);
    assert.ok(
      metrics.popupBottom <= metrics.viewportHeight + 1,
      `${vw}x${vh} popup stays within low viewport height`,
    );
    await snap(snapName);
    await clickCenter('[role="option"]');
    await until(
      `!document.querySelector('[role="listbox"]')`,
      `${vw}x${vh} selected`,
    );
    responsiveLowResults[`${vw}x${vh}`] = metrics;
  }

  // Restore desktop viewport cleanly
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });

  const task06Evidence = {
    ssrUnitTests: {
      executionOwner: "ui-test-runner",
      status: "NOT_RUN_BY_THIS_HARNESS",
    },
    serverRenderedFixture: { status: "PASS", manifest: ssrManifest },
    hydration: { status: "PASS", scenarios: hydrationResults, hydrationErrors },
    strictMode: { status: "PASS", probes: strictResults },
    portalMatrix: {
      status: "PASS",
      cases: portalResults,
      observerControls: portalObserverControls,
    },
    formValidationMatrix: { status: "PASS", cases: formResults },
    overlayMatrix: { status: "PASS", variants: overlayResults },
    filterTransition: {
      status: "PASS",
      initial: {
        status: "PASS",
        alphaReady,
        betaLoading,
        loadingCommits,
        betaReady,
        staleInitial,
        currentInitial,
        initialRace,
      },
      append: {
        status: "PASS",
        staleAppend,
        currentAppend,
        appendRace,
        appendTransitionCommits,
        appended,
      },
    },
    responsiveLowViewports: { status: "PASS", viewports: responsiveLowResults },
    accessibility,
    manualVerification: {
      mobileVirtualKeyboard: "NOT TESTED",
      screenReader: "NOT TESTED",
      osWindowFocus: "NOT TESTED",
    },
  };

  await writeFile(
    join(outputDir, "task06-acceptance-evidence.json"),
    JSON.stringify(task06Evidence, null, 2),
  );

  return task06Evidence;
}
