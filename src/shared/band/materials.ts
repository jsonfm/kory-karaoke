/** How a material catches the stage lights. Each one is a ball in pictures/lights.webp, from top to bottom. */
export const LIGHTS = ['matte', 'skin', 'leather', 'metal', 'hair', 'gloss'] as const;
export type Light = (typeof LIGHTS)[number];

/** The relief of a material. Each one is a tile in pictures/surfaces.webp, except the last one, which paints the eyes. */
export const SURFACES = ['plain', 'weave', 'leather', 'denim', 'knurl', 'sequins', 'jersey', 'hair', 'stitches', 'zip', 'curls', 'iris'] as const;
export type Surface = (typeof SURFACES)[number];

/** Side of the balls and the tiles, in pixels. */
export const TILE = 256;

/** The models store whole numbers: how many make one. */
export const UNITS = { position: 8000, uv: 2000, depth: 100 };

/** The meshes of a singer, in the order of its file. */
export const PARTS = ['body', 'hair', 'skull', 'leftLid', 'rightLid', 'leftBrow', 'rightBrow', 'leftArm', 'rightArm'] as const;
export const SHARED_PARTS = ['collar', 'eye', 'glasses'] as const;

/** An arm is stored straight up from the shoulder. The GPU bends it. */
export const ARM = { upper: 0.6, fore: 0.57 };
/** Height over the eyes where the brows are stored, on a head of radius 1. */
export const BROW_HEIGHT = 0.6;
export const HEAD_HEIGHT = 2.3;
export const EYE = { x: 0.3, y: 0.17, z: 0.8, radius: 0.3 };
