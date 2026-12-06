/**
 * Every runtime asset, by dotted id, mapped to its file under `public/assets/` (docs/ASSET_PIPELINE.md, Conventions).
 * Every committed asset has an entry here and in `art/manifest.json`. The art pass (milestone M6) adds them one set at a
 * time; anything without an asset keeps its greybox stand-in. Most have an HD twin under `hd/`, realistic and more
 * detailed, which the game loads instead when it runs in HD (`assets/quality.ts`).
 */
export interface AssetEntry {
    readonly kind: 'model' | 'texture' | 'image' | 'audio';
    /** Path under `public/assets/`, for example `models/food/burger.glb`. */
    readonly file: string;
    /** The HD twin, a path under `public/assets/hd/` that mirrors `file`, for example `hd/models/food/burger.glb`. */
    readonly hd?: string;
}

export const ASSETS = {
    'char.benny': { kind: 'model', file: 'models/benny/benny.glb', hd: 'hd/models/benny/benny.glb' },
    'toilet.cabin': { kind: 'model', file: 'models/toilets/cabin.glb', hd: 'hd/models/toilets/cabin.glb' },
    'vehicle.car-green': {
        kind: 'model',
        file: 'models/vehicles/car-green.glb',
        hd: 'hd/models/vehicles/car-green.glb'
    },
    'vehicle.car-orange': {
        kind: 'model',
        file: 'models/vehicles/car-orange.glb',
        hd: 'hd/models/vehicles/car-orange.glb'
    },
    'vehicle.van-blue': { kind: 'model', file: 'models/vehicles/van-blue.glb', hd: 'hd/models/vehicles/van-blue.glb' },
    'vehicle.car-yellow': {
        kind: 'model',
        file: 'models/vehicles/car-yellow.glb',
        hd: 'hd/models/vehicles/car-yellow.glb'
    },
    'vehicle.bus-red': { kind: 'model', file: 'models/vehicles/bus-red.glb', hd: 'hd/models/vehicles/bus-red.glb' },
    'food.burger': { kind: 'model', file: 'models/food/burger.glb', hd: 'hd/models/food/burger.glb' },
    'food.chicken-leg': { kind: 'model', file: 'models/food/chicken-leg.glb', hd: 'hd/models/food/chicken-leg.glb' },
    'food.pizza-slice': { kind: 'model', file: 'models/food/pizza-slice.glb', hd: 'hd/models/food/pizza-slice.glb' },
    'food.hot-dog': { kind: 'model', file: 'models/food/hot-dog.glb', hd: 'hd/models/food/hot-dog.glb' },
    'food.donut': { kind: 'model', file: 'models/food/donut.glb', hd: 'hd/models/food/donut.glb' },
    'food.fries': { kind: 'model', file: 'models/food/fries.glb', hd: 'hd/models/food/fries.glb' },
    'food.ice-cream-cone': {
        kind: 'model',
        file: 'models/food/ice-cream-cone.glb',
        hd: 'hd/models/food/ice-cream-cone.glb'
    },
    'food.beans': { kind: 'model', file: 'models/food/beans.glb', hd: 'hd/models/food/beans.glb' },
    'food.cabbage': { kind: 'model', file: 'models/food/cabbage.glb', hd: 'hd/models/food/cabbage.glb' },
    'food.brussels-sprouts': {
        kind: 'model',
        file: 'models/food/brussels-sprouts.glb',
        hd: 'hd/models/food/brussels-sprouts.glb'
    },
    'food.broccoli': { kind: 'model', file: 'models/food/broccoli.glb', hd: 'hd/models/food/broccoli.glb' },
    'food.cauliflower': { kind: 'model', file: 'models/food/cauliflower.glb', hd: 'hd/models/food/cauliflower.glb' },
    'food.carrot': { kind: 'model', file: 'models/food/carrot.glb', hd: 'hd/models/food/carrot.glb' },
    'tree.plane': { kind: 'model', file: 'models/trees/plane.glb', hd: 'hd/models/trees/plane.glb' },
    'tree.poplar': { kind: 'model', file: 'models/trees/poplar.glb', hd: 'hd/models/trees/poplar.glb' },
    'tree.fir': { kind: 'model', file: 'models/trees/fir.glb', hd: 'hd/models/trees/fir.glb' },
    'tree.willow': { kind: 'model', file: 'models/trees/willow.glb', hd: 'hd/models/trees/willow.glb' },
    'tree.cherry': { kind: 'model', file: 'models/trees/cherry.glb', hd: 'hd/models/trees/cherry.glb' },
    'tree.maple': { kind: 'model', file: 'models/trees/maple.glb', hd: 'hd/models/trees/maple.glb' },
    'tree.lime': { kind: 'model', file: 'models/trees/lime.glb', hd: 'hd/models/trees/lime.glb' },
    'prop.lamp': { kind: 'model', file: 'models/props/lamp.glb', hd: 'hd/models/props/lamp.glb' },
    'prop.bench': { kind: 'model', file: 'models/props/bench.glb', hd: 'hd/models/props/bench.glb' },
    'prop.hydrant': { kind: 'model', file: 'models/props/hydrant.glb', hd: 'hd/models/props/hydrant.glb' },
    'street.traffic-light': {
        kind: 'model',
        file: 'models/street/traffic-light.glb',
        hd: 'hd/models/street/traffic-light.glb'
    },
    'street.stop-sign': { kind: 'model', file: 'models/street/stop-sign.glb', hd: 'hd/models/street/stop-sign.glb' },
    'street.give-way': { kind: 'model', file: 'models/street/give-way.glb', hd: 'hd/models/street/give-way.glb' },
    'street.crossing-sign': {
        kind: 'model',
        file: 'models/street/crossing-sign.glb',
        hd: 'hd/models/street/crossing-sign.glb'
    },
    'street.speed-30': { kind: 'model', file: 'models/street/speed-30.glb', hd: 'hd/models/street/speed-30.glb' },
    'street.bus-shelter': {
        kind: 'model',
        file: 'models/street/bus-shelter.glb',
        hd: 'hd/models/street/bus-shelter.glb'
    },
    'texture.facade-atlas': {
        kind: 'texture',
        file: 'textures/facade-atlas.webp',
        hd: 'hd/textures/facade-atlas.webp'
    },
    'texture.felt-plain': { kind: 'texture', file: 'textures/felt-plain.webp', hd: 'hd/textures/ground.webp' },
    /** HD only: the sky the HD town takes its ambient light and reflections from (an equirectangular image). */
    'texture.sky': { kind: 'texture', file: 'hd/textures/sky.webp' }
} as const satisfies Record<string, AssetEntry>;

export type AssetId = keyof typeof ASSETS;

/**
 * The URL of an asset file, relative to the page (`./assets/...` with the default base), so the build works under the
 * GitHub Pages subpath. Never `/assets/...`.
 */
export function assetUrl(file: string, base: string = import.meta.env.BASE_URL): string {
    const prefix = base.endsWith('/') ? base : `${base}/`;
    return `${prefix}assets/${file.replace(/^\/+/, '')}`;
}
