import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { markerXmp, readMarker } from './ai-marker.mjs';

const MESHY = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF><rdf:Description rdf:about=""
    xmp:CreateDate="2026-12-02T21:23:57Z" dc:publisher="Meshy"
    Iptc4xmpExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"
    meshy:AIGenerated="true" meshy:Provider="Meshy" meshy:System="image-model" meshy:ContentID="task-a"
    meshy:Info="https://www.meshy.ai/ai-content-detection"/></rdf:RDF></x:xmpmeta>`;

describe("Meshy's AI-content marker", () => {
    it('reads the marker from an XMP packet, and nothing from one without it', () => {
        expect(readMarker(MESHY)).toMatchObject({
            aiGenerated: 'true',
            provider: 'Meshy',
            system: 'image-model',
            contentId: 'task-a',
            digitalSourceType: 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia'
        });
        expect(readMarker('<x:xmpmeta/>')).toBeNull();
        expect(readMarker(undefined)).toBeNull();
    });

    it('carries the markers of several images in one, with every task id and the latest date', () => {
        const a = readMarker(MESHY);
        const b = { ...a, contentId: 'task-b', createDate: '2026-12-02T21:30:00Z' };
        const merged = readMarker(markerXmp([a, b]));
        expect(merged.contentId).toBe('task-a task-b');
        expect(merged.system).toBe('image-model');
        expect(merged.createDate).toBe('2026-12-02T21:30:00Z');
        expect(merged.digitalSourceType).toBe(a.digitalSourceType);
        expect(() => markerXmp([])).toThrow();
    });

    it('survives being written into an image', async () => {
        const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#fff' } })
            .withXmp(markerXmp([readMarker(MESHY)]))
            .png()
            .toBuffer();
        expect(readMarker((await sharp(png).metadata()).xmp)?.contentId).toBe('task-a');
    });
});
