import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const targets = [['baseline', process.env.BASELINE_URL], ['candidate', process.env.CANDIDATE_URL]].filter(([,url]) => url);
if (!targets.length) throw Error('Provide BASELINE_URL or CANDIDATE_URL.');
const out = process.env.GRAPHICS_OUT || 'test-results/graphics-review';
const backends = (process.env.GRAPHICS_BACKENDS || 'webgl,canvas,webgpu').split(',');
const report = [];
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });

async function sample(page) {
    return page.evaluate(async () => {
        const api = window.__firecrackersQA;
        const before = api.snapshot();
        const callbacks = [], submitted = [], intervals = [];
        let previousCallback, previousSubmission, observed = api.timing().frames;
        await new Promise(resolve => {
            let began;
            function tick(now) {
                began ??= now;
                if (previousCallback !== undefined) callbacks.push(now - previousCallback);
                previousCallback = now;
                const timing = api.timing();
                if (timing.frames !== observed) {
                    if (previousSubmission !== undefined) intervals.push(now - previousSubmission);
                    submitted.push(timing);
                    previousSubmission = now;
                    observed = timing.frames;
                }
                if (now - began < 4000) requestAnimationFrame(tick);
                else resolve();
            }
            requestAnimationFrame(tick);
        });
        function summarize(values) {
            const sorted = values.filter(Number.isFinite).sort((a,b) => a-b);
            return sorted.length ? { count: sorted.length, p50: sorted[Math.floor(sorted.length * .5)],
                p95: sorted[Math.floor(sorted.length * .95)], max: sorted.at(-1) } : null;
        }
        const after = api.snapshot();
        const fields = ['submitMs', 'particleSubmitMs', 'environmentSubmitMs', 'depthSubmitMs', 'waterSubmitMs', 'postSubmitMs'];
        return { backend: after.backend, quality: after.quality, resolutionScale: after.resolutionScale,
            submitted: after.frames - before.frames, launched: after.launched - before.launched, bursts: after.bursts - before.bursts,
            intervals: summarize(intervals), callbacks: summarize(callbacks),
            cpu: Object.fromEntries(fields.map(field => [field, summarize(submitted.map(t => t[field]))])) };
    });
}
async function review(label, base, backend) {
    const phone = backend === 'canvas';
    const viewport = phone ? { width: 390, height: 844 } : { width: 1280, height: 800 };
    const page = await browser.newPage({ viewport, serviceWorkers: 'block' });
    const row = { label, backend, viewport, errors: [] };
    report.push(row);
    page.on('pageerror', error => row.errors.push(error.message));
    try {
        await page.addInitScript(() => {
            localStorage.setItem('firecrackers.preferences.v1', JSON.stringify({
                version: 4, onboarded: true, quality: 'standard', sound: false, adaptiveResolution: false,
            }));
            const ready = new MutationObserver(() => {
                if (!document.querySelector('main[data-ready="true"][data-presented="true"]')) return;
                window.reviewReady = performance.now();
                ready.disconnect();
            });
            ready.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-ready', 'data-presented'] });
        });
        const url = new URL(base);
        url.search = new URLSearchParams({ qa: '1', seed: '42', backend });
        await page.goto(url.href, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.reviewReady && window.__firecrackersQA, null, { timeout: 45000 });
        row.startup = await page.evaluate(() => {
            const s = window.__firecrackersQA.snapshot();
            const resources = performance.getEntriesByType('resource').filter(e => e.name.startsWith(location.origin) && e.responseEnd <= window.reviewReady);
            const box = selector => {
                const r = document.querySelector(selector)?.getBoundingClientRect();
                return r ? [r.x, r.y, r.width, r.height] : null;
            };
            return { readyMs: window.reviewReady, backend: s.backend, quality: s.quality, boats: s.riverBoats, people: s.riverSeatedFigures,
                version: document.querySelector('main').dataset.version, svgDescendants: document.querySelectorAll('svg *').length,
                resources: resources.map(e => ({ path: new URL(e.name).pathname, bytes: e.encodedBodySize, end: e.responseEnd })),
                tip: box('.startup-ready-note'), waterfront: box('.world-tools > button') };
        });
        console.log(label, backend, 'ready', Math.round(row.startup.readyMs), row.startup.backend);
        await page.screenshot({ path: join(out, `${label}-${backend}-ready.png`) });
        const expected = { webgpu: 'WebGPU', webgl: 'WebGL 2', canvas: 'Canvas 2D · compatibility' }[backend];
        if (row.startup.backend !== expected) throw Error(`Expected ${expected}, got ${row.startup.backend}`);
        if (phone) {
            await page.getByRole('button', { name: 'Explore the waterfront' }).click();
            await page.getByRole('button', { name: 'Watch boats' }).click();
            await page.waitForTimeout(1800);
            row.closeup = await sample(page);
            await page.screenshot({ path: join(out, `${label}-canvas-closeup.png`) });
            await page.getByRole('button', { name: 'Return to sky' }).click();
        } else {
            await page.waitForTimeout(2500);
            row.idle = await sample(page);
            await page.getByRole('button', { name: 'Explore the waterfront' }).click();
            await page.getByRole('button', { name: 'Lively Celebration' }).click();
            await page.getByRole('button', { name: 'Explore the waterfront' }).click();
            // Sample a genuine multi-shell burst. QA advances only the approach.
            await page.evaluate(() => {
                const s = window.__firecrackersQA.snapshot();
                window.__firecrackersQA.advance(Math.max(0, s.lively.nextBurst - s.time - .65));
            });
            row.dense = await sample(page);
            await page.screenshot({ path: join(out, `${label}-${backend}-dense.png`) });
        }
        if (row.errors.length) throw Error(row.errors.join('\n'));
    } catch (error) {
        row.failure = String(error);
        process.exitCode = 1;
        console.error(label, backend, row.failure);
    } finally {
        await page.close();
        await writeFile(join(out, 'report.json'), JSON.stringify({ chrome: browser.version(), cases: report }, null, 2));
    }
}
try {
    for (const backend of backends) for (const [label, url] of targets) await review(label, url, backend);
} finally {
    await browser.close();
}
