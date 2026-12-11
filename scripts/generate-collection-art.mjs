import { writeFile } from 'node:fs/promises';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

// The compact palette shares the same authored art as the full-size controls.
const server = await createServer({
    configFile: false,
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, ws: false },
    appType: 'custom',
});
try {
    const { FAMILIES } = await server.ssrLoadModule('/src/engine/catalog.ts');
    const { FireworkGlyph } = await server.ssrLoadModule('/src/ui/FireworkGlyph.tsx');
    const { FirecrackerArt } = await server.ssrLoadModule('/src/ui/FirecrackerArt.tsx');
    const symbols = FAMILIES.map(({ id, color }, index) => {
        const render = (component, props, attributes, prefix) => renderToStaticMarkup(
            createElement(component, { family: id, ...props }), { identifierPrefix: `palette-${index}-${prefix}-` },
        ).replace(/^<svg([^>]*)>/, (_, opening) => {
            const viewBox = opening.match(/viewBox="([^"]+)"/)[1];
            const style = opening.match(/style="[^"]+"/)?.[0] ?? '';
            return `<svg viewBox="${viewBox}" ${attributes} ${style}>`;
        });
        const burst = render(FireworkGlyph, { color }, 'x="5" y="5" width="34" height="34"', 'burst');
        const rocket = render(FirecrackerArt, { size: 28 }, 'x="30" y="18" width="15" height="28" fill="none" overflow="visible"', 'paper');
        return `<symbol id="${id}" viewBox="0 0 44 44" overflow="visible">${burst}${rocket}</symbol>`;
    });
    await writeFile('src/ui/collection-art.svg', [
        '<svg xmlns="http://www.w3.org/2000/svg">',
        '<style>.spark-cracker-art-name{fill:var(--spark-cracker-neon,#ffdd85);stroke:#06121f;stroke-width:.45;stroke-linejoin:round;paint-order:stroke}</style>',
        ...symbols, '</svg>', '',
    ].join('\n'));
} finally {
    await server.close();
}
