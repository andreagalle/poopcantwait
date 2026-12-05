#!/usr/bin/env node
/**
 * Builds the HD street furniture in code (docs/ASSET_PIPELINE.md, HD set): the four road signs, the traffic light, the
 * lamp post, the bench and the bus shelter, as realistic as simple manufactured things can be (galvanized poles, painted
 * cast iron, wooden slats, glass) and with crisp sign faces drawn as vectors, sharper than any generated texture.
 *
 *   node scripts/assets/hd-street.mjs [outDir]   (default tmp/hd-street), then optimize each with --preset hd-prop
 *
 * Each model is one mesh with one material, as the instanced views want (`pieceOf` in src/game/props-view.ts), in
 * metres at the size the game draws it, its front towards +z and its base at y = 0. The texture is 1024 x 512: the
 * sign's face on the left half, a grid of material swatches on the right, with a matching metallic-roughness map.
 */
import { mkdir, writeFile } from 'node:fs/promises';

import { Document, NodeIO } from '@gltf-transform/core';
import sharp from 'sharp';

/** Material swatches: colour (sRGB), metalness, roughness. Their index is their cell in the 4 x 4 grid. */
const SWATCH = {
    steel: { color: [168, 172, 176], metal: 0.9, rough: 0.42 },
    castIron: { color: [34, 40, 37], metal: 0.55, rough: 0.5 },
    signBack: { color: [146, 149, 152], metal: 0.85, rough: 0.5 },
    white: { color: [236, 236, 232], metal: 0, rough: 0.5 },
    wood: { color: [148, 96, 58], metal: 0, rough: 0.72 },
    glass: { color: [178, 200, 212], metal: 0.1, rough: 0.06 },
    concrete: { color: [176, 172, 165], metal: 0, rough: 0.9 },
    housing: { color: [28, 30, 32], metal: 0.3, rough: 0.42 },
    lensRed: { color: [92, 16, 12], metal: 0, rough: 0.08 },
    lensAmber: { color: [104, 66, 10], metal: 0, rough: 0.08 },
    lensGreen: { color: [10, 72, 42], metal: 0, rough: 0.08 },
    lantern: { color: [236, 226, 190], metal: 0, rough: 0.12 },
    roof: { color: [78, 82, 86], metal: 0.7, rough: 0.38 },
    rubber: { color: [22, 22, 22], metal: 0, rough: 0.8 },
    yellow: { color: [226, 186, 40], metal: 0, rough: 0.5 },
    darkWood: { color: [104, 66, 40], metal: 0, rough: 0.75 }
};
const NAMES = Object.keys(SWATCH);
const swatchUv = (name) => {
    const k = NAMES.indexOf(name);
    return [0.5 + ((k % 4) + 0.5) * 0.125, (Math.floor(k / 4) + 0.5) * 0.25];
};

/** Triangles with flat or smooth normals and UVs, built from boxes, cylinders and extruded plates. */
class Builder {
    positions = [];
    normals = [];
    uvs = [];
    indices = [];

    vertex(p, n, uv) {
        this.positions.push(...p);
        this.normals.push(...n);
        this.uvs.push(...uv);
        return this.positions.length / 3 - 1;
    }

    /** A flat quad, corners counter-clockwise seen from the outside. */
    quad(a, b, c, d, uv) {
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
        const n = normalize([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
        const uvs = typeof uv === 'function' ? [a, b, c, d].map(uv) : [uv, uv, uv, uv];
        const i = [a, b, c, d].map((p, k) => this.vertex(p, n, uvs[k]));
        this.indices.push(i[0], i[1], i[2], i[0], i[2], i[3]);
    }

    box(x0, y0, z0, x1, y1, z1, swatch) {
        const uv = swatchUv(swatch);
        this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], uv); // front +z
        this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], uv); // back
        this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], uv); // right
        this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], uv); // left
        this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], uv); // top
        this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], uv); // bottom
    }

    /** An upright cylinder, smooth sides, flat caps. */
    cylinder(cx, cz, r, y0, y1, swatch, segments = 16, r1 = r) {
        const uv = swatchUv(swatch);
        const ring = [];
        for (let s = 0; s <= segments; s++) {
            const a = (s / segments) * Math.PI * 2;
            const c = Math.cos(a);
            const sn = Math.sin(a);
            const slope = (r - r1) / (y1 - y0);
            const n = normalize([c, slope, sn]);
            ring.push([
                this.vertex([cx + c * r, y0, cz + sn * r], n, uv),
                this.vertex([cx + c * r1, y1, cz + sn * r1], n, uv)
            ]);
        }
        for (let s = 0; s < segments; s++) {
            const [a0, a1] = ring[s];
            const [b0, b1] = ring[s + 1];
            this.indices.push(a0, a1, b1, a0, b1, b0);
        }
        for (const [y, rad, up] of [
            [y0, r, -1],
            [y1, r1, 1]
        ]) {
            const centre = this.vertex([cx, y, cz], [0, up, 0], uv);
            const rim = [];
            for (let s = 0; s <= segments; s++) {
                const a = (s / segments) * Math.PI * 2;
                rim.push(this.vertex([cx + Math.cos(a) * rad, y, cz + Math.sin(a) * rad], [0, up, 0], uv));
            }
            for (let s = 0; s < segments; s++) {
                if (up > 0) {
                    this.indices.push(centre, rim[s + 1], rim[s]);
                } else {
                    this.indices.push(centre, rim[s], rim[s + 1]);
                }
            }
        }
    }

    /**
     * A flat plate facing +z: the convex outline `shape` (x, y points, counter-clockwise) at `centre`, from z0 to z1.
     * The front takes `frontUv(x, y)` (shape coordinates), the back and the edges `swatch`.
     */
    plate(shape, centre, z0, z1, frontUv, swatch) {
        const [cx, cy] = centre;
        const uv = swatchUv(swatch);
        const front = this.vertex([cx, cy, z1], [0, 0, 1], frontUv(0, 0));
        const back = this.vertex([cx, cy, z0], [0, 0, -1], uv);
        const f = shape.map(([x, y]) => this.vertex([cx + x, cy + y, z1], [0, 0, 1], frontUv(x, y)));
        const b = shape.map(([x, y]) => this.vertex([cx + x, cy + y, z0], [0, 0, -1], uv));
        for (let i = 0; i < shape.length; i++) {
            const j = (i + 1) % shape.length;
            this.indices.push(front, f[i], f[j]);
            this.indices.push(back, b[j], b[i]);
            const [x0, y0] = shape[i];
            const [x1, y1] = shape[j];
            this.quad(
                [cx + x0, cy + y0, z0],
                [cx + x1, cy + y1, z0],
                [cx + x1, cy + y1, z1],
                [cx + x0, cy + y0, z1],
                uv
            );
        }
    }

    /** A disc facing +z (a lens), as a short cylinder along z. */
    disc(cx, cy, z0, z1, r, swatch, segments = 20) {
        const shape = [];
        for (let s = 0; s < segments; s++) {
            const a = (s / segments) * Math.PI * 2;
            shape.push([Math.cos(a) * r, Math.sin(a) * r]);
        }
        const uv = swatchUv(swatch);
        this.plate(shape, [cx, cy], z0, z1, () => uv, swatch);
    }
}

function normalize(v) {
    const l = Math.hypot(...v) || 1;
    return v.map((x) => x / l);
}

const polygon = (n, r, start = 0) =>
    Array.from({ length: n }, (_, i) => {
        const a = start + (i / n) * Math.PI * 2;
        return [Math.cos(a) * r, Math.sin(a) * r];
    });

/** Maps a sign's shape coordinates (within ±r) onto the face half of the texture. */
const faceUv = (r) => (x, y) => [((x + r) / (2 * r)) * 0.5, (r - y) / (2 * r)];
/** The same mapping, onto the 512 px face as SVG coordinates. */
const svgPoint = (r) => (x, y) => [((x + r) / (2 * r)) * 512, ((r - y) / (2 * r)) * 512];
const svgPolygon = (shape, r, scale = 1) =>
    shape
        .map(([x, y]) => svgPoint(r)(x * scale, y * scale))
        .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
        .join(' ');

const FONT = "font-family='DejaVu Sans, Liberation Sans, sans-serif' font-weight='bold'";

/** The texture: a sign face (SVG, 512 px, or null) and the swatches, as base colour and metallic-roughness PNGs. */
async function textures(faceSvg) {
    const cells = NAMES.map((name, k) => {
        const { color, metal, rough } = SWATCH[name];
        const x = 512 + (k % 4) * 128;
        const y = Math.floor(k / 4) * 128;
        return {
            base: `<rect x='${x}' y='${y}' width='128' height='128' fill='rgb(${color.join(',')})'/>`,
            mr: `<rect x='${x}' y='${y}' width='128' height='128' fill='rgb(0,${Math.round(rough * 255)},${Math.round(metal * 255)})'/>`
        };
    });
    const face = faceSvg ?? `<rect width='512' height='512' fill='rgb(146,149,152)'/>`;
    const base = `<svg xmlns='http://www.w3.org/2000/svg' width='1024' height='512'>${face}${cells.map((c) => c.base).join('')}</svg>`;
    // Sign faces: retroreflective sheeting, not metallic, fairly smooth
    const mr = `<svg xmlns='http://www.w3.org/2000/svg' width='1024' height='512'><rect width='512' height='512' fill='rgb(0,110,0)'/>${cells.map((c) => c.mr).join('')}</svg>`;
    return {
        base: await sharp(Buffer.from(base)).png().toBuffer(),
        mr: await sharp(Buffer.from(mr)).png().toBuffer()
    };
}

async function write(builder, faceSvg, file, name) {
    const doc = new Document();
    const buffer = doc.createBuffer();
    const { base, mr } = await textures(faceSvg);
    const material = doc
        .createMaterial(name)
        .setBaseColorTexture(doc.createTexture('base').setImage(base).setMimeType('image/png'))
        .setMetallicRoughnessTexture(doc.createTexture('mr').setImage(mr).setMimeType('image/png'))
        .setMetallicFactor(1)
        .setRoughnessFactor(1);
    const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
    const prim = doc
        .createPrimitive()
        .setAttribute('POSITION', accessor('VEC3', new Float32Array(builder.positions)))
        .setAttribute('NORMAL', accessor('VEC3', new Float32Array(builder.normals)))
        .setAttribute('TEXCOORD_0', accessor('VEC2', new Float32Array(builder.uvs)))
        .setIndices(accessor('SCALAR', new Uint32Array(builder.indices)))
        .setMaterial(material);
    const node = doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim));
    doc.createScene().addChild(node);
    await writeFile(file, await new NodeIO().writeBinary(doc));
    console.log(`${file}: ${builder.indices.length / 3} triangles`);
}

/** A road sign: a galvanized pole to `height`, a plate of `shape` (within ±r) at its top, facing +z. */
function sign(height, shape, r, centreY) {
    const b = new Builder();
    b.cylinder(0, 0, 0.035, 0, height - 0.02, 'steel', 14);
    b.cylinder(0, 0, 0.038, height - 0.02, height, 'castIron', 14);
    // Two clamps hold the plate
    for (const y of [centreY - r * 0.5, centreY + r * 0.5]) {
        b.box(-0.05, y - 0.02, -0.04, 0.05, y + 0.02, 0.04, 'signBack');
    }
    b.plate(shape, [0, centreY], 0.04, 0.052, faceUv(r), 'signBack');
    return b;
}

const MODELS = {
    async 'stop-sign'(out) {
        const r = 0.38;
        const shape = polygon(8, r / Math.cos(Math.PI / 8), Math.PI / 8);
        const s = r / Math.cos(Math.PI / 8);
        const face = `<polygon points='${svgPolygon(shape, s)}' fill='#f4f4f0'/>
<polygon points='${svgPolygon(shape, s, 0.93)}' fill='#c3102b'/>
<text x='256' y='300' text-anchor='middle' font-size='150' ${FONT} fill='#f4f4f0' letter-spacing='4'>STOP</text>`;
        await write(sign(2.4, shape, s, 2.4 - s), face, `${out}/stop-sign.glb`, 'stop-sign');
    },
    async 'give-way'(out) {
        const r = 0.45;
        // Pointing down, its top edge flat (counter-clockwise, as plate() wants)
        const shape = [
            [-r, r * 0.6],
            [0, -r * 0.95],
            [r, r * 0.6]
        ];
        const inner = shape.map(([x, y]) => [x * 0.62, (y - r * 0.08) * 0.62 + r * 0.08]);
        const face = `<polygon points='${svgPolygon(shape, r)}' fill='#c3102b'/>
<polygon points='${svgPolygon(inner, r)}' fill='#f4f4f0'/>`;
        await write(sign(2.4, shape, r, 2.4 - r * 0.6), face, `${out}/give-way.glb`, 'give-way');
    },
    async 'crossing-sign'(out) {
        const r = 0.3;
        const shape = [
            [-r, -r],
            [r, -r],
            [r, r],
            [-r, r]
        ];
        // A blue square, a white triangle, a walker on the stripes
        const face = `<rect width='512' height='512' fill='#1c5fae'/>
<rect x='14' y='14' width='484' height='484' rx='18' fill='none' stroke='#f4f4f0' stroke-width='10'/>
<polygon points='256,58 470,440 42,440' fill='#f4f4f0'/>
<g fill='#1a1a1a'>
<rect x='150' y='390' width='34' height='30'/><rect x='206' y='390' width='34' height='30'/><rect x='262' y='390' width='34' height='30'/><rect x='318' y='390' width='34' height='30'/>
<circle cx='262' cy='182' r='24'/>
<path d='M250 212 L282 212 L296 290 L330 350 L310 362 L276 304 L256 372 L232 368 L250 290 L228 318 L206 304 Z'/>
</g>`;
        await write(sign(2.5, shape, r, 2.5 - r), face, `${out}/crossing-sign.glb`, 'crossing-sign');
    },
    async 'speed-30'(out) {
        const r = 0.3;
        const shape = polygon(32, r);
        const face = `<circle cx='256' cy='256' r='254' fill='#c3102b'/>
<circle cx='256' cy='256' r='196' fill='#f4f4f0'/>
<text x='256' y='318' text-anchor='middle' font-size='180' ${FONT} fill='#1a1a1a'>30</text>`;
        await write(sign(2.4, shape, r, 2.4 - r), face, `${out}/speed-30.glb`, 'speed-30');
    },
    async 'traffic-light'(out) {
        // The lamps where src/game/signs-view.ts lights them: at 0.885, 0.75 and 0.615 of the 3.2 m height, their glow
        // 0.42 m in front of the middle of the model's footprint, 0.12 m in radius. The lenses sit 0.345 m in front of
        // that middle and the hoods are short, so the lit ball stands out in front and reads from the camera high above.
        const height = 3.2;
        const lensZ = 0.45;
        const hood = 0.06;
        const poleZ = lensZ - 0.61;
        const b = new Builder();
        b.cylinder(0, poleZ, 0.13, 0, 0.12, 'castIron', 18);
        b.cylinder(0, poleZ, 0.065, 0.12, height - 0.03, 'steel', 16);
        b.cylinder(0, poleZ, 0.07, height - 0.03, height, 'castIron', 16);
        // Two brackets from the pole to the housing
        for (const y of [1.95, 2.85]) {
            b.box(-0.03, y - 0.03, poleZ, 0.03, y + 0.03, lensZ - 0.25, 'housing');
        }
        b.box(-0.17, 1.76, lensZ - 0.25, 0.17, 3.04, lensZ - 0.01, 'housing');
        const lamps = [
            [0.885, 'lensRed'],
            [0.75, 'lensAmber'],
            [0.615, 'lensGreen']
        ];
        for (const [share, swatch] of lamps) {
            const y = share * height;
            b.disc(0, y, lensZ - 0.01, lensZ + 0.005, 0.12, swatch);
            // A short hood over each lamp
            b.box(-0.15, y + 0.125, lensZ - 0.01, 0.15, y + 0.14, lensZ + hood, 'housing');
            b.box(-0.15, y - 0.02, lensZ - 0.01, -0.135, y + 0.14, lensZ + hood, 'housing');
            b.box(0.135, y - 0.02, lensZ - 0.01, 0.15, y + 0.14, lensZ + hood, 'housing');
        }
        // A backing board with a white rim, as real signals have
        b.box(-0.25, 1.7, lensZ - 0.27, 0.25, 3.1, lensZ - 0.25, 'housing');
        b.box(-0.26, 1.69, lensZ - 0.275, 0.26, 3.11, lensZ - 0.265, 'white');
        await write(b, null, `${out}/traffic-light.glb`, 'traffic-light');
    },
    async lamp(out) {
        // A cast-iron post with four lanterns on a cross: 0.9 x 3.6 x 0.9 m, the size the game draws it
        const b = new Builder();
        b.cylinder(0, 0, 0.17, 0, 0.12, 'castIron', 20);
        b.cylinder(0, 0, 0.13, 0.12, 0.55, 'castIron', 20, 0.09);
        b.cylinder(0, 0, 0.065, 0.55, 3.4, 'castIron', 16, 0.055);
        b.cylinder(0, 0, 0.08, 3.4, 3.48, 'castIron', 16);
        b.cylinder(0, 0, 0.045, 3.48, 3.6, 'castIron', 12, 0.01);
        const armY = 3.0;
        for (const [dx, dz] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1]
        ]) {
            const cx = dx * 0.33;
            const cz = dz * 0.33;
            const [ax0, ax1] = dx === 0 ? [-0.02, 0.02] : [Math.min(0, cx), Math.max(0, cx)];
            const [az0, az1] = dz === 0 ? [-0.02, 0.02] : [Math.min(0, cz), Math.max(0, cz)];
            b.box(ax0, armY - 0.02, az0, ax1, armY + 0.02, az1, 'castIron');
            b.box(cx - 0.1, armY - 0.04, cz - 0.1, cx + 0.1, armY, cz + 0.1, 'castIron');
            b.box(cx - 0.085, armY, cz - 0.085, cx + 0.085, armY + 0.28, cz + 0.085, 'lantern');
            for (const [px, pz] of [
                [-1, -1],
                [1, -1],
                [1, 1],
                [-1, 1]
            ]) {
                b.box(
                    cx + px * 0.085 - 0.012,
                    armY,
                    cz + pz * 0.085 - 0.012,
                    cx + px * 0.085 + 0.012,
                    armY + 0.28,
                    cz + pz * 0.085 + 0.012,
                    'castIron'
                );
            }
            b.box(cx - 0.12, armY + 0.28, cz - 0.12, cx + 0.12, armY + 0.32, cz + 0.12, 'castIron');
            b.box(cx - 0.07, armY + 0.32, cz - 0.07, cx + 0.07, armY + 0.38, cz + 0.07, 'castIron');
        }
        await write(b, null, `${out}/lamp.glb`, 'lamp');
    },
    async bench(out) {
        // 1.8 m long, 0.95 m tall, 0.8 m deep; people sit facing +z
        const b = new Builder();
        for (const x of [-0.78, 0.78]) {
            b.box(x - 0.03, 0, 0.3, x + 0.03, 0.64, 0.36, 'castIron');
            b.box(x - 0.03, 0, -0.4, x + 0.03, 0.95, -0.33, 'castIron');
            b.box(x - 0.03, 0.4, -0.38, x + 0.03, 0.45, 0.33, 'castIron');
            b.box(x - 0.035, 0.6, -0.36, x + 0.035, 0.65, 0.4, 'castIron');
            b.box(x - 0.04, 0, -0.4, x + 0.04, 0.03, 0.36, 'castIron');
        }
        for (let i = 0; i < 5; i++) {
            const z0 = -0.3 + i * 0.112;
            b.box(-0.9, 0.45, z0, 0.9, 0.485, z0 + 0.09, 'wood');
        }
        for (const y of [0.56, 0.69, 0.82]) {
            b.box(-0.9, y, -0.37, 0.9, y + 0.1, -0.335, 'wood');
        }
        await write(b, null, `${out}/bench.glb`, 'bench');
    },
    async 'bus-shelter'(out) {
        // 3 m long, 2.6 m tall, 1.4 m deep, open towards +z (the road)
        const b = new Builder();
        for (const x of [-1.44, 1.44]) {
            for (const z of [-0.64, 0.6]) {
                b.box(x - 0.04, 0, z - 0.04, x + 0.04, 2.46, z + 0.04, 'steel');
            }
        }
        b.box(-1.5, 2.46, -0.7, 1.5, 2.6, 0.7, 'roof');
        b.box(-1.48, 2.42, -0.68, 1.48, 2.46, 0.66, 'steel');
        // Glass at the back and on both sides, in steel frames
        b.box(-1.4, 0.12, -0.655, 1.4, 2.38, -0.635, 'glass');
        b.box(-1.4, 0.06, -0.67, 1.4, 0.12, -0.62, 'steel');
        b.box(-1.4, 2.38, -0.67, 1.4, 2.42, -0.62, 'steel');
        for (const x of [-1.44, 1.44]) {
            b.box(x - 0.01, 0.12, -0.6, x + 0.01, 2.38, 0.2, 'glass');
            b.box(x - 0.025, 0.06, -0.6, x + 0.025, 0.12, 0.2, 'steel');
            b.box(x - 0.025, 2.38, -0.6, x + 0.025, 2.42, 0.2, 'steel');
            b.box(x - 0.025, 0.06, 0.2, x + 0.025, 2.42, 0.24, 'steel');
        }
        b.box(-0.47, 0.1, -0.665, 0.47, 2.38, -0.66, 'steel');
        // A timetable board on the left side and a perch bench at the back
        b.box(-1.43, 1.1, -0.2, -1.41, 1.7, 0.15, 'white');
        b.box(-1.1, 0.48, -0.6, 1.1, 0.52, -0.36, 'darkWood');
        for (const x of [-0.9, 0, 0.9]) {
            b.box(x - 0.03, 0, -0.56, x + 0.03, 0.48, -0.5, 'steel');
        }
        b.box(-1.5, 2.55, 0.64, 1.5, 2.6, 0.7, 'yellow');
        await write(b, null, `${out}/bus-shelter.glb`, 'bus-shelter');
    }
};

if (import.meta.url === `file://${process.argv[1]}`) {
    const out = process.argv[2] ?? 'tmp/hd-street';
    await mkdir(out, { recursive: true });
    for (const make of Object.values(MODELS)) {
        await make(out);
    }
}
