#!/usr/bin/env node
/**
 * Dresses a rigged character in a new mesh (docs/ASSET_PIPELINE.md, Benny HD): keeps the rigged model's skeleton and
 * clips, and swaps its skinned mesh for a static one of the same character in the same pose, with the skin weights
 * copied from the old mesh's nearest vertices.
 *
 *   node scripts/assets/transfer-skin.mjs <rigged.glb> <static.glb> <output.glb>
 *
 * The static mesh (for example a more detailed Meshy model, made in the same T-pose) is scaled uniformly to the rigged
 * mesh's height, stood on the same ground and centred on it, so it keeps its own proportions. Each of its vertices takes
 * the weights of the `NEIGHBOURS` nearest rigged vertices, looked up after stretching both meshes to the same box so
 * hands find hands and feet find feet even if the limbs differ a little in length, blended by inverse distance and
 * trimmed to the four strongest joints. Its own material and textures come along.
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { mergeDocuments, prune } from '@gltf-transform/functions';

const NEIGHBOURS = 4;

function boxOf(positions) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < positions.length; i += 3) {
        for (let a = 0; a < 3; a++) {
            min[a] = Math.min(min[a], positions[i + a]);
            max[a] = Math.max(max[a], positions[i + a]);
        }
    }
    return { min, max, size: max.map((v, a) => v - min[a]), centre: max.map((v, a) => (v + min[a]) / 2) };
}

/**
 * Moves `positions` (static mesh) into the rigged mesh's space: uniform scale to the same height, the same ground, the
 * same centre across. Returns the moved positions.
 */
export function fitToRig(positions, rigBox) {
    const box = boxOf(positions);
    const s = rigBox.size[1] / box.size[1];
    const out = new Float32Array(positions.length);
    for (let i = 0; i < positions.length; i += 3) {
        out[i] = (positions[i] - box.centre[0]) * s + rigBox.centre[0];
        out[i + 1] = (positions[i + 1] - box.min[1]) * s + rigBox.min[1];
        out[i + 2] = (positions[i + 2] - box.centre[2]) * s + rigBox.centre[2];
    }
    return out;
}

/**
 * Skin weights for `positions` from a rigged mesh (`rigPositions`, `rigJoints`, `rigWeights`, four per vertex): the
 * nearest rigged vertices in the box-normalized space, blended by inverse distance, the four strongest joints kept and
 * normalized. Returns `{ joints: Uint8Array, weights: Float32Array }`.
 */
export function transferWeights(positions, rigPositions, rigJoints, rigWeights, neighbours = NEIGHBOURS) {
    const a = boxOf(positions);
    const b = boxOf(rigPositions);
    const norm = (p, box, out) => {
        for (let k = 0; k < 3; k++) {
            out[k] = (p[k] - box.min[k]) / (box.size[k] || 1);
        }
        return out;
    };
    const rig = new Float32Array(rigPositions.length);
    const tmp = [0, 0, 0];
    for (let i = 0; i < rigPositions.length; i += 3) {
        norm([rigPositions[i], rigPositions[i + 1], rigPositions[i + 2]], b, tmp);
        rig.set(tmp, i);
    }
    const count = positions.length / 3;
    const rigCount = rigPositions.length / 3;
    const joints = new Uint8Array(count * 4);
    const weights = new Float32Array(count * 4);
    const bestD = new Float64Array(neighbours);
    const bestI = new Int32Array(neighbours);
    const p = [0, 0, 0];
    for (let v = 0; v < count; v++) {
        norm([positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]], a, p);
        bestD.fill(Infinity);
        bestI.fill(-1);
        for (let r = 0; r < rigCount; r++) {
            const dx = rig[r * 3] - p[0];
            const dy = rig[r * 3 + 1] - p[1];
            const dz = rig[r * 3 + 2] - p[2];
            const d = dx * dx + dy * dy + dz * dz;
            if (d < bestD[neighbours - 1]) {
                let k = neighbours - 1;
                while (k > 0 && bestD[k - 1] > d) {
                    bestD[k] = bestD[k - 1];
                    bestI[k] = bestI[k - 1];
                    k--;
                }
                bestD[k] = d;
                bestI[k] = r;
            }
        }
        const sum = new Map();
        for (let k = 0; k < neighbours; k++) {
            const r = bestI[k];
            if (r < 0) {
                continue;
            }
            const w = 1 / (Math.sqrt(bestD[k]) + 1e-4);
            for (let j = 0; j < 4; j++) {
                const weight = rigWeights[r * 4 + j];
                if (weight > 0) {
                    const joint = rigJoints[r * 4 + j];
                    sum.set(joint, (sum.get(joint) ?? 0) + weight * w);
                }
            }
        }
        const top = [...sum.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4);
        const total = top.reduce((t, [, w]) => t + w, 0);
        top.forEach(([joint, w], j) => {
            joints[v * 4 + j] = joint;
            weights[v * 4 + j] = w / total;
        });
    }
    return { joints, weights };
}

async function main() {
    const [riggedPath, staticPath, outPath] = process.argv.slice(2);
    if (!outPath) {
        console.error('usage: node scripts/assets/transfer-skin.mjs <rigged.glb> <static.glb> <output.glb>');
        process.exit(1);
    }
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
    const rigged = await io.read(riggedPath);
    const loose = await io.read(staticPath);
    const skinned = rigged
        .getRoot()
        .listNodes()
        .find((n) => n.getSkin() && n.getMesh());
    if (!skinned) {
        throw new Error(`${riggedPath} has no skinned mesh`);
    }
    const oldPrim = skinned.getMesh().listPrimitives()[0];
    const looseMeshes = loose.getRoot().listMeshes();
    if (looseMeshes.length !== 1 || looseMeshes[0].listPrimitives().length !== 1) {
        throw new Error(`${staticPath} should hold one mesh with one primitive`);
    }
    const looseMesh = looseMeshes[0];
    const rigPositions = oldPrim.getAttribute('POSITION').getArray();
    const rigBox = boxOf(rigPositions);

    mergeDocuments(rigged, loose);
    const newMesh = rigged
        .getRoot()
        .listMeshes()
        .find((m) => m !== skinned.getMesh() && m.getName() === looseMesh.getName() && m.listPrimitives().length === 1);
    const prim = newMesh.listPrimitives()[0];
    const position = prim.getAttribute('POSITION');
    const fitted = fitToRig(position.getArray(), rigBox);
    position.setArray(fitted);
    const { joints, weights } = transferWeights(
        fitted,
        rigPositions,
        oldPrim.getAttribute('JOINTS_0').getArray(),
        oldPrim.getAttribute('WEIGHTS_0').getArray()
    );
    const buffer = rigged.getRoot().listBuffers()[0];
    prim.setAttribute('JOINTS_0', rigged.createAccessor().setType('VEC4').setArray(joints).setBuffer(buffer));
    prim.setAttribute('WEIGHTS_0', rigged.createAccessor().setType('VEC4').setArray(weights).setBuffer(buffer));

    // The new primitive takes the old one's place under the skinned node; everything else of the static file goes
    const mesh = skinned.getMesh();
    newMesh.removePrimitive(prim);
    mesh.removePrimitive(oldPrim);
    mesh.addPrimitive(prim);
    const scenes = rigged.getRoot().listScenes();
    for (const scene of scenes.slice(1)) {
        for (const node of scene.listChildren()) {
            node.traverse((n) => n.dispose());
        }
        scene.dispose();
    }
    rigged.getRoot().setDefaultScene(scenes[0]);
    await rigged.transform(prune());
    // One buffer for a GLB
    const [first, ...rest] = rigged.getRoot().listBuffers();
    for (const accessor of rigged.getRoot().listAccessors()) {
        accessor.setBuffer(first);
    }
    rest.forEach((b) => b.dispose());
    await io.write(outPath, rigged);
    const tris = prim.getIndices().getCount() / 3;
    console.log(
        `${outPath}: ${prim.getAttribute('POSITION').getCount()} vertices, ${tris} triangles, skinned to ${riggedPath}`
    );
}

if (import.meta.url === `file://${process.argv[1]}`) {
    await main();
}
