import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { inspectStage, inspectBorderlessControls } from './stage-helpers.mjs';

const base = process.env.STAGE_URL || 'http://127.0.0.1:4173/';
const folder = process.argv[2] || 'test-results/waterfront-visual';
const seed = 20260916;
await mkdir(folder, {recursive: true});
const browser = await chromium.launch({args:['--enable-unsafe-swiftshader', '--use-angle=swiftshader']});
try {
  for (const backend of ['canvas', 'webgl']) {
    const errors = [];
    const page = await browser.newPage({viewport:{width:680,height:800}, reducedMotion:'reduce'});
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const advance = seconds => page.evaluate(t => {
      const qa = window.__firecrackersQA;
      qa.advance(t);
      qa.render();
    }, seconds);
    const button = name => page.getByRole('button',{name, exact:true});
    await page.goto(`${base}?backend=${backend}&qa=1&seed=${seed}`);
    await page.waitForSelector('main[data-presented="true"]', {timeout:90000});
    // Test before the guide expires, independent of how long the resize loop takes.
    const guide = page.locator('.startup-ready-note');
    await guide.waitFor({state:'visible'});
    const overlap = await guide.evaluate(note => {
      const box = note.getBoundingClientRect();
      const tray = document.querySelector('[data-family-tray]').getBoundingClientRect();
      return box.left < tray.right && box.right > tray.left && box.top < tray.bottom && box.bottom > tray.top;
    });
    assert.equal(overlap,false,backend+' opening hint clears the 680px one-column tray');
    await inspectStage(page);
    console.log('PASS',backend,'680x800 opening hint and launch buttons');
    await page.evaluate(() => window.__firecrackersQA.freeze(true));
    for (const [width,height] of [[1024,660],[320,480],[390,844],[844,390],[1280,800]]) {
      await page.setViewportSize({width,height});
      await inspectStage(page);
      await inspectBorderlessControls(page);
      await advance(0);
      const label = `${backend}-${width}x${height}`;
      const state = await page.evaluate(() => {
        const {moon,backend} = window.__firecrackersQA.snapshot();
        const tools = document.querySelector('.experience-actions').getBoundingClientRect();
        return {backend,moon,obscured:moon.x+moon.radius>tools.left && moon.x-moon.radius<tools.right && moon.y-moon.radius<tools.bottom};
      });
      assert.ok(state.backend.toLowerCase().startsWith(backend), label);
      assert.equal(state.obscured,false, `${label} moon is clear of the toolbar`);
      await button('Explore the waterfront').click();
      const covered = await page.locator('[data-family-icon]').evaluateAll(elements => elements.filter(element => {
        const r = element.getBoundingClientRect();
        return !element.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
      }).map(element => element.dataset.familyIcon));
      assert.deepEqual(covered,[],label);
      await page.keyboard.press('Escape');
      assert.equal(await button('Explore the waterfront').getAttribute('aria-expanded'),'false');
      console.log('PASS',label);
    }
    await button('Browse fireworks').click();
    await button('Close panel').click();
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Browse fireworks');
    for (const [id,seconds] of [['gold-willow',6.15],['grand-finale',5.95]]) {
      await page.locator(`[data-family-icon="${id}"]`).click();
      await page.mouse.move(1,1);
      await advance(seconds);
      await page.waitForFunction(() => window.__firecrackersQA.snapshot().particles > 0);
      assert.equal(await page.locator('.startup-ready-note').count(),0);
      await page.screenshot({path:`${folder}/${backend}-1280x800-${seed}-${id}.png`});
      await advance(40);
    }
    assert.deepEqual(errors,[]);
    await page.close();
    console.log('PASS',backend,'catalogue focus return and both bursts');
  }
} finally {
  await browser.close();
}
