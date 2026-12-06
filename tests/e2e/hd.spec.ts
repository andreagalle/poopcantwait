import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { SCREENSHOT_DIR, openGame, waitForGame } from './helpers';

/** The models and textures the page loaded, where from, and whether they are ready. */
function loadedAssets(page: Page) {
    return page.evaluate(() => {
        const app = [...globalThis.__playcanvasApps!.keys()][0]!;
        return app.assets
            .filter((asset) => asset.type === 'container' || asset.name.startsWith('texture.'))
            .map((asset) => ({ name: asset.name, loaded: asset.loaded, url: asset.getFileUrl() ?? '' }));
    });
}

// The realistic town (docs/GAME_DESIGN.md, *HD*): every model and texture from ./assets/hd/, the sky light, no errors
test('loads the HD set with ?hd=1', async ({ page }) => {
    const errors = await openGame(page, '?seed=42&hd=1', false);
    const assets = await loadedAssets(page);
    const names = assets.map((a) => a.name);
    expect(names).toContain('char.benny');
    expect(names).toContain('street.traffic-light');
    expect(names).toContain('texture.sky');
    for (const asset of assets) {
        expect(asset.loaded, asset.name).toBe(true);
        expect(asset.url, asset.name).toMatch(/^\.\/assets\/hd\/(models|textures)\//);
    }
    const hd = page.locator('.screen-title .screen-hd');
    await expect(hd).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.screen-title .screen-hd-note')).toHaveText('Realistic town');
    await page.keyboard.press('Enter');
    await expect(page.locator('.screen-title')).toBeHidden();
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/hd-run.png` });
    expect(errors).toEqual([]);
});

// The HD button on the title screen (or H) switches sets, loads the page again with the other one and remembers it
test('switches between the felt and the HD town from the title screen', async ({ page }) => {
    const errors = await openGame(page, '?seed=42&hd=0', false);
    const hd = page.locator('.screen-title .screen-hd');
    await expect(hd).toHaveAttribute('aria-pressed', 'false');
    await hd.click();
    await page.waitForURL((url) => !url.searchParams.has('hd') && url.searchParams.get('seed') === '42');
    await waitForGame(page);
    await expect(page.locator('.screen-title .screen-hd')).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => localStorage.getItem('gotta-go.quality'))).toBe('hd');
    const benny = (await loadedAssets(page)).find((a) => a.name === 'char.benny');
    expect(benny?.url).toMatch(/^\.\/assets\/hd\//);

    // H switches back, and the felt set stays chosen
    await page.keyboard.press('h');
    await expect(page.locator('.screen-title .screen-hd')).toHaveAttribute('aria-pressed', 'false', {
        timeout: 60_000
    });
    await waitForGame(page);
    expect(await page.evaluate(() => localStorage.getItem('gotta-go.quality'))).toBe('sd');
    const felt = (await loadedAssets(page)).find((a) => a.name === 'char.benny');
    expect(felt?.url).toMatch(/^\.\/assets\/models\//);
    expect(errors).toEqual([]);
});

// At the maintainer's request the pause screen has the HD button too: switching there starts a new run in the other town
test('switches town from the pause screen, which starts a new run', async ({ page }) => {
    const errors = await openGame(page, '?seed=42&hd=0');
    await page.keyboard.press('Escape');
    const pause = page.locator('.screen-pause');
    await expect(pause).toBeVisible();
    await expect(pause).toContainText('Switching town starts a new run.');
    const hd = pause.locator('.screen-hd');
    await expect(hd).toHaveAttribute('aria-pressed', 'false');
    await page.screenshot({ path: `${SCREENSHOT_DIR}/hd-pause.png` });
    await hd.click();
    await page.waitForURL((url) => !url.searchParams.has('hd'));
    await waitForGame(page);
    await expect(page.locator('.screen-title .screen-hd')).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => localStorage.getItem('gotta-go.quality'))).toBe('hd');
    expect(errors).toEqual([]);
});
