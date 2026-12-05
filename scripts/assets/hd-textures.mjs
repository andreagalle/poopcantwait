#!/usr/bin/env node
/**
 * Draws the two procedural textures of the HD set (docs/ASSET_PIPELINE.md, HD set), no generation needed:
 *
 * - `tmp/hd-sky.png`, the sky the HD town takes its ambient light and reflections from (`texture.sky`): an
 *   equirectangular image, 1024 x 512, a hazy blue zenith fading to a warm pale horizon over warm grey ground. It has no sun disc,
 *   so it reads the same whichever way the engine maps it.
 * - `tmp/hd-ground.png`, the fine grain of asphalt, paving and grass for the HD ground (`texture.felt-plain`'s twin):
 *   512 px, seamless, near white so the vertex colours tint it, as bright on average as the felt tile it replaces.
 *
 *   node scripts/assets/hd-textures.mjs   then   npm run assets:optimize -- tmp/hd-sky.png \
 *       public/assets/hd/textures/sky.webp --preset hd-texture   (and the same for tmp/hd-ground.png at 512 px)
 */
import sharp from 'sharp';

/** A seeded generator, so the textures come out the same every run. */
function random(seed) {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const smooth = (t) => t * t * (3 - 2 * t);

export function sky(width = 1024, height = 512) {
    // Pale and warm near the horizon, as a hazy afternoon: its light on the ground comes out as bright and as warm as the
    // felt town's flat ambient (src/render/lighting.ts), with shadows a touch cooler
    const zenith = [176, 192, 222];
    const high = [206, 212, 228];
    const horizon = [240, 236, 228];
    const ground = [170, 160, 145];
    const deep = [130, 122, 110];
    const data = Buffer.alloc(width * height * 3);
    for (let y = 0; y < height; y++) {
        // v from 0 (straight up) to 1 (straight down); the horizon is at 0.5
        const v = (y + 0.5) / height;
        let c;
        if (v < 0.3) {
            c = mix(zenith, high, smooth(v / 0.3));
        } else if (v < 0.5) {
            c = mix(high, horizon, smooth((v - 0.3) / 0.2));
        } else if (v < 0.53) {
            c = mix(horizon, ground, smooth((v - 0.5) / 0.03));
        } else {
            c = mix(ground, deep, smooth((v - 0.53) / 0.47));
        }
        for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 3;
            data[i] = c[0];
            data[i + 1] = c[1];
            data[i + 2] = c[2];
        }
    }
    return sharp(data, { raw: { width, height, channels: 3 } }).png();
}

/** Seamless value noise: a lattice of `cells` by `cells` random values, wrapped, smoothly interpolated. */
function noiseLayer(size, cells, next) {
    const lattice = Array.from({ length: cells * cells }, next);
    const at = (x, y) => lattice[((y + cells) % cells) * cells + ((x + cells) % cells)];
    const out = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const fx = (x / size) * cells;
            const fy = (y / size) * cells;
            const x0 = Math.floor(fx);
            const y0 = Math.floor(fy);
            const tx = smooth(fx - x0);
            const ty = smooth(fy - y0);
            const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx;
            const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
            out[y * size + x] = top + (bottom - top) * ty - 0.5;
        }
    }
    return out;
}

export function ground(size = 512, mean = 244.5) {
    const next = random(20261202);
    const layers = [
        [4, 2],
        [16, 3],
        [64, 5],
        [256, 8]
    ].map(([cells, amp]) => ({ noise: noiseLayer(size, cells, next), amp }));
    const value = new Float32Array(size * size);
    for (let i = 0; i < value.length; i++) {
        let v = mean;
        for (const { noise, amp } of layers) {
            v += noise[i] * amp * 2;
        }
        // Grit: a few darker and lighter specks, like the stones in asphalt or concrete
        const r = next();
        if (r < 0.025) {
            v -= 18 + next() * 20;
        } else if (r < 0.04) {
            v += 6 + next() * 6;
        }
        value[i] = v;
    }
    const average = value.reduce((t, v) => t + v, 0) / value.length;
    const data = Buffer.alloc(size * size * 3);
    for (let i = 0; i < value.length; i++) {
        const v = Math.max(0, Math.min(255, Math.round(value[i] - average + mean)));
        data[i * 3] = v;
        data[i * 3 + 1] = v;
        data[i * 3 + 2] = v;
    }
    return sharp(data, { raw: { width: size, height: size, channels: 3 } }).png();
}

if (import.meta.url === `file://${process.argv[1]}`) {
    await sky().toFile('tmp/hd-sky.png');
    await ground().toFile('tmp/hd-ground.png');
    console.log('tmp/hd-sky.png, tmp/hd-ground.png');
}
