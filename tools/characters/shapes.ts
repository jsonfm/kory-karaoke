import type { Material } from '../../src/shared/band/materials';
import { ball, ellipsoid, join, keep, limb, ring, roundBox, star, step, turnX, turnY, turnZ, type Shape, type Vec } from './sdf';

/** One solid of a single material. `cell` is the size of its triangles before they are simplified. */
export type Piece = { material: Material; cell: number; shape: Shape };

const { min, max, abs, hypot, sin, cos, atan2, sqrt } = Math;
const handle: Shape = (x, y, z) => limb(x, y, z, [0, 1.2, 0], [0, 0.55, 0], 0.5, 0.33);

/** In the head's own space: its center is the origin and its radius is 1. */
export const SKULL: Shape = (x, y, z) => hypot(x, y, z) - 1;
/** Close to the hairline of the forehead. */
const scalp: Shape = (x, y, z) => keep(SKULL(x, y, z) - 0.08, -(y - 0.44 - 0.72 * z), 0.07);

const quiff: Shape = (x, y, z) => {
  const sides = keep(SKULL(x, y, z) - 0.07, -(y - 0.42 - 0.75 * z - 0.25 * step(0.5, 0.9, abs(x))), 0.06);
  const q = (x - 0.12 * y) * 0.62;
  let top = join(limb(q, y, z, [-0.1, 0.8, -0.4], [-0.08, 1.04, 0.2], 0.36, 0.44), limb(q, y, z, [-0.08, 1.04, 0.2], [0.02, 1.26, 0.66], 0.44, 0.33), 0.25);
  top = join(top, limb(q, y, z, [0.02, 1.26, 0.66], [0.12, 1.56, 0.42], 0.33, 0.17), 0.2);
  return join(sides, top + 0.011 * sin(x * 13 - y * 6), 0.16);
};

const afro: Shape = (x, y, z) => {
  const puff = ellipsoid(x, y, z, [0, 0.55, -0.3], [1.32, 1.1, 1]) + 0.06 * sin(x * 8 + 1) * sin(y * 8) * sin(z * 8 + 0.5);
  return keep(puff, -(y - 0.46 - 0.55 * step(-0.1, 0.7, z) + 0.5 * step(0.72, 1.05, abs(x))), 0.12) * 0.8;
};

/** `long` goes from 0, a bob, to 1, hair down to the waist. */
const straight = (long: number): Shape => (x, y, z) => {
  const fringe = long ? y - 0.5 - 0.34 * sqrt(max(0, 1 - abs(x + 0.25) * 0.9)) * step(0, 0.5, z) : y - 0.56 - 0.1 * sin(x * 3 + 0.6);
  const wave = long * 0.05 * sin(y * 6 + x * 2);
  const sides = ellipsoid(abs(x) + wave, y, z, [0.93, -0.16 - 0.42 * long, -0.14], [0.33, 0.66 + 0.42 * long, 0.56]);
  const back = keep(ellipsoid(x + wave, y, z, [0, -0.3 * long, -0.38], [1.12, 1.1 + 0.38 * long, 0.84]), z - 0.2, 0.1);
  const all = join(keep(SKULL(x, y, z) - 0.13, -fringe, 0.07), join(sides, back, 0.2), 0.25);
  return (keep(all, -y - 0.72 - 0.72 * long, 0.12) + 0.01 * sin(atan2(x, z) * 26)) * 0.85;
};

const ponytail: Shape = (x, y, z) => {
  const fringe = join(scalp(x, y, z), keep(limb(x, y, z, [-0.35, 0.84, 0.42], [0.72, 0.5, 0.5], 0.17, 0.13), 0.2 - y, 0.1), 0.12);
  let tail = join(limb(x, y, z, [0.1, 0.95, -0.35], [0.3, 1.42, -0.55], 0.17, 0.3), limb(x, y, z, [0.3, 1.42, -0.55], [0.95, 1.22, -0.6], 0.3, 0.33), 0.12);
  tail = join(tail, limb(x, y, z, [0.95, 1.22, -0.6], [1.3, 0.35, -0.5], 0.33, 0.27), 0.15);
  tail = join(tail, limb(x, y, z, [1.3, 0.35, -0.5], [1.16, -0.35, -0.4], 0.27, 0.06), 0.12);
  return min(fringe, tail + 0.01 * sin(x * 15 + y * 9));
};
const hairTie: Shape = (x, y, z) => {
  const [qx, qy, qz] = [x - 0.15, y - 1.08, z + 0.4];
  const along = qx * 0.3 + qy * 0.85 - qz * 0.35;
  return hypot(hypot(qx - 0.3 * along, qy - 0.85 * along, qz + 0.35 * along) - 0.2, along) - 0.06;
};

const buns: Shape = (x, y, z) => {
  const cap = join(scalp(x, y, z), keep(SKULL(x, y, z) - 0.11, -(y - 0.58 - 0.03 * sin(x * 9)), 0.06), 0.06);
  const [qx, qy, qz] = [abs(x) - 0.74, y - 0.96, z + 0.12];
  return join(cap, hypot(qx, qy, qz) - 0.37 + 0.014 * sin(qy * 20 + qx * 12), 0.06);
};

const cap: Shape = (x, y, z) => {
  const [qx, qy, qz] = turnX(turnY([x - 0.2, y - 0.56, z - 0.95], 0.22), 0.16);
  return join(keep(SKULL(x, y, z) - 0.1, -(y - 0.5), 0.05), ellipsoid(qx, qy, qz, [0, -0.14 * qx * qx, 0], [0.66, 0.055, 0.58]), 0.06);
};
const capStar: Shape = (x, y, z) => {
  const [kx, ky, kz] = turnX([x, y - 0.8, z - 0.72], -0.75);
  return min(ball(x, y, z, [0, 1.1, 0], 0.06), max(star(kx, ky, 0.17, 0.5) - 0.03, abs(kz) - 0.07));
};

const inHat = (x: number, y: number, z: number): Vec => turnZ(turnX([x, y - 0.76, z + 0.08], -0.06), 0.12);
const crown = ([x, y, z]: Vec) => keep(ellipsoid(x, y, z, [0, 0.14, 0], [0.66, 0.64, 0.64]), -ellipsoid(x, y, z, [0, 0.86, 0.02], [0.17, 0.17, 0.5]), 0.1);
const hat: Shape = (x, y, z) => {
  const q = inHat(x, y, z);
  const brim = ellipsoid(q[0], q[1] - 0.1 * (q[0] * q[0] + q[2] * q[2]), q[2], [0, 0, 0], [1.2, 0.065, 1.14]);
  return join(brim, keep(crown(q), -q[1], 0.02), 0.06);
};
const hatBand: Shape = (x, y, z) => {
  const q = inHat(x, y, z);
  return max(crown(q) - 0.02, abs(q[1] - 0.15) - 0.08);
};

const HAIR_CELL = 0.05;
export const HEADS = {
  quiff: [{ material: 'hair', cell: HAIR_CELL, shape: quiff }],
  afro: [{ material: 'hair', cell: HAIR_CELL, shape: afro }],
  bob: [{ material: 'hair', cell: HAIR_CELL, shape: straight(0) }],
  long: [{ material: 'hair', cell: HAIR_CELL, shape: straight(1) }],
  ponytail: [{ material: 'hair', cell: HAIR_CELL, shape: ponytail }, { material: 'gold', cell: 0.035, shape: hairTie }],
  buns: [{ material: 'hair', cell: HAIR_CELL, shape: buns }],
  cap: [{ material: 'hair', cell: 0.04, shape: cap }, { material: 'trim', cell: 0.022, shape: capStar }],
  hat: [{ material: 'straw', cell: 0.045, shape: hat }, { material: 'hair', cell: 0.035, shape: hatBand }],
} satisfies Record<string, Piece[]>;

/** Jacket or open shirt over something plain. */
function open(material: Material, bottom: number, width: number, lapel: number): Piece[] {
  const edge = (x: number, y: number) => abs(x) - (0.05 + width * step(bottom, 1.4, y));
  return [
    { material: 'trim', cell: 0.05, shape: (x, y, z) => keep(keep(handle(x, y, z) - 0.022, bottom + 0.02 - y, 0.03), y - 1.42, 0.03) },
    {
      material,
      cell: 0.035,
      shape(x, y, z) {
        const coat = keep(keep(handle(x, y, z) - 0.07, bottom - y, 0.04), y - 1.46, 0.04);
        const cut = keep(coat, -max(edge(x, y), -z), 0.04);
        let fold = keep(keep(handle(x, y, z) - 0.12, edge(x, y) - lapel * step(bottom + 0.1, 1.15, y), 0.03), -edge(x, y) - 0.005, 0.03);
        fold = keep(keep(keep(fold, -z, 0.04), y - 1.42, 0.04), bottom + 0.1 - y, 0.04);
        return min(cut, fold);
      },
    },
  ];
}
const jacketButtons: Shape = (x, y, z) => min(...[0, 1, 2].map((i) => ball(x, y, z, [-0.3 - 0.02 * i, 0.84 + 0.16 * i, 0.42 + 0.035 * i], 0.035)));

const sequinDress: Shape = (x, y, z) => {
  const low = min(1, max(0, (1.02 - y) / 0.72));
  const skirt = (hypot(x, z) - (0.43 + 0.42 * low * low + 0.03 * low * sin(atan2(x, z) * 8))) * 0.75;
  return join(keep(keep(skirt, y - 1.06, 0.05), 0.3 - y, 0.04), keep(handle(x, y, z) - 0.035, y - 1.34 - 0.12 * abs(x), 0.03), 0.08);
};
const tutu: Shape = (x, y, z) =>
  min(...[0, 0.13].map((drop) => {
    const low = min(1, max(0, (1 - drop - y) / 0.3));
    const layer = abs(hypot(x, z) - (0.42 + (0.5 - drop) * low ** 0.8 + 0.05 * low * sin(atan2(x, z) * 13 + drop * 9))) - 0.05;
    return keep(keep(layer * 0.6, y - 1 + drop, 0.03), 0.68 - drop - y, 0.03);
  }));
const mermaidDress: Shape = (x, y, z) => {
  const low = min(1, max(0, (0.72 - y) / 0.55));
  const skirt = (hypot(x, z) - (0.37 + 0.4 * low * low + 0.05 * low * sin(atan2(x, z) * 9))) * 0.7;
  return join(keep(keep(skirt, y - 0.8, 0.05), 0.16 - y, 0.04), keep(keep(handle(x, y, z) - 0.035, y - 1.4, 0.03), 0.6 - y, 0.03), 0.12);
};
const boa: Shape = (x, y, z) => {
  const scarf = min(hypot(hypot(x, z - 0.02) - 0.66, y - 1.36) - 0.17, limb(x, y, z, [0.5, 1.3, 0.45], [0.42, 0.62, 0.62], 0.16, 0.13));
  return (scarf + 0.05 * sin(x * 17) * sin(y * 17 + 1) * sin(z * 17) + 0.03 * sin(x * 37) * sin(y * 35) * sin(z * 36)) * 0.6;
};

const hoodie: Shape = (x, y, z) => {
  const body = keep(keep(handle(x, y, z) - 0.12, 0.56 - y, 0.06), y - 1.46, 0.05);
  const hood = keep(hypot(hypot(x, z + 0.08) - 0.56, (y - 1.4) * 0.8) - 0.15, z - 0.42, 0.1);
  const pocket = keep(handle(x, y, z) - 0.16, roundBox(x, y, z, [0, 0.86, 0.5], [0.25, 0.13, 0.3], 0.08), 0.03);
  return min(body, hood, pocket);
};
const hoodieStrings: Shape = (x, y, z) =>
  min(limb(x, y, z, [-0.13, 1.36, 0.58], [-0.15, 1.08, 0.62], 0.022, 0.026), limb(x, y, z, [0.13, 1.36, 0.58], [0.14, 1.14, 0.62], 0.022, 0.026));
const hoodieHem: Shape = (x, y, z) => keep(handle(x, y, z) - 0.14, abs(y - 0.57) - 0.05, 0.03);

const jumpsuit: Shape = (x, y, z) =>
  min(keep(keep(handle(x, y, z) - 0.05, 0.4 - y, 0.03), y - 1.44, 0.04), limb(abs(x), y, z, [0.18, 0.5, 0], [0.25, 0.16, 0.04], 0.15, 0.17));
const jumpsuitStripes: Shape = (x, y, z) => keep(keep(handle(x, y, z) - 0.07, abs(abs(x) - 0.26) - 0.035, 0.02), max(0.5 - y, y - 1.4, -z), 0.02);

const belt = (height: number, radius: number, thickness: number): Piece => ({ material: 'gold', cell: 0.035, shape: (x, y, z) => ring(x, y, z, height, radius, thickness) });
const thickLegs: Piece = { material: 'shoe', cell: 0.05, shape: (x, y, z) => limb(abs(x), y, z, [0.24, 0.32, 0.01], [0.25, 0.16, 0.03], 0.155, 0.15) };

export const OUTFITS = {
  rock: [...open('cloth', 0.62, 0.24, 0.17), { material: 'gold', cell: 0.02, shape: jacketButtons }],
  sequins: [{ material: 'sequins', cell: 0.045, shape: sequinDress }, belt(1, 0.475, 0.045), thickLegs],
  disco: [...open('cloth', 0.5, 0.3, 0.24), { material: 'cloth', cell: 0.05, shape: (x, y, z) => limb(abs(x), y, z, [0.18, 0.5, 0], [0.27, 0.14, 0.05], 0.15, 0.235) }],
  floral: open('floral', 0.62, 0.24, 0.1),
  tutu: [
    { material: 'trim', cell: 0.05, shape: (x, y, z) => keep(keep(handle(x, y, z) - 0.035, 1 - y, 0.03), y - 1.38, 0.03) },
    { material: 'cloth', cell: 0.036, shape: tutu },
    belt(1, 0.45, 0.05),
    thickLegs,
  ],
  hoodie: [
    { material: 'cloth', cell: 0.04, shape: hoodie },
    { material: 'white', cell: 0.02, shape: hoodieStrings },
    { material: 'trim', cell: 0.035, shape: hoodieHem },
  ],
  cabaret: [{ material: 'cloth', cell: 0.045, shape: mermaidDress }, { material: 'feathers', cell: 0.055, shape: boa }],
  jumpsuit: [
    { material: 'cloth', cell: 0.05, shape: jumpsuit },
    belt(0.92, 0.47, 0.055),
    { material: 'gold', cell: 0.022, shape: (x, y, z) => limb(x, y, z, [0, 0.98, 0.44], [0, 1.36, 0.56], 0.03, 0.03) },
    { material: 'trim', cell: 0.025, shape: jumpsuitStripes },
  ],
} satisfies Record<string, Piece[]>;

/** What everybody wears: the handle of the microphone with its gold collar, legs and shoes. */
export const BODY: Piece[] = [
  { material: 'grip', cell: 0.06, shape: (x, y, z) => min(handle(x, y, z), limb(abs(x), y, z, [0.18, 0.5, 0], [0.25, 0.2, 0.02], 0.125, 0.115)) },
  belt(1.42, 0.56, 0.08),
  {
    material: 'shoe',
    cell: 0.04,
    shape(x, y, z) {
      const [qx, qy, qz] = turnY([abs(x) - 0.29, y - 0.13, z - 0.14], 0.25);
      return keep(ellipsoid(qx, qy, qz, [0, 0, 0], [0.23, 0.2, 0.38]), -y, 0.03);
    },
  },
];

/** A left hand that starts at the wrist and points up, with the thumb towards -X. */
export const HAND: Piece[] = [
  {
    material: 'skin',
    cell: 0.035,
    shape(x, y, z) {
      let hand = ball(x, y, z, [0, 0.12, 0], 0.175);
      for (const angle of [-0.36, 0.36]) {
        const [dx, dy] = [sin(angle), cos(angle)];
        hand = join(hand, limb(x, y, z, [dx * 0.1, 0.12 + dy * 0.1, 0], [dx * 0.33, 0.12 + dy * 0.33, 0], 0.105, 0.1), 0.05);
      }
      const reach = 0.27 / hypot(1, 0.35);
      return join(hand, limb(x, y, z, [0, 0.1, 0], [-reach, 0.12 + 0.35 * reach, 0], 0.095, 0.088), 0.05);
    },
  },
];

/** The prize of a full power. In the head's space. */
const LENS_SPACE = (x: number, y: number, z: number, side: number): Vec => turnZ(turnY([x - side * 0.42, y - 0.2, z - 1], side * 0.42), -side * 0.12);
const plate = (flat: number, depth: number) => hypot(max(flat, 0), max(depth, 0)) + min(max(flat, depth), 0);
const frames: Shape = (x, y, z) => {
  const sides = max(max(hypot(hypot(x, z) - 1.035, y - 0.2 + 0.1 * min(z, 0)) - 0.024, z - 0.62), -z - 0.34);
  const stars = [-1, 1].map((side) => {
    const [qx, qy, qz] = LENS_SPACE(x, y, z, side);
    return plate(abs(star(qx, qy, 0.37, 0.5) - 0.048) - 0.03, abs(qz) - 0.028) - 0.014;
  });
  return min(sides, ...stars, limb(x, y, z, [-0.19, 0.22, 1.03], [0.19, 0.22, 1.03], 0.026, 0.026));
};
const lenses: Shape = (x, y, z) =>
  min(...[-1, 1].map((side) => {
    const [qx, qy, qz] = LENS_SPACE(x, y, z, side);
    return plate(star(qx, qy, 0.37, 0.5) - 0.04, abs(qz) - 0.012) - 0.006;
  }));
export const GLASSES: Piece[] = [
  { material: 'gold', cell: 0.02, shape: frames },
  { material: 'lens', cell: 0.03, shape: lenses },
];
