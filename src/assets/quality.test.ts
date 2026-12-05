import { describe, expect, it } from 'vitest';

import { QUALITY } from '../config/tuning';

import { chooseQuality, measureMbps } from './quality';

const none = { url: null, saved: null, connection: null, measuredMbps: null } as const;

describe('chooseQuality', () => {
    it("follows the URL first, then the player's choice", () => {
        expect(chooseQuality({ ...none, url: 'hd', saved: 'sd' })).toEqual({ quality: 'hd', reason: 'url' });
        expect(chooseQuality({ ...none, url: 'sd', saved: 'hd' })).toEqual({ quality: 'sd', reason: 'url' });
        expect(chooseQuality({ ...none, saved: 'hd', measuredMbps: 0.5 })).toEqual({ quality: 'hd', reason: 'choice' });
        expect(chooseQuality({ ...none, saved: 'sd', measuredMbps: 100 })).toEqual({ quality: 'sd', reason: 'choice' });
    });

    it('picks HD on a fast connection', () => {
        const fast = { effectiveType: '4g', downlinkMbps: 10 };
        expect(chooseQuality({ ...none, connection: fast })).toEqual({ quality: 'hd', reason: 'fast' });
        expect(chooseQuality({ ...none, measuredMbps: QUALITY.hdMinMbps })).toEqual({ quality: 'hd', reason: 'fast' });
    });

    it('keeps the felt set on a slow connection, with the data saver on, or when it cannot tell', () => {
        expect(chooseQuality({ ...none, connection: { effectiveType: '4g', downlinkMbps: 2 } }).quality).toBe('sd');
        expect(chooseQuality({ ...none, connection: { effectiveType: '3g', downlinkMbps: 10 } })).toEqual({
            quality: 'sd',
            reason: 'slow'
        });
        expect(chooseQuality({ ...none, connection: { saveData: true, downlinkMbps: 10 } })).toEqual({
            quality: 'sd',
            reason: 'save-data'
        });
        expect(chooseQuality({ ...none, measuredMbps: QUALITY.hdMinMbps - 0.1 })).toEqual({
            quality: 'sd',
            reason: 'slow'
        });
        expect(chooseQuality(none)).toEqual({ quality: 'sd', reason: 'unknown' });
    });

    it('measures the speed itself where the browser reports none', () => {
        // Firefox and Safari have no navigator.connection; Chromium may report a downlink of 0 when it does not know
        expect(chooseQuality({ ...none, connection: { downlinkMbps: 0 }, measuredMbps: 40 }).quality).toBe('hd');
        expect(chooseQuality({ ...none, connection: { effectiveType: '4g' }, measuredMbps: 1 }).quality).toBe('sd');
    });
});

describe('measureMbps', () => {
    it('times the largest file that came over the network', () => {
        const downloads = [
            { transferSize: 1_000_000, responseStart: 100, responseEnd: 1100 },
            { transferSize: 300_000, responseStart: 0, responseEnd: 10 }
        ];
        // 8 Mbit in one second
        expect(measureMbps(downloads)).toBeCloseTo(8);
    });

    it('cannot tell from cached or small files', () => {
        expect(measureMbps([])).toBeNull();
        expect(measureMbps([{ transferSize: 0, responseStart: 0, responseEnd: 0 }])).toBeNull();
        expect(
            measureMbps([{ transferSize: QUALITY.minProbeBytes - 1, responseStart: 0, responseEnd: 100 }])
        ).toBeNull();
    });

    it('never divides by a zero duration', () => {
        const mbps = measureMbps([{ transferSize: 500_000, responseStart: 5, responseEnd: 5 }]);
        expect(mbps).toBeCloseTo(4000);
    });
});
