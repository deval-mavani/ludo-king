import type { BoardType, ColorPalette, PlayerColor } from './types.js';

export const COLOR_PALETTES: Record<PlayerColor, ColorPalette> = {
  red: {
    id: 'red',
    name: 'Red',
    primary: '#E53935',
    dark: '#B71C1C',
    light: '#FFCDD2',
    tint: '#FFF5F5',
    textOnPrimary: '#FFFFFF',
  },
  green: {
    id: 'green',
    name: 'Green',
    primary: '#43A047',
    dark: '#1B5E20',
    light: '#C8E6C9',
    tint: '#F4FBF4',
    textOnPrimary: '#FFFFFF',
  },
  yellow: {
    id: 'yellow',
    name: 'Yellow',
    primary: '#FBC02D',
    dark: '#F57F17',
    light: '#FFF9C4',
    tint: '#FFFDE7',
    textOnPrimary: '#1F2937',
  },
  blue: {
    id: 'blue',
    name: 'Blue',
    primary: '#1E88E5',
    dark: '#0D47A1',
    light: '#BBDEFB',
    tint: '#F0F7FF',
    textOnPrimary: '#FFFFFF',
  },
  purple: {
    id: 'purple',
    name: 'Purple',
    primary: '#8E24AA',
    dark: '#4A148C',
    light: '#E1BEE7',
    tint: '#FAF5FF',
    textOnPrimary: '#FFFFFF',
  },
  orange: {
    id: 'orange',
    name: 'Orange',
    primary: '#FB8C00',
    dark: '#E65100',
    light: '#FFE0B2',
    tint: '#FFF8F1',
    textOnPrimary: '#FFFFFF',
  },
};

export const FOUR_PLAYER_ARM_COLORS: Record<number, PlayerColor> = {
  0: 'green',  // Left arm -> Top-Left Yard
  1: 'yellow', // Top arm -> Top-Right Yard
  2: 'blue',   // Right arm -> Bottom-Right Yard
  3: 'red',    // Bottom arm -> Bottom-Left Yard
};

export const SIX_PLAYER_ARM_COLORS: Record<number, PlayerColor> = {
  0: 'red',
  1: 'green',
  2: 'yellow',
  3: 'blue',
  4: 'purple',
  5: 'orange',
};

export function getSeatsConfig(
  maxPlayers: 2 | 3 | 4 | 5 | 6,
  boardType: BoardType
): { armIndex: number; color: PlayerColor }[] {
  if (boardType === '4p') {
    const seatsByCount: Record<2 | 3 | 4, number[]> = {
      2: [3, 1],       // Red (Bottom-Left) vs Yellow (Top-Right)
      3: [3, 0, 1],    // Red, Green, Yellow
      4: [3, 0, 1, 2], // Red, Green, Yellow, Blue
    };
    const arms = seatsByCount[Math.min(maxPlayers, 4) as 2 | 3 | 4];
    return arms.map((armIndex) => ({
      armIndex,
      color: FOUR_PLAYER_ARM_COLORS[armIndex],
    }));
  }

  const seatsByCount6p: Record<2 | 3 | 4 | 5 | 6, number[]> = {
    2: [0, 3],
    3: [0, 2, 4],
    4: [0, 1, 3, 4],
    5: [0, 1, 2, 3, 4],
    6: [0, 1, 2, 3, 4, 5],
  };
  const arms = seatsByCount6p[maxPlayers];
  return arms.map((armIndex) => ({
    armIndex,
    color: SIX_PLAYER_ARM_COLORS[armIndex],
  }));
}

export function getBoardMetrics(boardType: BoardType) {
  const numArms: 4 | 6 = boardType === '4p' ? 4 : 6;
  const trackLength = numArms * 13; // 52 for 4p, 78 for 6p
  const outerStepsToGate = trackLength - 2; // 50 for 4p, 76 for 6p
  const goalProgress = outerStepsToGate + 6; // 56 for 4p, 82 for 6p
  return { numArms, trackLength, outerStepsToGate, goalProgress };
}

export function getStartTrackIndex(armIndex: number, boardType: BoardType): number {
  const { trackLength } = getBoardMetrics(boardType);
  return (armIndex * 13 + 8) % trackLength;
}

export function getGlobalTrackIndex(
  armIndex: number,
  progress: number,
  boardType: BoardType
): number | null {
  const { trackLength, outerStepsToGate } = getBoardMetrics(boardType);
  if (progress < 0 || progress > outerStepsToGate) {
    return null;
  }
  const start = getStartTrackIndex(armIndex, boardType);
  return (start + progress) % trackLength;
}

export function isSafeTrackIndex(trackIndex: number, boardType: BoardType): boolean {
  const local = trackIndex % 13;
  // local === 8 is a player Start square; local === 3 is a Star safe square
  return local === 8 || local === 3;
}

export function isStarTrackIndex(trackIndex: number): boolean {
  return trackIndex % 13 === 3;
}

export function getStartSquareColor(
  trackIndex: number,
  boardType: BoardType
): PlayerColor | null {
  if (trackIndex % 13 !== 8) return null;
  const armIndex = Math.floor(trackIndex / 13);
  return boardType === '4p'
    ? FOUR_PLAYER_ARM_COLORS[armIndex] ?? null
    : SIX_PLAYER_ARM_COLORS[armIndex] ?? null;
}

export interface Point {
  x: number;
  y: number;
}

export interface TrackCellGeometry {
  index: number;
  armIndex: number;
  localIndex: number;
  center: Point;
  angleDeg: number;
  size: number;
  isStar: boolean;
  startColor: PlayerColor | null;
  isGateForColor: PlayerColor | null;
}

export interface ArmGeometry {
  armIndex: number;
  color: PlayerColor;
  homeCells: Point[]; // 5 cells from outer-most home stretch (index 0) to inner-most (index 4)
  goalCenter: Point;
  goalPolygon: Point[];
  yardPolygon: Point[];
  yardCenter: Point;
  yardTokenCenters: Point[]; // 4 slots
  arrowAngleDeg: number;
}

export interface BoardGeometry {
  boardType: BoardType;
  viewBoxSize: number;
  center: Point;
  cellSize: number;
  trackCells: TrackCellGeometry[];
  arms: ArmGeometry[];
}

// ============================================================
// 4-PLAYER CLASSIC SQUARE BOARD GEOMETRY (600 x 600, 15x15)
// ============================================================

function get4PTrackGridCoords(armIndex: number, localIndex: number): { gx: number; gy: number } {
  // localIndex 0..12 in clockwise order around arm `armIndex`
  // For Left arm (armIndex = 0, pointing -x):
  //   0..5: bottom row going outward (gx = 5..0, gy = 8)
  //   6:    tip middle (gx = 0, gy = 7)
  //   7..12: top row going inward (gx = 0..5, gy = 6)
  // Rotating (gx, gy) 90 deg clockwise around (7, 7): (gx', gy') = (14 - gy, gx)
  let gx = 0;
  let gy = 0;
  if (localIndex <= 5) {
    gx = 5 - localIndex;
    gy = 8;
  } else if (localIndex === 6) {
    gx = 0;
    gy = 7;
  } else {
    gx = localIndex - 7;
    gy = 6;
  }

  for (let r = 0; r < armIndex; r++) {
    const nextGx = 14 - gy;
    const nextGy = gx;
    gx = nextGx;
    gy = nextGy;
  }
  return { gx, gy };
}

function get4PHomeGridCoords(armIndex: number, step: number): { gx: number; gy: number } {
  // step 0..4 from outer to inner on Left arm: gx = 1..5, gy = 7
  let gx = 1 + step;
  let gy = 7;
  for (let r = 0; r < armIndex; r++) {
    const nextGx = 14 - gy;
    const nextGy = gx;
    gx = nextGx;
    gy = nextGy;
  }
  return { gx, gy };
}

export function build4PBoardGeometry(): BoardGeometry {
  const viewBoxSize = 600;
  const cellSize = 40;
  const center = { x: 300, y: 300 };
  const trackCells: TrackCellGeometry[] = [];

  for (let i = 0; i < 52; i++) {
    const armIndex = Math.floor(i / 13);
    const localIndex = i % 13;
    const { gx, gy } = get4PTrackGridCoords(armIndex, localIndex);
    trackCells.push({
      index: i,
      armIndex,
      localIndex,
      center: { x: (gx + 0.5) * cellSize, y: (gy + 0.5) * cellSize },
      angleDeg: 0,
      size: cellSize,
      isStar: isStarTrackIndex(i),
      startColor: getStartSquareColor(i, '4p'),
      isGateForColor: localIndex === 6 ? FOUR_PLAYER_ARM_COLORS[armIndex] : null,
    });
  }

  // Yards on 15x15 grid:
  // Arm 0 (Left, green) -> Top-Left Yard: grid (0..6, 0..6)
  // Arm 1 (Top, yellow) -> Top-Right Yard: grid (9..15, 0..6)
  // Arm 2 (Right, blue) -> Bottom-Right Yard: grid (9..15, 9..15)
  // Arm 3 (Bottom, red) -> Bottom-Left Yard: grid (0..6, 9..15)
  const yardOrigins: Record<number, { ox: number; oy: number }> = {
    0: { ox: 0, oy: 0 },
    1: { ox: 9 * cellSize, oy: 0 },
    2: { ox: 9 * cellSize, oy: 9 * cellSize },
    3: { ox: 0, oy: 9 * cellSize },
  };

  // Center triangles on 15x15 (x: 240..360, y: 240..360)
  // Arm 0 (Left): left triangle (240,240)-(300,300)-(240,360)
  // Arm 1 (Top): top triangle (240,240)-(360,240)-(300,300)
  // Arm 2 (Right): right triangle (360,240)-(360,360)-(300,300)
  // Arm 3 (Bottom): bottom triangle (240,360)-(300,300)-(360,360)
  const goalPolygons: Record<number, Point[]> = {
    0: [{ x: 240, y: 240 }, { x: 300, y: 300 }, { x: 240, y: 360 }],
    1: [{ x: 240, y: 240 }, { x: 360, y: 240 }, { x: 300, y: 300 }],
    2: [{ x: 360, y: 240 }, { x: 360, y: 360 }, { x: 300, y: 300 }],
    3: [{ x: 240, y: 360 }, { x: 300, y: 300 }, { x: 360, y: 360 }],
  };
  const goalCenters: Record<number, Point> = {
    0: { x: 264, y: 300 },
    1: { x: 300, y: 264 },
    2: { x: 336, y: 300 },
    3: { x: 300, y: 336 },
  };

  const arms: ArmGeometry[] = [0, 1, 2, 3].map((armIndex) => {
    const color = FOUR_PLAYER_ARM_COLORS[armIndex];
    const homeCells: Point[] = [];
    for (let step = 0; step < 5; step++) {
      const { gx, gy } = get4PHomeGridCoords(armIndex, step);
      homeCells.push({ x: (gx + 0.5) * cellSize, y: (gy + 0.5) * cellSize });
    }
    const { ox, oy } = yardOrigins[armIndex];
    const yardSize = 6 * cellSize;
    const yardPolygon: Point[] = [
      { x: ox, y: oy },
      { x: ox + yardSize, y: oy },
      { x: ox + yardSize, y: oy + yardSize },
      { x: ox, y: oy + yardSize },
    ];
    const yardCenter = { x: ox + yardSize / 2, y: oy + yardSize / 2 };
    const slotOffset = 42;
    const yardTokenCenters: Point[] = [
      { x: yardCenter.x - slotOffset, y: yardCenter.y - slotOffset },
      { x: yardCenter.x + slotOffset, y: yardCenter.y - slotOffset },
      { x: yardCenter.x - slotOffset, y: yardCenter.y + slotOffset },
      { x: yardCenter.x + slotOffset, y: yardCenter.y + slotOffset },
    ];

    return {
      armIndex,
      color,
      homeCells,
      goalCenter: goalCenters[armIndex],
      goalPolygon: goalPolygons[armIndex],
      yardPolygon,
      yardCenter,
      yardTokenCenters,
      arrowAngleDeg: armIndex * 90,
    };
  });

  return {
    boardType: '4p',
    viewBoxSize,
    center,
    cellSize,
    trackCells,
    arms,
  };
}

// ============================================================
// 6-PLAYER HEXAGONAL 6-ARM BOARD GEOMETRY (720 x 720)
// ============================================================

export function build6PBoardGeometry(): BoardGeometry {
  const viewBoxSize = 720;
  const center = { x: 360, y: 360 };
  const s = 32; // cell size
  const rIn = (Math.sqrt(3) / 2) * (3 * s); // apothem of central hexagon (~83.14)
  const rVertex = 3 * s; // circumradius of central hexagon (96)

  const armVecs = (armIndex: number) => {
    const theta = -Math.PI / 2 + (armIndex * Math.PI) / 3;
    const rx = Math.cos(theta);
    const ry = Math.sin(theta);
    const tx = -Math.sin(theta);
    const ty = Math.cos(theta);
    const angleDeg = (theta * 180) / Math.PI + 90;
    return { theta, rx, ry, tx, ty, angleDeg };
  };

  const cellCenter = (armIndex: number, col: number, d: number): Point => {
    const { rx, ry, tx, ty } = armVecs(armIndex);
    const radialDist = rIn + (d + 0.5) * s;
    const tanDist = col * s;
    return {
      x: center.x + radialDist * rx + tanDist * tx,
      y: center.y + radialDist * ry + tanDist * ty,
    };
  };

  const trackCells: TrackCellGeometry[] = [];
  for (let i = 0; i < 78; i++) {
    const armIndex = Math.floor(i / 13);
    const localIndex = i % 13;
    const { angleDeg } = armVecs(armIndex);

    // localIndex 0..5 -> col = -1, d = 0..5 (left side going outward)
    // localIndex 6    -> col =  0, d = 5    (tip gate)
    // localIndex 7..12 -> col = +1, d = 5..0 (right side going inward)
    let col = 0;
    let d = 0;
    if (localIndex <= 5) {
      col = -1;
      d = localIndex;
    } else if (localIndex === 6) {
      col = 0;
      d = 5;
    } else {
      col = 1;
      d = 12 - localIndex;
    }

    trackCells.push({
      index: i,
      armIndex,
      localIndex,
      center: cellCenter(armIndex, col, d),
      angleDeg,
      size: s,
      isStar: isStarTrackIndex(i),
      startColor: getStartSquareColor(i, '6p'),
      isGateForColor: localIndex === 6 ? SIX_PLAYER_ARM_COLORS[armIndex] : null,
    });
  }

  const arms: ArmGeometry[] = [0, 1, 2, 3, 4, 5].map((armIndex) => {
    const color = SIX_PLAYER_ARM_COLORS[armIndex];
    const { rx, ry, tx, ty, angleDeg } = armVecs(armIndex);
    const nextVecs = armVecs((armIndex + 1) % 6);

    // 5 home stretch cells: col = 0, d = 4, 3, 2, 1, 0
    const homeCells: Point[] = [];
    for (let d = 4; d >= 0; d--) {
      homeCells.push(cellCenter(armIndex, 0, d));
    }

    // Central hexagon triangle for armIndex:
    // Left hex vertex (at theta - 30 deg) -> Right hex vertex (at theta + 30 deg) -> center
    const vLeftAngle = -Math.PI / 2 + (armIndex * Math.PI) / 3 - Math.PI / 6;
    const vRightAngle = -Math.PI / 2 + (armIndex * Math.PI) / 3 + Math.PI / 6;
    const vLeft: Point = {
      x: center.x + rVertex * Math.cos(vLeftAngle),
      y: center.y + rVertex * Math.sin(vLeftAngle),
    };
    const vRight: Point = {
      x: center.x + rVertex * Math.cos(vRightAngle),
      y: center.y + rVertex * Math.sin(vRightAngle),
    };

    const goalPolygon: Point[] = [vLeft, vRight, center];
    const goalCenter: Point = {
      x: (vLeft.x + vRight.x + center.x) / 3,
      y: (vLeft.y + vRight.y + center.y) / 3,
    };

    // Yard sits in the equilateral triangle wedge between Arm `armIndex` (+t edge) and Arm `(armIndex + 1) % 6` (-t edge)
    // Vertices: vRight (inner apex), p1 (outer corner of arm k), p2 (outer corner of arm k+1)
    const p1: Point = {
      x: center.x + (rIn + 6 * s) * rx + 1.5 * s * tx,
      y: center.y + (rIn + 6 * s) * ry + 1.5 * s * ty,
    };
    const p2: Point = {
      x: center.x + (rIn + 6 * s) * nextVecs.rx - 1.5 * s * nextVecs.tx,
      y: center.y + (rIn + 6 * s) * nextVecs.ry - 1.5 * s * nextVecs.ty,
    };
    const yardPolygon: Point[] = [vRight, p1, p2];

    // Equilateral triangle centroid = average of the 3 vertices
    const yardCenter: Point = {
      x: (vRight.x + p1.x + p2.x) / 3,
      y: (vRight.y + p1.y + p2.y) / 3,
    };

    // Place 4 token slots symmetrically around yardCenter (radius ~22px inside inscribed circle of r=55px)
    const bisector = vRightAngle;
    const bx = Math.cos(bisector);
    const by = Math.sin(bisector);
    const btx = -by;
    const bty = bx;
    const slotR = 20;
    const yardTokenCenters: Point[] = [
      { x: yardCenter.x - slotR * btx - slotR * bx, y: yardCenter.y - slotR * bty - slotR * by },
      { x: yardCenter.x + slotR * btx - slotR * bx, y: yardCenter.y + slotR * bty - slotR * by },
      { x: yardCenter.x - slotR * btx + slotR * bx, y: yardCenter.y - slotR * bty + slotR * by },
      { x: yardCenter.x + slotR * btx + slotR * bx, y: yardCenter.y + slotR * bty + slotR * by },
    ];

    return {
      armIndex,
      color,
      homeCells,
      goalCenter,
      goalPolygon,
      yardPolygon,
      yardCenter,
      yardTokenCenters,
      arrowAngleDeg: angleDeg + 180,
    };
  });

  return {
    boardType: '6p',
    viewBoxSize,
    center,
    cellSize: s,
    trackCells,
    arms,
  };
}

const cached4P = build4PBoardGeometry();
const cached6P = build6PBoardGeometry();

export function getBoardGeometry(boardType: BoardType): BoardGeometry {
  return boardType === '4p' ? cached4P : cached6P;
}

export function getTokenPoint(
  boardType: BoardType,
  armIndex: number,
  tokenId: number,
  progress: number
): Point {
  const geo = getBoardGeometry(boardType);
  const { outerStepsToGate, goalProgress } = getBoardMetrics(boardType);
  const arm = geo.arms.find((a) => a.armIndex === armIndex)!;

  if (progress < 0) {
    return arm.yardTokenCenters[tokenId] ?? arm.yardCenter;
  }
  if (progress <= outerStepsToGate) {
    const trackIdx = getGlobalTrackIndex(armIndex, progress, boardType)!;
    return geo.trackCells[trackIdx].center;
  }
  if (progress < goalProgress) {
    const homeStep = progress - (outerStepsToGate + 1); // 0..4
    return arm.homeCells[homeStep] ?? arm.goalCenter;
  }
  return arm.goalCenter;
}
