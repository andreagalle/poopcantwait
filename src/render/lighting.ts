import { Color, Entity, EnvLighting, SHADOW_PCF3_32F, TEXTUREPROJECTION_EQUIRECT } from 'playcanvas';
import type { AppBase, Asset, Texture } from 'playcanvas';

import { CAMERA, HD } from '../config/tuning';

/**
 * Warm afternoon light (design: *Art direction*): a soft sky-tinted ambient, so shaded sides are never black, and a
 * warm sun from the camera's side (bottom left of the screen), so the faces the player sees are lit and shadows fall
 * towards the top right.
 */
export function addSunlight(app: AppBase): Entity {
    app.scene.ambientLight = new Color(0.78, 0.8, 0.86);

    const sun = new Entity('sun');
    sun.addComponent('light', {
        type: 'directional',
        color: new Color(1, 0.93, 0.82),
        intensity: 0.85,
        castShadows: true,
        shadowType: SHADOW_PCF3_32F,
        // Cover everything the camera sees at its farthest pull-back
        shadowDistance: CAMERA.distance.maxWeightMetres * 1.5,
        shadowResolution: 2048,
        shadowBias: 0.2,
        normalOffsetBias: 0.05
    });
    // Lights shine along their local -Y: tilt the beam 35 degrees from vertical towards -Z (screen top), then swing it
    // towards +X (right). A high sun keeps shadows short (0.7 times the height), so tall buildings do not swallow the
    // streets seen from the high camera.
    sun.setEulerAngles(35, -35, 0);
    app.root.addChild(sun);
    return sun;
}

/**
 * The HD town's sky light: ambient light and reflections from a sky image (`texture.sky`, equirectangular) instead of
 * one flat colour, so glass, paint and wet leaves catch the sky. Its brightness on the ground matches the felt town's
 * flat ambient (`HD.skyIntensity`).
 */
export function addSkyLighting(app: AppBase, sky: Asset): void {
    const texture = sky.resource as Texture;
    texture.projection = TEXTUREPROJECTION_EQUIRECT;
    const source = EnvLighting.generateLightingSource(texture);
    app.scene.envAtlas = EnvLighting.generateAtlas(source);
    source.destroy();
    app.scene.skyboxIntensity = HD.skyIntensity;
}
