// All canvas drawing for Starlight Labyrinth. The renderer only reads
// game state; it never mutates it. Everything is drawn with paths and
// gradients — the game ships no image or font files at all.

import { NORTH, EAST, SOUTH, WEST } from "./maze.js";

const TAU = Math.PI * 2;

export function roundRectPath(g, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + rr, y);
  g.arcTo(x + w, y, x + w, y + h, rr);
  g.arcTo(x + w, y + h, x, y + h, rr);
  g.arcTo(x, y + h, x, y, rr);
  g.arcTo(x, y, x + w, y, rr);
  g.closePath();
}

function cellCenter(layout, cx, cy) {
  return {
    x: layout.ox + (cx + 0.5) * layout.cell,
    y: layout.oy + (cy + 0.5) * layout.cell,
  };
}

export function drawBackdrop(g, view, theme, time, stars) {
  const grad = g.createLinearGradient(0, 0, 0, view.h);
  grad.addColorStop(0, theme.sky[0]);
  grad.addColorStop(1, theme.sky[1]);
  g.fillStyle = grad;
  g.fillRect(0, 0, view.w, view.h);
  for (const star of stars) {
    const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(time * star.speed + star.phase));
    g.globalAlpha = star.alpha * twinkle;
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.arc(star.x * view.w, star.y * view.h, star.r, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;
}

export function drawFloor(g, layout, grid, theme, explored) {
  const { cell } = layout;
  for (let y = 0; y < grid.rows; y++) {
    for (let x = 0; x < grid.cols; x++) {
      const px = layout.ox + x * cell;
      const py = layout.oy + y * cell;
      g.fillStyle = (x + y) % 2 === 0 ? theme.floorA : theme.floorB;
      g.fillRect(px, py, cell + 0.5, cell + 0.5);
      // A soft inset diamond gives the floor a tiled, hand-laid feel.
      g.fillStyle = "rgba(255,255,255,0.045)";
      g.beginPath();
      g.moveTo(px + cell / 2, py + cell * 0.18);
      g.lineTo(px + cell * 0.82, py + cell / 2);
      g.lineTo(px + cell / 2, py + cell * 0.82);
      g.lineTo(px + cell * 0.18, py + cell / 2);
      g.closePath();
      g.fill();
      if (explored && explored[y * grid.cols + x]) {
        g.fillStyle = "rgba(255,230,160,0.05)";
        g.fillRect(px, py, cell, cell);
      }
    }
  }
}

export function drawWalls(g, layout, grid, theme) {
  const { cell } = layout;
  const thick = Math.max(3, cell * 0.16);
  g.lineCap = "round";
  // Shadow pass first, offset down, so walls sit above the floor.
  for (const pass of [0, 1]) {
    g.strokeStyle = pass === 0 ? theme.wallShadow : theme.wall;
    g.lineWidth = thick;
    g.beginPath();
    for (let y = 0; y < grid.rows; y++) {
      for (let x = 0; x < grid.cols; x++) {
        const walls = grid.walls[y * grid.cols + x];
        const px = layout.ox + x * cell;
        const py = layout.oy + y * cell + (pass === 0 ? thick * 0.55 : 0);
        if (walls & NORTH) {
          g.moveTo(px, py);
          g.lineTo(px + cell, py);
        }
        if (walls & WEST) {
          g.moveTo(px, py);
          g.lineTo(px, py + cell);
        }
        if (y === grid.rows - 1 && walls & SOUTH) {
          g.moveTo(px, py + cell);
          g.lineTo(px + cell, py + cell);
        }
        if (x === grid.cols - 1 && walls & EAST) {
          g.moveTo(px + cell, py);
          g.lineTo(px + cell, py + cell);
        }
      }
    }
    g.stroke();
  }
  // Bright top edge for a bevelled, lantern-lit look.
  g.strokeStyle = theme.wallEdge;
  g.globalAlpha = 0.55;
  g.lineWidth = Math.max(1.5, thick * 0.38);
  g.beginPath();
  for (let y = 0; y < grid.rows; y++) {
    for (let x = 0; x < grid.cols; x++) {
      const walls = grid.walls[y * grid.cols + x];
      const px = layout.ox + x * cell;
      const py = layout.oy + y * cell - thick * 0.22;
      if (walls & NORTH) {
        g.moveTo(px, py);
        g.lineTo(px + cell, py);
      }
      if (x === 0 && walls & WEST) {
        g.moveTo(px, py);
        g.lineTo(px, py + cell);
      }
    }
  }
  g.stroke();
  g.globalAlpha = 1;
}

export function drawStartPad(g, layout, start, time) {
  const c = cellCenter(layout, start.x, start.y);
  const r = layout.cell * (0.3 + 0.03 * Math.sin(time * 3));
  g.strokeStyle = "rgba(255,255,255,0.5)";
  g.lineWidth = 2;
  g.setLineDash([5, 5]);
  g.beginPath();
  g.arc(c.x, c.y, r, 0, TAU);
  g.stroke();
  g.setLineDash([]);
}

export function drawDoor(g, layout, door, hasKey, openAmount, time) {
  const c = cellCenter(layout, door.x, door.y);
  const cell = layout.cell;
  const w = cell * 0.72;
  const h = cell * 0.86;
  const x = c.x - w / 2;
  const y = c.y - h / 2;
  // Glow behind the door, stronger once the key is in hand.
  const glowR = cell * (hasKey ? 1.15 : 0.8) + Math.sin(time * 4) * cell * 0.05;
  const glow = g.createRadialGradient(c.x, c.y, 2, c.x, c.y, glowR);
  glow.addColorStop(0, hasKey ? "rgba(255,214,64,0.55)" : "rgba(160,170,255,0.35)");
  glow.addColorStop(1, "rgba(255,214,64,0)");
  g.fillStyle = glow;
  g.beginPath();
  g.arc(c.x, c.y, glowR, 0, TAU);
  g.fill();
  // Arch frame.
  g.fillStyle = "#2b2118";
  roundRectPath(g, x - 3, y - 3, w + 6, h + 6, w * 0.45);
  g.fill();
  // Two leaves that swing apart as openAmount goes 0 -> 1.
  const leafW = (w / 2) * (1 - openAmount * 0.92);
  for (const side of [0, 1]) {
    const lx = side === 0 ? x : x + w - leafW;
    const grad = g.createLinearGradient(lx, y, lx + leafW, y);
    grad.addColorStop(0, side === 0 ? "#8a5a2b" : "#a06a33");
    grad.addColorStop(1, side === 0 ? "#a06a33" : "#8a5a2b");
    g.fillStyle = grad;
    roundRectPath(g, lx, y, Math.max(leafW, 1), h, 6);
    g.fill();
    g.strokeStyle = "rgba(0,0,0,0.35)";
    g.lineWidth = 1.5;
    for (let i = 1; i < 3; i++) {
      g.beginPath();
      g.moveTo(lx + (leafW * i) / 3, y + 4);
      g.lineTo(lx + (leafW * i) / 3, y + h - 4);
      g.stroke();
    }
  }
  if (openAmount > 0.05) {
    // Light spilling through the gap.
    g.fillStyle = `rgba(255,240,190,${0.75 * openAmount})`;
    g.fillRect(c.x - (w / 2) * openAmount, y + 2, w * openAmount, h - 4);
  }
  // Star emblem + keyhole.
  drawStar(g, c.x, y + h * 0.3, cell * 0.16, cell * 0.07, hasKey ? "#ffd60a" : "#cfd8ff", time * 0.6);
  if (openAmount < 0.5) {
    g.fillStyle = hasKey ? "#ffd60a" : "#1c1c28";
    g.beginPath();
    g.arc(c.x, y + h * 0.62, cell * 0.07, 0, TAU);
    g.fill();
    g.fillRect(c.x - cell * 0.035, y + h * 0.62, cell * 0.07, cell * 0.13);
  }
  // Label so the goal reads at a glance in screenshots.
  g.fillStyle = "rgba(0,0,0,0.55)";
  const label = hasKey ? "EXIT OPEN" : "LOCKED EXIT";
  g.font = `700 ${Math.max(11, cell * 0.3)}px system-ui, sans-serif`;
  const tw = g.measureText(label).width;
  // Flip the label under the door when the door hugs the top edge.
  const labelY = y - cell * 0.52 < layout.oy - 2 ? y + h + cell * 0.08 : y - cell * 0.52;
  roundRectPath(g, c.x - tw / 2 - 7, labelY, tw + 14, cell * 0.4, 8);
  g.fill();
  g.fillStyle = hasKey ? "#ffe66d" : "#dfe6ff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(label, c.x, labelY + cell * 0.21);
}

export function drawStar(g, cx, cy, outerR, innerR, color, rotation) {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = rotation + (i * Math.PI) / 5 - Math.PI / 2;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
  g.fill();
}

export function drawKeyItem(g, layout, key, time) {
  if (!key || key.taken) return;
  const c = cellCenter(layout, key.x, key.y);
  const cell = layout.cell;
  const bob = Math.sin(time * 3.2) * cell * 0.06;
  const glow = g.createRadialGradient(c.x, c.y + bob, 2, c.x, c.y + bob, cell * 0.85);
  glow.addColorStop(0, "rgba(255,214,64,0.6)");
  glow.addColorStop(1, "rgba(255,214,64,0)");
  g.fillStyle = glow;
  g.beginPath();
  g.arc(c.x, c.y + bob, cell * 0.85, 0, TAU);
  g.fill();
  g.save();
  g.translate(c.x, c.y + bob);
  g.rotate(-0.5 + Math.sin(time * 2) * 0.12);
  g.strokeStyle = "#ffd60a";
  g.fillStyle = "#ffd60a";
  g.lineWidth = Math.max(3, cell * 0.09);
  g.beginPath();
  g.arc(-cell * 0.16, 0, cell * 0.15, 0, TAU);
  g.stroke();
  g.beginPath();
  g.moveTo(-cell * 0.02, 0);
  g.lineTo(cell * 0.3, 0);
  g.stroke();
  g.fillRect(cell * 0.16, 0, cell * 0.07, cell * 0.14);
  g.fillRect(cell * 0.27, 0, cell * 0.07, cell * 0.18);
  g.restore();
  g.font = `700 ${Math.max(11, cell * 0.3)}px system-ui, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const tw = g.measureText("KEY").width;
  g.fillStyle = "rgba(0,0,0,0.55)";
  const labelY = c.y - cell * 0.78 < layout.oy - 2 ? c.y + cell * 0.42 : c.y - cell * 0.78;
  roundRectPath(g, c.x - tw / 2 - 7, labelY, tw + 14, cell * 0.4, 8);
  g.fill();
  g.fillStyle = "#ffe66d";
  g.fillText("KEY", c.x, labelY + cell * 0.21);
}

const GEM_COLORS = ["#4cc9f0", "#f72585", "#80ed99", "#ffd60a", "#b388ff"];

export function drawGems(g, layout, gems, time) {
  const cell = layout.cell;
  for (const gem of gems) {
    if (gem.taken) continue;
    const c = cellCenter(layout, gem.x, gem.y);
    const bob = Math.sin(time * 2.6 + gem.phase) * cell * 0.05;
    const r = cell * 0.2;
    const color = GEM_COLORS[gem.kind % GEM_COLORS.length];
    g.save();
    g.translate(c.x, c.y + bob);
    g.shadowColor = color;
    g.shadowBlur = cell * 0.35;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, -r);
    g.lineTo(r * 0.75, 0);
    g.lineTo(0, r);
    g.lineTo(-r * 0.75, 0);
    g.closePath();
    g.fill();
    g.shadowBlur = 0;
    g.fillStyle = "rgba(255,255,255,0.75)";
    g.beginPath();
    g.moveTo(0, -r);
    g.lineTo(r * 0.4, -r * 0.1);
    g.lineTo(-r * 0.4, -r * 0.1);
    g.closePath();
    g.fill();
    g.restore();
  }
}

export function drawHearts(g, layout, hearts, time) {
  const cell = layout.cell;
  for (const heart of hearts) {
    if (heart.taken) continue;
    const c = cellCenter(layout, heart.x, heart.y);
    const pulse = 1 + Math.sin(time * 5 + heart.phase) * 0.12;
    drawHeartShape(g, c.x, c.y, cell * 0.24 * pulse, "#ff4d6d");
  }
}

export function drawHeartShape(g, cx, cy, size, color) {
  g.save();
  g.translate(cx, cy);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, size * 0.85);
  g.bezierCurveTo(-size * 1.5, -size * 0.1, -size * 0.75, -size * 1.15, 0, -size * 0.45);
  g.bezierCurveTo(size * 0.75, -size * 1.15, size * 1.5, -size * 0.1, 0, size * 0.85);
  g.fill();
  g.fillStyle = "rgba(255,255,255,0.55)";
  g.beginPath();
  g.arc(-size * 0.38, -size * 0.42, size * 0.2, 0, TAU);
  g.fill();
  g.restore();
}

export function drawSentinel(g, layout, sentinel, time) {
  const cell = layout.cell;
  const px = layout.ox + sentinel.x * cell;
  const py = layout.oy + sentinel.y * cell;
  const hover = Math.sin(time * 4 + sentinel.phase) * cell * 0.04;
  const r = cell * 0.34;
  // Shadow blob.
  g.fillStyle = "rgba(0,0,0,0.35)";
  g.beginPath();
  g.ellipse(px, py + r * 0.95, r * 0.8, r * 0.3, 0, 0, TAU);
  g.fill();
  // Warning ring when it has spotted the keeper.
  if (sentinel.alert > 0) {
    g.strokeStyle = `rgba(255,70,70,${0.35 + 0.4 * Math.abs(Math.sin(time * 8))})`;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(px, py + hover, r * 1.45, 0, TAU);
    g.stroke();
  }
  const grad = g.createRadialGradient(px - r * 0.3, py + hover - r * 0.4, r * 0.2, px, py + hover, r * 1.25);
  grad.addColorStop(0, "#5a189a");
  grad.addColorStop(0.6, "#3c096c");
  grad.addColorStop(1, "#10002b");
  g.fillStyle = grad;
  g.beginPath();
  // Wavy ghost hem.
  const top = py + hover - r;
  g.moveTo(px - r, py + hover + r * 0.7);
  g.quadraticCurveTo(px - r, top, px, top);
  g.quadraticCurveTo(px + r, top, px + r, py + hover + r * 0.7);
  for (let i = 0; i < 4; i++) {
    const x0 = px + r - (i * r * 2) / 4;
    const x1 = px + r - ((i + 1) * r * 2) / 4;
    g.quadraticCurveTo((x0 + x1) / 2, py + hover + r * (i % 2 === 0 ? 1.05 : 0.55), x1, py + hover + r * 0.7);
  }
  g.closePath();
  g.fill();
  // Glowing eyes that track movement direction.
  const lookX = sentinel.dirX * r * 0.16;
  const lookY = sentinel.dirY * r * 0.12;
  for (const side of [-1, 1]) {
    const ex = px + side * r * 0.36 + lookX;
    const ey = py + hover - r * 0.18 + lookY;
    g.fillStyle = sentinel.alert > 0 ? "#ff3131" : "#ffd60a";
    g.shadowColor = g.fillStyle;
    g.shadowBlur = 12;
    g.beginPath();
    g.arc(ex, ey, r * 0.16, 0, TAU);
    g.fill();
    g.shadowBlur = 0;
    g.fillStyle = "#160a24";
    g.beginPath();
    g.arc(ex + lookX * 0.5, ey + lookY * 0.5, r * 0.07, 0, TAU);
    g.fill();
  }
  // Angry brows when alert.
  if (sentinel.alert > 0) {
    g.strokeStyle = "#ff8fa3";
    g.lineWidth = Math.max(2, r * 0.12);
    g.lineCap = "round";
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(px + side * r * 0.62, py + hover - r * 0.52);
      g.lineTo(px + side * r * 0.14, py + hover - r * 0.34);
      g.stroke();
    }
  }
}

export function drawPlayer(g, layout, player, time) {
  const cell = layout.cell;
  const px = layout.ox + player.x * cell;
  const py = layout.oy + player.y * cell;
  const r = cell * 0.34;
  const moving = player.moving;
  const bob = moving ? Math.abs(Math.sin(time * 14)) * cell * 0.05 : Math.sin(time * 2.4) * cell * 0.02;
  if (player.invulnerable > 0 && Math.floor(time * 12) % 2 === 0) {
    g.globalAlpha = 0.35;
  }
  // Lantern light pool under the keeper.
  const glow = g.createRadialGradient(px, py, 2, px, py, cell * 1.5);
  glow.addColorStop(0, "rgba(255,214,120,0.4)");
  glow.addColorStop(1, "rgba(255,214,120,0)");
  g.fillStyle = glow;
  g.beginPath();
  g.arc(px, py, cell * 1.5, 0, TAU);
  g.fill();
  // Shadow.
  g.fillStyle = "rgba(0,0,0,0.35)";
  g.beginPath();
  g.ellipse(px, py + r * 0.98, r * 0.75, r * 0.28, 0, 0, TAU);
  g.fill();
  // Cloak body.
  const bodyY = py - bob;
  const grad = g.createLinearGradient(px, bodyY - r * 1.3, px, bodyY + r);
  grad.addColorStop(0, "#ff9f1c");
  grad.addColorStop(1, "#e85d04");
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(px - r * 0.85, bodyY + r * 0.95);
  g.quadraticCurveTo(px - r * 0.95, bodyY - r * 0.5, px, bodyY - r * 1.25);
  g.quadraticCurveTo(px + r * 0.95, bodyY - r * 0.5, px + r * 0.85, bodyY + r * 0.95);
  g.quadraticCurveTo(px, bodyY + r * 0.7, px - r * 0.85, bodyY + r * 0.95);
  g.closePath();
  g.fill();
  // Hood opening and face.
  g.fillStyle = "#7f4f24";
  g.beginPath();
  g.arc(px, bodyY - r * 0.55, r * 0.58, 0, TAU);
  g.fill();
  g.fillStyle = "#ffe5c7";
  g.beginPath();
  g.arc(px, bodyY - r * 0.5, r * 0.46, 0, TAU);
  g.fill();
  const lookX = player.dirX * r * 0.12;
  const lookY = player.dirY * r * 0.08;
  g.fillStyle = "#26221f";
  for (const side of [-1, 1]) {
    g.beginPath();
    g.arc(px + side * r * 0.18 + lookX, bodyY - r * 0.55 + lookY, r * 0.07, 0, TAU);
    g.fill();
  }
  g.strokeStyle = "#b5651d";
  g.lineWidth = Math.max(1.5, r * 0.06);
  g.lineCap = "round";
  g.beginPath();
  g.arc(px + lookX, bodyY - r * 0.38 + lookY, r * 0.16, 0.15 * Math.PI, 0.85 * Math.PI);
  g.stroke();
  // Cheeks.
  g.fillStyle = "rgba(255,120,120,0.5)";
  for (const side of [-1, 1]) {
    g.beginPath();
    g.arc(px + side * r * 0.32, bodyY - r * 0.36, r * 0.1, 0, TAU);
    g.fill();
  }
  // Lantern held out toward the facing direction.
  const lx = px + player.dirX * r * 1.05 + (player.dirX === 0 ? r * 0.95 : 0);
  const ly = bodyY + r * 0.15 + Math.sin(time * 3) * r * 0.06;
  g.strokeStyle = "#5a3a1a";
  g.lineWidth = Math.max(2, r * 0.09);
  g.beginPath();
  g.moveTo(px + (player.dirX === 0 ? r * 0.6 : player.dirX * r * 0.7), bodyY + r * 0.1);
  g.lineTo(lx, ly - r * 0.32);
  g.stroke();
  const lampGlow = g.createRadialGradient(lx, ly, 1, lx, ly, r * 1.5);
  lampGlow.addColorStop(0, "rgba(255,230,150,0.85)");
  lampGlow.addColorStop(1, "rgba(255,230,150,0)");
  g.fillStyle = lampGlow;
  g.beginPath();
  g.arc(lx, ly, r * 1.5, 0, TAU);
  g.fill();
  g.fillStyle = "#3d2b12";
  roundRectPath(g, lx - r * 0.24, ly - r * 0.32, r * 0.48, r * 0.62, r * 0.1);
  g.fill();
  g.fillStyle = "#ffe66d";
  roundRectPath(g, lx - r * 0.16, ly - r * 0.22, r * 0.32, r * 0.42, r * 0.07);
  g.fill();
  g.fillStyle = "#fff7d6";
  g.beginPath();
  g.arc(lx, ly, r * 0.1 + Math.sin(time * 9) * r * 0.02, 0, TAU);
  g.fill();
  g.globalAlpha = 1;
}

export function drawParticles(g, layout, particles) {
  for (const p of particles) {
    const px = layout.ox + p.x * layout.cell;
    const py = layout.oy + p.y * layout.cell;
    g.globalAlpha = Math.max(0, p.life / p.maxLife);
    g.fillStyle = p.color;
    g.beginPath();
    g.arc(px, py, p.size * layout.cell, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;
}

export function drawFloaters(g, layout, floaters) {
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (const f of floaters) {
    const px = layout.ox + f.x * layout.cell;
    const py = layout.oy + f.y * layout.cell;
    g.globalAlpha = Math.max(0, Math.min(1, f.life / 0.5));
    g.font = `800 ${Math.max(15, layout.cell * 0.44)}px system-ui, sans-serif`;
    g.lineWidth = 4;
    g.strokeStyle = "rgba(0,0,0,0.6)";
    g.strokeText(f.text, px, py);
    g.fillStyle = f.color;
    g.fillText(f.text, px, py);
  }
  g.globalAlpha = 1;
}

// Lantern darkness: a radial hole punched in a dark overlay, plus a
// faint memory of explored cells so backtracking stays fair.
export function drawFog(g, view, layout, player, lanternCells, theme, explored, grid) {
  if (!lanternCells) return;
  const px = layout.ox + player.x * layout.cell;
  const py = layout.oy + player.y * layout.cell;
  const radius = lanternCells * layout.cell;
  const grad = g.createRadialGradient(px, py, radius * 0.35, px, py, radius);
  grad.addColorStop(0, "rgba(0,0,0,0)");
  grad.addColorStop(0.75, "rgba(0,0,0,0.25)");
  grad.addColorStop(1, theme.fog);
  g.fillStyle = grad;
  g.fillRect(0, 0, view.w, view.h);
  if (explored) {
    g.fillStyle = "rgba(180,200,255,0.055)";
    for (let y = 0; y < grid.rows; y++) {
      for (let x = 0; x < grid.cols; x++) {
        if (!explored[y * grid.cols + x]) continue;
        const cx = layout.ox + (x + 0.5) * layout.cell;
        const cy = layout.oy + (y + 0.5) * layout.cell;
        if (Math.hypot(cx - px, cy - py) < radius) continue;
        g.fillRect(layout.ox + x * layout.cell + 2, layout.oy + y * layout.cell + 2, layout.cell - 4, layout.cell - 4);
      }
    }
  }
}

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function drawHud(g, view, state) {
  const barH = view.hudH;
  g.fillStyle = "rgba(8,10,26,0.82)";
  g.fillRect(0, 0, view.w, barH);
  g.fillStyle = "rgba(255,214,64,0.65)";
  g.fillRect(0, barH - 2, view.w, 2);
  const midY = barH / 2;
  const big = Math.min(30, barH * 0.46);
  const small = Math.min(15, barH * 0.26);
  g.textBaseline = "middle";

  // Left: level name + number.
  g.textAlign = "left";
  g.fillStyle = "#ffd60a";
  g.font = `800 ${big}px system-ui, sans-serif`;
  g.fillText(`LEVEL ${state.levelIndex + 1}/8`, 16, midY - small * 0.62);
  g.fillStyle = "#e8ecff";
  g.font = `600 ${small + 2}px system-ui, sans-serif`;
  g.fillText(state.levelName, 16, midY + big * 0.52);

  // Centre: score and goal line.
  g.textAlign = "center";
  g.fillStyle = "#ffffff";
  g.font = `800 ${big + 4}px system-ui, sans-serif`;
  g.fillText(`SCORE ${state.score.toLocaleString("en-US")}`, view.w / 2, midY - small * 0.62);
  g.font = `700 ${small + 3}px system-ui, sans-serif`;
  g.fillStyle = state.hasKey ? "#7bf1a8" : "#ffd166";
  const goal = state.hasKey
    ? "Key in hand — reach the EXIT!"
    : `Find the golden KEY  ·  Gems ${state.gemsTaken}/${state.gemsTotal}`;
  g.fillText(goal, view.w / 2, midY + big * 0.52);

  // Right: hearts, key icon, clock.
  let rx = view.w - 16;
  g.textAlign = "right";
  g.fillStyle = "#ffffff";
  g.font = `800 ${big}px system-ui, sans-serif`;
  const clock = formatTime(state.elapsed);
  g.fillText(clock, rx, midY - small * 0.62);
  const clockW = g.measureText(clock).width;
  g.font = `600 ${small + 2}px system-ui, sans-serif`;
  g.fillStyle = state.elapsed <= state.parSeconds ? "#9be7c4" : "#ffb3b3";
  g.fillText(`par ${formatTime(state.parSeconds)}`, rx, midY + big * 0.52);
  rx -= clockW + 64;
  // Key slot.
  g.save();
  g.translate(rx - 14, midY - small * 0.62);
  g.globalAlpha = state.hasKey ? 1 : 0.28;
  g.strokeStyle = "#ffd60a";
  g.lineWidth = 4;
  g.beginPath();
  g.arc(-9, 0, 8, 0, TAU);
  g.stroke();
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(18, 0);
  g.stroke();
  g.fillStyle = "#ffd60a";
  g.fillRect(9, 0, 4, 8);
  g.fillRect(15, 0, 4, 10);
  g.restore();
  g.globalAlpha = 1;
  g.textAlign = "center";
  g.font = `700 ${small + 2}px system-ui, sans-serif`;
  g.fillStyle = state.hasKey ? "#ffe66d" : "#8b93b8";
  g.fillText(state.hasKey ? "KEY ✓" : "NO KEY", rx - 10, midY + big * 0.52);
  rx -= 74;
  for (let i = 0; i < state.maxHearts; i++) {
    const hx = rx - i * 34;
    drawHeartShape(g, hx, midY - small * 0.62, 13, i < state.hearts ? "#ff4d6d" : "rgba(255,255,255,0.18)");
  }
  g.font = `700 ${small + 2}px system-ui, sans-serif`;
  g.fillStyle = "#ffb3c6";
  g.fillText("LIVES", rx - (state.maxHearts - 1) * 17, midY + big * 0.52);
}

export function drawMinimap(g, view, state) {
  const { grid, explored, player, door, key } = state;
  const maxW = Math.min(158, view.w * 0.17);
  const scale = maxW / grid.cols;
  const w = grid.cols * scale;
  const h = grid.rows * scale;
  // Park the map in the left margin when the board leaves room, so it
  // never hides the door; on the widest mazes it overlays the corner.
  const x = 14;
  const y = view.hudH + 12;
  g.fillStyle = "rgba(6,8,20,0.72)";
  roundRectPath(g, x - 6, y - 6, w + 12, h + 26, 10);
  g.fill();
  g.strokeStyle = "rgba(255,255,255,0.25)";
  g.lineWidth = 1;
  roundRectPath(g, x - 6, y - 6, w + 12, h + 26, 10);
  g.stroke();
  for (let cy = 0; cy < grid.rows; cy++) {
    for (let cx = 0; cx < grid.cols; cx++) {
      if (!explored[cy * grid.cols + cx]) continue;
      g.fillStyle = "rgba(160,190,255,0.5)";
      g.fillRect(x + cx * scale, y + cy * scale, scale - 0.5, scale - 0.5);
    }
  }
  const dot = (cx, cy, color, r) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x + (cx + 0.5) * scale, y + (cy + 0.5) * scale, r, 0, TAU);
    g.fill();
  };
  if (explored[door.y * grid.cols + door.x]) dot(door.x, door.y, "#7bf1a8", 4);
  if (key && !key.taken && explored[key.y * grid.cols + key.x]) dot(key.x, key.y, "#ffd60a", 4);
  dot(player.cellX, player.cellY, "#ffffff", 4.5);
  g.fillStyle = "#cdd6ff";
  g.font = "700 11px system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("MAP", x + w / 2, y + h + 11);
}

export function drawTouchPad(g, view, pad) {
  if (!pad.visible) return;
  const { cx, cy, r } = pad;
  const buttons = [
    { dx: 0, dy: -1, label: "▲" },
    { dx: 0, dy: 1, label: "▼" },
    { dx: -1, dy: 0, label: "◀" },
    { dx: 1, dy: 0, label: "▶" },
  ];
  for (const b of buttons) {
    const bx = cx + b.dx * r * 1.15;
    const by = cy + b.dy * r * 1.15;
    const active = pad.activeDx === b.dx && pad.activeDy === b.dy;
    g.fillStyle = active ? "rgba(255,214,64,0.55)" : "rgba(255,255,255,0.14)";
    g.beginPath();
    g.arc(bx, by, r * 0.52, 0, TAU);
    g.fill();
    g.strokeStyle = "rgba(255,255,255,0.4)";
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = "#ffffff";
    g.font = `700 ${r * 0.5}px system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(b.label, bx, by + 1);
  }
}
