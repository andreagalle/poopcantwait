import { existsSync, readFileSync, statSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { ASSETS } from '../../src/assets/registry.ts';

/**
 * Every asset in the registry is a committed file with its provenance in art/manifest.json (docs/ASSET_PIPELINE.md),
 * and so is its HD twin: a record of its own, with the same id and `"quality": "hd"`.
 */
describe('asset files', () => {
    const manifest = JSON.parse(readFileSync('art/manifest.json', 'utf8'));
    const files = Object.entries(ASSETS).flatMap(([id, entry]) => [
        // An asset only the HD town uses (the sky) has its file under hd/ and no twin
        { id, quality: entry.file.startsWith('hd/') ? 'hd' : 'sd', file: `public/assets/${entry.file}` },
        ...('hd' in entry ? [{ id, quality: 'hd', file: `public/assets/${entry.hd}` }] : [])
    ]);

    for (const { id, quality, file } of files) {
        it(`${id} (${quality}) is in public/assets/ and in the manifest, with its real size`, () => {
            expect(existsSync(file), file).toBe(true);
            const record = manifest.assets.find(
                (a) => a.id === id && (a.quality ?? 'sd') === quality && a.file === file
            );
            expect(record, `${id} ${quality}`).toBeDefined();
            expect(record.bytes).toBe(statSync(file).size);
            expect(typeof record.license).toBe('string');
        });
    }

    it('lists nothing in the manifest that the registry does not know', () => {
        for (const record of manifest.assets) {
            expect(files.map((f) => f.file)).toContain(record.file);
        }
    });
});
