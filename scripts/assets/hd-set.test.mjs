import { readdirSync } from 'node:fs';

import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { readMarker } from './ai-marker.mjs';
import { ground, sky } from './hd-textures.mjs';
import { fitToRig, transferWeights } from './transfer-skin.mjs';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const HD = 'public/assets/hd/models';

async function read(file) {
    const doc = await io.read(file);
    const root = doc.getRoot();
    const primitives = root.listMeshes().flatMap((m) => m.listPrimitives());
    const b = getBounds(root.listScenes()[0]);
    return { doc, primitives, size: b.max.map((v, i) => v - b.min[i]), min: b.min };
}

/**
 * The HD set fits the views the felt set was made for (docs/ASSET_PIPELINE.md, HD set): props, trees and signs are
 * drawn instanced from their first mesh, so each is one mesh with one material, and the street furniture built in code
 * stands at the size the game draws it.
 */
describe('HD models', () => {
    for (const dir of ['props', 'street', 'trees', 'food']) {
        for (const file of readdirSync(`${HD}/${dir}`)) {
            it(`${dir}/${file} is one mesh with one material`, async () => {
                const { primitives } = await read(`${HD}/${dir}/${file}`);
                expect(primitives).toHaveLength(1);
                expect(primitives[0].getMaterial()).not.toBeNull();
            });
        }
    }

    const SIZES = {
        'street/traffic-light.glb': { height: 3.2 },
        'street/stop-sign.glb': { height: 2.4 },
        'street/give-way.glb': { height: 2.4 },
        'street/speed-30.glb': { height: 2.4 },
        'street/crossing-sign.glb': { height: 2.5 },
        'street/bus-shelter.glb': { size: [3, 2.6, 1.4] },
        'props/bench.glb': { size: [1.8, 0.95, 0.8] },
        'props/lamp.glb': { height: 3.6 }
    };
    for (const [file, want] of Object.entries(SIZES)) {
        it(`${file} stands on the ground at the size the game draws it`, async () => {
            const { size, min } = await read(`${HD}/${file}`);
            expect(min[1]).toBeCloseTo(0, 3);
            if (want.height) {
                expect(size[1]).toBeCloseTo(want.height, 2);
            }
            want.size?.forEach((v, i) => expect(size[i]).toBeCloseTo(v, 1));
        });
    }

    it("keeps the felt Benny's skeleton and clips on the HD Benny", async () => {
        const { doc } = await read(`${HD}/benny/benny.glb`);
        const root = doc.getRoot();
        expect(root.listSkins()).toHaveLength(1);
        expect(root.listSkins()[0].listJoints().length).toBe(24);
        expect(root.listAnimations().map((a) => a.getName())).toEqual(expect.arrayContaining(['idle', 'walk', 'fall']));
    });
});

describe('HD textures made on Meshy', () => {
    it("keep Meshy's AI-content marker (Terms of Use 2.4): the facade atlas, with its four source images", async () => {
        const { xmp } = await sharp('public/assets/hd/textures/facade-atlas.webp').metadata();
        const marker = readMarker(xmp);
        expect(marker).toMatchObject({ aiGenerated: 'true', provider: 'Meshy' });
        expect(marker.digitalSourceType).toMatch(/trainedAlgorithmicMedia$/);
        expect(marker.contentId.split(' ')).toHaveLength(4);
    });
});

describe('transfer-skin', () => {
    it("scales a mesh uniformly to the rig's height, on its ground, centred on it", () => {
        const rig = { min: [-1, 0, -1], max: [1, 2, 1], size: [2, 2, 2], centre: [0, 1, 0] };
        const out = fitToRig(new Float32Array([10, 5, 10, 14, 9, 12]), rig);
        // Height 4 becomes 2 (scale 0.5), the bottom at y = 0, the middle across at x = z = 0
        expect([...out]).toEqual([-1, 0, -0.5, 1, 2, 0.5]);
    });

    it("takes each vertex's weights from the nearest rigged vertices, normalized to one", () => {
        // Two rigged vertices: the bottom one all on joint 0, the top one all on joint 1
        const rigPositions = new Float32Array([0, 0, 0, 0, 1, 0]);
        const rigJoints = new Uint8Array([0, 0, 0, 0, 1, 0, 0, 0]);
        const rigWeights = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0]);
        const positions = new Float32Array([0, 0, 0, 0, 1, 0]);
        const { joints, weights } = transferWeights(positions, rigPositions, rigJoints, rigWeights, 1);
        expect([joints[0], weights[0]]).toEqual([0, 1]);
        expect([joints[4], weights[4]]).toEqual([1, 1]);

        // With both neighbours, a vertex near the bottom leans on joint 0 and its weights add up to one
        const blend = transferWeights(new Float32Array([0, 0.25, 0, 0, 1, 0]), rigPositions, rigJoints, rigWeights, 2);
        expect(blend.joints[0]).toBe(0);
        expect(blend.weights[0] + blend.weights[1]).toBeCloseTo(1);
        expect(blend.weights[0]).toBeGreaterThan(blend.weights[1]);
    });
});

describe('hd-textures', () => {
    it('draws a seamless ground as bright on average as the felt tile', async () => {
        const { channels } = await ground(64).stats();
        expect(channels[0].mean).toBeCloseTo(244.5, 0);
    });

    it('draws a sky brighter overhead than underfoot', async () => {
        const { data, info } = await sky(64, 32).raw().toBuffer({ resolveWithObject: true });
        const at = (y) => data[y * info.width * info.channels];
        expect(at(2)).toBeGreaterThan(at(29));
        expect(info.width).toBe(2 * info.height);
        // The committed sky is equirectangular too: twice as wide as it is tall
        const committed = await sharp('public/assets/hd/textures/sky.webp').metadata();
        expect(committed.width).toBe(2 * committed.height);
    });
});
