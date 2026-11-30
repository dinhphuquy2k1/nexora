import assert from "node:assert/strict";

/** Extend the existing four-consumer runner; no separate browser or page model. */
export async function verifyLargePagination({
  send,
  evaluate,
  click,
  width,
  total,
}) {
  const receipts = [];
  for (const name of ["customer", "retail"]) {
    const root = `[data-pager-filter-case="${name}"]`;
    const state = async () =>
      (
        await evaluate(
          "JSON.parse(document.querySelector('[data-pager-fixture-state]').textContent)",
        )
      )[name];
    const initial = await state();
    assert.equal(
      Number(await evaluate(`document.querySelector('${root} select').value`)),
      initial.pageSize,
    );
    const last = Math.max(1, Math.ceil(total / initial.pageSize));
    async function inspect(stage, expectedPage) {
      assert.equal(
        (await state()).page,
        expectedPage,
        "real callback must update feature fixture state",
      );
      const count = await evaluate(
        `document.querySelectorAll('${root} nav button,${root} select').length`,
      );
      const controls = [];
      for (let i = 0; i < count; i++) {
        const selector = `${root} :is(nav button,select)`;
        await evaluate(
          `document.querySelectorAll('${selector}')[${i}].scrollIntoView({block:'center',inline:'nearest'});true`,
        );
        const m = await evaluate(
          `(()=>{const e=document.querySelectorAll('${selector}')[${i}],f=e.closest('[data-list-pagination-footer]'),rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}},r=rect(e),fr=rect(f),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2),s=getComputedStyle(e),clips=[];for(let a=e.parentElement;a;a=a.parentElement){const c=getComputedStyle(a);if(/hidden|clip|auto|scroll/.test(c.overflowX+' '+c.overflowY)){const ar=rect(a);clips.push({x:!/hidden|clip|auto|scroll/.test(c.overflowX)||r.left>=ar.left-1&&r.right<=ar.right+1,y:!/hidden|clip|auto|scroll/.test(c.overflowY)||r.top>=ar.top-1&&r.bottom<=ar.bottom+1});}}let textBounds=null;if(/^Trang [0-9]+$/.test(e.getAttribute('aria-label')??'')){const range=document.createRange();range.selectNodeContents(e);textBounds=rect(range);}return {rect:r,documentRect:{left:r.left+scrollX,right:r.right+scrollX,top:r.top+scrollY,bottom:r.bottom+scrollY},grouped:e.parentElement.tagName==='SPAN'&&['flex','inline-flex'].includes(getComputedStyle(e.parentElement).display)&&e.parentElement.querySelectorAll('button').length===1,footer:fr,disabled:e.disabled,label:e.getAttribute('aria-label'),text:e.textContent.trim(),display:s.display,visibility:s.visibility,client:e.clientWidth,scroll:e.scrollWidth,hittable:hit===e||e.contains(hit),clips,textBounds,control:parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--control-size-default')),selected:e.getAttribute('aria-current'),inViewport:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight};})()`,
        );
        const documentNode = await send("DOM.getDocument", { depth: 0 });
        // nth-of-type cannot select across mixed parents; mark only this owned fixture node.
        await evaluate(
          `document.querySelectorAll('${selector}')[${i}].setAttribute('data-large-control','current');true`,
        );
        const { nodeId } = await send("DOM.querySelector", {
          nodeId: documentNode.root.nodeId,
          selector: `${root} [data-large-control=current]`,
        });
        const ax = await send("Accessibility.getPartialAXTree", {
          nodeId,
          fetchRelatives: false,
        });
        m.accessibleName = ax.nodes.find((n) => !n.ignored)?.name?.value;
        await evaluate(
          `document.querySelector('${root} [data-large-control=current]').removeAttribute('data-large-control');true`,
        );
        assert.ok(m.accessibleName, "actual accessible name required");
        assert.equal(
          m.hittable,
          true,
          `${name}/${stage}/${m.label ?? "select"} hit target`,
        );
        assert.equal(m.inViewport, true);
        assert.ok(m.rect.width > 0 && m.rect.height === m.control);
        assert.notEqual(m.display, "none");
        assert.notEqual(m.visibility, "hidden");
        assert.ok(
          m.rect.left >= m.footer.left - 1 &&
            m.rect.right <= m.footer.right + 1,
        );
        assert.ok(
          m.rect.top >= m.footer.top - 1 &&
            m.rect.bottom <= m.footer.bottom + 1,
        );
        assert.ok(m.scroll <= m.client + 1, "no clipped control content");
        assert.ok(
          m.clips.every((c) => c.x && c.y),
          "no clipping ancestor hides control",
        );
        if (m.textBounds) {
          assert.equal(
            m.text,
            m.label.slice(6),
            "full authoritative numeric text",
          );
          assert.equal(m.accessibleName, m.label);
          assert.equal(m.grouped, true, "canonical grouped-number wrapper");
          assert.ok(
            m.textBounds.left >= m.rect.left &&
              m.textBounds.right <= m.rect.right,
          );
          assert.ok(
            m.textBounds.top >= m.rect.top &&
              m.textBounds.bottom <= m.rect.bottom,
          );
        }
        controls.push(m);
      }
      const numbers = controls.filter((c) =>
        /^Trang [0-9]+$/.test(c.label ?? ""),
      );
      assert.ok(
        numbers.length >= 3,
        "fixture must exercise actual numeric controls",
      );
      assert.ok(
        numbers.every((c) => c.textBounds !== null),
        "every numeric label must execute range clipping assertions",
      );
      for (let i = 0; i < controls.length; i++)
        for (let j = i + 1; j < controls.length; j++) {
          const a = controls[i].documentRect,
            b = controls[j].documentRect;
          const overlapX =
            Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const overlapY =
            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          assert.ok(
            overlapX <= 1 || overlapY <= 1,
            "distinct interactive controls must not overlap",
          );
        }
      const current = controls.filter((c) => c.selected === "page");
      assert.equal(current.length, 1);
      assert.equal(current[0].text, String(expectedPage));
      const expectedDisabled =
        expectedPage === 1
          ? ["Trang đầu", "Trang trước"]
          : expectedPage === last
            ? ["Trang sau", "Trang cuối"]
            : [];
      for (const label of [
        "Trang đầu",
        "Trang trước",
        "Trang sau",
        "Trang cuối",
      ])
        assert.equal(
          controls.find((c) => c.label === label).disabled,
          expectedDisabled.includes(label),
        );
      receipts.push({ name, stage, page: expectedPage, last, controls });
    }
    await inspect("initial", 2);
    await click(`${root} [aria-label="Trang cuối"]`);
    await inspect("last", last);
    await click(`${root} [aria-label="Trang đầu"]`);
    await inspect("first", 1);
    // Return to the initial state before the next viewport's independent run.
    await click(`${root} [aria-label="Trang 2"]`);
    assert.equal((await state()).page, 2);
  }
  console.log(
    "LARGE_PAGER_INTERACTION_PASS",
    JSON.stringify({ width, total, receipts }),
  );
}
