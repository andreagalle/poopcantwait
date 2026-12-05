import { Asset } from 'playcanvas';
import type { AppBase } from 'playcanvas';

import type { Quality } from './quality';
import { ASSETS, assetUrl } from './registry';
import type { AssetId } from './registry';

/** The file an asset loads from in a quality: its HD twin in HD, where it has one. */
export function fileFor(id: AssetId, quality: Quality): string {
    const entry = ASSETS[id];
    return quality === 'hd' && 'hd' in entry ? entry.hd : entry.file;
}

/** The tag an asset loaded from its HD twin carries, for views that place the two sets differently. */
const HD_TAG = 'hd';

/** Whether this asset came from the HD set (its felt twin may have stood in for it). */
export function isHd(asset: Asset): boolean {
    return asset.tags.has(HD_TAG);
}

function loadOne(app: AppBase, id: AssetId, file: string): Promise<Asset | null> {
    const asset = new Asset(id, ASSETS[id].kind === 'texture' ? 'texture' : 'container', { url: assetUrl(file) });
    if (file !== ASSETS[id].file) {
        asset.tags.add(HD_TAG);
    }
    app.assets.add(asset);
    return new Promise((resolve) => {
        asset.ready(() => resolve(asset.resource ? asset : null));
        asset.once('error', () => {
            app.assets.remove(asset);
            resolve(null);
        });
        app.assets.load(asset);
    });
}

/**
 * Loads models (as `container` assets) and textures from the registry (docs/ASSET_PIPELINE.md), in HD or in felt
 * (`quality`). Resolves with the ones that loaded: an HD file that fails falls back to its felt twin, and an asset that
 * fails altogether is left out, so whatever it stands for keeps its greybox look and a missing file never stops the
 * game. `onProgress` hears the share loaded so far, from 0 to 1.
 */
export async function loadAssets(
    app: AppBase,
    ids: readonly AssetId[],
    quality: Quality = 'sd',
    onProgress?: (share: number) => void
): Promise<Map<AssetId, Asset>> {
    let done = 0;
    const results = await Promise.all(
        ids.map(async (id) => {
            const file = fileFor(id, quality);
            let asset = await loadOne(app, id, file);
            if (!asset && file !== ASSETS[id].file) {
                asset = await loadOne(app, id, ASSETS[id].file);
            }
            onProgress?.(++done / ids.length);
            return [id, asset] as const;
        })
    );
    const loaded = new Map<AssetId, Asset>();
    for (const [id, asset] of results) {
        if (asset) {
            loaded.set(id, asset);
        }
    }
    return loaded;
}
