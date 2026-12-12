// Maze generation and pathfinding.
//
// A maze is a grid of cells. Each cell stores a wall bitmask:
//   1 = north wall, 2 = east wall, 4 = south wall, 8 = west wall.
// Three classic generators are used across the levels so each realm
// feels different underfoot: the recursive backtracker (long winding
// rivers of corridor), randomized Prim (many short branches) and
// randomized Kruskal (even, braided-feeling sprawl). A few extra walls
// are knocked through afterwards ("braiding") to create loops, so a
// sentinel can always be dodged around a corner.

export const NORTH = 1;
export const EAST = 2;
export const SOUTH = 4;
export const WEST = 8;

export const DIRS = [
  { bit: NORTH, opposite: SOUTH, dx: 0, dy: -1, name: "north" },
  { bit: EAST, opposite: WEST, dx: 1, dy: 0, name: "east" },
  { bit: SOUTH, opposite: NORTH, dx: 0, dy: 1, name: "south" },
  { bit: WEST, opposite: EAST, dx: -1, dy: 0, name: "west" },
];

export function makeGrid(cols, rows) {
  return {
    cols,
    rows,
    walls: new Uint8Array(cols * rows).fill(15),
  };
}

export function indexOf(grid, x, y) {
  return y * grid.cols + x;
}

export function inside(grid, x, y) {
  return x >= 0 && y >= 0 && x < grid.cols && y < grid.rows;
}

export function hasWall(grid, x, y, bit) {
  return (grid.walls[indexOf(grid, x, y)] & bit) !== 0;
}

function carve(grid, x, y, dir) {
  grid.walls[indexOf(grid, x, y)] &= ~dir.bit;
  grid.walls[indexOf(grid, x + dir.dx, y + dir.dy)] &= ~dir.opposite;
}

// --- Generator 1: recursive backtracker (iterative) -------------------
function generateBacktracker(grid, rng) {
  const visited = new Uint8Array(grid.cols * grid.rows);
  const stack = [{ x: 0, y: 0 }];
  visited[0] = 1;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = DIRS.filter((dir) => {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      return inside(grid, nx, ny) && !visited[indexOf(grid, nx, ny)];
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = rng.pick(options);
    carve(grid, cell.x, cell.y, dir);
    const nx = cell.x + dir.dx;
    const ny = cell.y + dir.dy;
    visited[indexOf(grid, nx, ny)] = 1;
    stack.push({ x: nx, y: ny });
  }
}

// --- Generator 2: randomized Prim --------------------------------------
function generatePrim(grid, rng) {
  const inMaze = new Uint8Array(grid.cols * grid.rows);
  const frontier = [];
  const startX = rng.int(0, grid.cols - 1);
  const startY = rng.int(0, grid.rows - 1);
  inMaze[indexOf(grid, startX, startY)] = 1;
  const addFrontier = (x, y) => {
    for (const dir of DIRS) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (inside(grid, nx, ny) && !inMaze[indexOf(grid, nx, ny)]) {
        frontier.push({ x: nx, y: ny, fromX: x, fromY: y, dir });
      }
    }
  };
  addFrontier(startX, startY);
  while (frontier.length > 0) {
    const pickAt = Math.floor(rng.next() * frontier.length);
    const edge = frontier[pickAt];
    frontier.splice(pickAt, 1);
    if (inMaze[indexOf(grid, edge.x, edge.y)]) continue;
    carve(grid, edge.fromX, edge.fromY, edge.dir);
    inMaze[indexOf(grid, edge.x, edge.y)] = 1;
    addFrontier(edge.x, edge.y);
  }
}

// --- Generator 3: randomized Kruskal -----------------------------------
function generateKruskal(grid, rng) {
  const parent = new Int32Array(grid.cols * grid.rows);
  for (let i = 0; i < parent.length; i++) parent[i] = i;
  const find = (a) => {
    let root = a;
    while (parent[root] !== root) root = parent[root];
    while (parent[a] !== root) {
      const next = parent[a];
      parent[a] = root;
      a = next;
    }
    return root;
  };
  const edges = [];
  for (let y = 0; y < grid.rows; y++) {
    for (let x = 0; x < grid.cols; x++) {
      if (x + 1 < grid.cols) edges.push({ x, y, dir: DIRS[1] });
      if (y + 1 < grid.rows) edges.push({ x, y, dir: DIRS[2] });
    }
  }
  for (const edge of rng.shuffle(edges)) {
    const a = indexOf(grid, edge.x, edge.y);
    const b = indexOf(grid, edge.x + edge.dir.dx, edge.y + edge.dir.dy);
    if (find(a) !== find(b)) {
      parent[find(a)] = find(b);
      carve(grid, edge.x, edge.y, edge.dir);
    }
  }
}

const GENERATORS = {
  backtracker: generateBacktracker,
  prim: generatePrim,
  kruskal: generateKruskal,
};

// Knock through a share of remaining interior walls to add loops.
function braid(grid, rng, fraction) {
  const candidates = [];
  for (let y = 0; y < grid.rows; y++) {
    for (let x = 0; x < grid.cols; x++) {
      for (const dir of [DIRS[1], DIRS[2]]) {
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        if (inside(grid, nx, ny) && hasWall(grid, x, y, dir.bit)) {
          candidates.push({ x, y, dir });
        }
      }
    }
  }
  const count = Math.floor(candidates.length * fraction);
  for (const edge of rng.shuffle(candidates).slice(0, count)) {
    carve(grid, edge.x, edge.y, edge.dir);
  }
}

export function generateMaze(cols, rows, algorithm, rng, braidFraction) {
  const grid = makeGrid(cols, rows);
  const generate = GENERATORS[algorithm] || generateBacktracker;
  generate(grid, rng);
  if (braidFraction > 0) braid(grid, rng, braidFraction);
  return grid;
}

// Open neighbours of a cell (no wall between).
export function openNeighbours(grid, x, y) {
  const out = [];
  for (const dir of DIRS) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (inside(grid, nx, ny) && !hasWall(grid, x, y, dir.bit)) {
      out.push({ x: nx, y: ny, dir });
    }
  }
  return out;
}

// Breadth-first distances from a cell; -1 means unreachable.
export function distancesFrom(grid, startX, startY) {
  const dist = new Int32Array(grid.cols * grid.rows).fill(-1);
  const queue = [{ x: startX, y: startY }];
  dist[indexOf(grid, startX, startY)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const d = dist[indexOf(grid, cell.x, cell.y)];
    for (const next of openNeighbours(grid, cell.x, cell.y)) {
      const at = indexOf(grid, next.x, next.y);
      if (dist[at] === -1) {
        dist[at] = d + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

// Shortest path (list of cells, start excluded, goal included) or null.
export function findPath(grid, startX, startY, goalX, goalY) {
  if (startX === goalX && startY === goalY) return [];
  const cameFrom = new Int32Array(grid.cols * grid.rows).fill(-2);
  const queue = [{ x: startX, y: startY }];
  cameFrom[indexOf(grid, startX, startY)] = -1;
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    if (cell.x === goalX && cell.y === goalY) break;
    for (const next of openNeighbours(grid, cell.x, cell.y)) {
      const at = indexOf(grid, next.x, next.y);
      if (cameFrom[at] === -2) {
        cameFrom[at] = indexOf(grid, cell.x, cell.y);
        queue.push(next);
      }
    }
  }
  const goalAt = indexOf(grid, goalX, goalY);
  if (cameFrom[goalAt] === -2) return null;
  const path = [];
  let at = goalAt;
  while (at !== -1) {
    path.push({ x: at % grid.cols, y: Math.floor(at / grid.cols) });
    at = cameFrom[at];
  }
  path.reverse();
  path.shift();
  return path;
}

// Dead ends: cells with exactly one opening. Good hiding spots for loot.
export function deadEnds(grid) {
  const out = [];
  for (let y = 0; y < grid.rows; y++) {
    for (let x = 0; x < grid.cols; x++) {
      if (openNeighbours(grid, x, y).length === 1) out.push({ x, y });
    }
  }
  return out;
}
