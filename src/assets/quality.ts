import { QUALITY } from '../config/tuning';

/**
 * Which set of assets the game loads (design: *Art direction*, *HD*): `sd`, the felt town, or `hd`, its realistic and
 * more detailed twin under `assets/hd/`, a larger download. Both are always shipped; the player picks with the HD
 * button on the title screen, or the game picks from the connection.
 */
export type Quality = 'sd' | 'hd';

/** Why the game loaded the set it did, for the label next to the HD button. */
export type QualityReason = 'url' | 'choice' | 'fast' | 'slow' | 'save-data' | 'unknown';

/** What the browser says about the connection (`navigator.connection`, Chromium only). */
export interface ConnectionHints {
    /** The player asked the browser to use less data. */
    readonly saveData?: boolean;
    /** `slow-2g`, `2g`, `3g` or `4g`. */
    readonly effectiveType?: string;
    /** Estimated download speed, in Mbit/s; Chromium never reports more than 10. */
    readonly downlinkMbps?: number;
}

export interface QualityInputs {
    /** `?hd=1` or `?hd=0`. */
    readonly url: Quality | null;
    /** What the player chose with the HD button, remembered in this browser. */
    readonly saved: Quality | null;
    readonly connection: ConnectionHints | null;
    /** The download speed measured on the game's own files, in Mbit/s, if the browser could tell. */
    readonly measuredMbps: number | null;
}

/**
 * Picks the set to load: the URL first, then the player's own choice, then the connection. Without a choice, HD needs
 * a connection that reads as fast; a slow one, the browser's data saver or a connection it cannot read get the felt
 * set, which downloads in a fraction of the time.
 */
export function chooseQuality(inputs: QualityInputs): { quality: Quality; reason: QualityReason } {
    if (inputs.url) {
        return { quality: inputs.url, reason: 'url' };
    }
    if (inputs.saved) {
        return { quality: inputs.saved, reason: 'choice' };
    }
    const connection = inputs.connection;
    if (connection?.saveData) {
        return { quality: 'sd', reason: 'save-data' };
    }
    const slowTypes: readonly string[] = QUALITY.slowConnectionTypes;
    if (connection?.effectiveType && slowTypes.includes(connection.effectiveType)) {
        return { quality: 'sd', reason: 'slow' };
    }
    const reported = connection?.downlinkMbps;
    const mbps = reported !== undefined && reported > 0 ? reported : inputs.measuredMbps;
    if (mbps === null) {
        return { quality: 'sd', reason: 'unknown' };
    }
    return mbps >= QUALITY.hdMinMbps ? { quality: 'hd', reason: 'fast' } : { quality: 'sd', reason: 'slow' };
}

/** One downloaded file, as the Resource Timing API reports it. */
export interface Download {
    /** Bytes that came over the network, headers included; 0 when the file came from the cache. */
    readonly transferSize: number;
    readonly responseStart: number;
    readonly responseEnd: number;
}

/**
 * The download speed, in Mbit/s, of the largest file that came over the network, if it is big enough to tell
 * (`QUALITY.minProbeBytes`); null when everything came from the cache or was too small.
 */
export function measureMbps(downloads: readonly Download[]): number | null {
    let best: Download | null = null;
    for (const d of downloads) {
        if (d.transferSize >= QUALITY.minProbeBytes && (!best || d.transferSize > best.transferSize)) {
            best = d;
        }
    }
    if (!best) {
        return null;
    }
    // At least a millisecond: a file served from the same machine can arrive "instantly"
    const milliseconds = Math.max(1, best.responseEnd - best.responseStart);
    return (best.transferSize * 8) / (milliseconds * 1000);
}

const CHOICE_KEY = 'gotta-go.quality';
const MEASURED_KEY = 'gotta-go.measured-mbps';

function readStorage(key: string): string | null {
    try {
        return window.localStorage.getItem(key);
    } catch {
        return null;
    }
}

function writeStorage(key: string, value: string): void {
    try {
        window.localStorage.setItem(key, value);
    } catch {
        // Storage refused: the choice lasts for this page only
    }
}

/** The set the player chose with the HD button, if any. */
export function loadQualityChoice(): Quality | null {
    const saved = readStorage(CHOICE_KEY);
    return saved === 'hd' || saved === 'sd' ? saved : null;
}

export function saveQualityChoice(quality: Quality): void {
    writeStorage(CHOICE_KEY, quality);
}

/**
 * What this browser knows about the connection: `navigator.connection` where there is one, and the speed the game's
 * own files came in at. That speed is remembered, since on the next visit the files come from the cache.
 */
export function readConnection(): { connection: ConnectionHints | null; measuredMbps: number | null } {
    const info = (
        navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string; downlink?: number } }
    ).connection;
    const connection = info
        ? { saveData: info.saveData, effectiveType: info.effectiveType, downlinkMbps: info.downlink }
        : null;
    const downloads = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    let measuredMbps = measureMbps(downloads);
    if (measuredMbps === null) {
        const remembered = Number(readStorage(MEASURED_KEY));
        measuredMbps = remembered > 0 ? remembered : null;
    } else {
        writeStorage(MEASURED_KEY, measuredMbps.toFixed(2));
    }
    return { connection, measuredMbps };
}
