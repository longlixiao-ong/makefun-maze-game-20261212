// Full-screen overlays: title, pause, level-clear tally, game over and
// victory. Buttons are described as data so main.js can hit-test clicks
// against exactly what was drawn.

import { roundRectPath, drawStar, drawHeartShape, formatTime } from "./render.js";

export function panel(g, view, w, h) {
  const x = (view.w - w) / 2;
  const y = (view.h - h) / 2;
  g.fillStyle = "rgba(5,7,20,0.72)";
  g.fillRect(0, 0, view.w, view.h);
  const grad = g.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, "rgba(38,44,92,0.97)");
  grad.addColorStop(1, "rgba(16,19,48,0.97)");
  g.fillStyle = grad;
  roundRectPath(g, x, y, w, h, 22);
  g.fill();
  g.strokeStyle = "rgba(255,214,64,0.75)";
  g.lineWidth = 2.5;
  roundRectPath(g, x, y, w, h, 22);
  g.stroke();
  return { x, y, w, h, cx: view.w / 2 };
}

export function drawButton(g, btn, time, hovered) {
  const pulse = hovered ? 1.03 : 1 + Math.sin(time * 3) * 0.012;
  const w = btn.w * pulse;
  const h = btn.h * pulse;
  const x = btn.x + btn.w / 2 - w / 2;
  const y = btn.y + btn.h / 2 - h / 2;
  const grad = g.createLinearGradient(x, y, x, y + h);
  if (btn.primary) {
    grad.addColorStop(0, "#ffd60a");
    grad.addColorStop(1, "#f59e0b");
  } else {
    grad.addColorStop(0, "rgba(255,255,255,0.22)");
    grad.addColorStop(1, "rgba(255,255,255,0.1)");
  }
  g.fillStyle = grad;
  roundRectPath(g, x, y, w, h, h / 2);
  g.fill();
  g.strokeStyle = btn.primary ? "#fff3b0" : "rgba(255,255,255,0.45)";
  g.lineWidth = 2;
  roundRectPath(g, x, y, w, h, h / 2);
  g.stroke();
  g.fillStyle = btn.primary ? "#3a2a00" : "#ffffff";
  g.font = `800 ${Math.min(24, h * 0.44)}px system-ui, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1);
}

function centred(g, text, x, y, font, color) {
  g.font = font;
  g.fillStyle = color;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, x, y);
}

export function drawTitle(g, view, time, best) {
  const cx = view.w / 2;
  const titleSize = Math.min(84, view.w * 0.085);
  // Decorative stars orbiting the title.
  for (let i = 0; i < 7; i++) {
    const a = time * 0.5 + (i * Math.PI * 2) / 7;
    const sx = cx + Math.cos(a) * titleSize * 3.4;
    const sy = view.h * 0.21 + Math.sin(a) * titleSize * 0.55;
    drawStar(g, sx, sy, 13, 5.5, i % 2 ? "#ffd60a" : "#9fa8ff", time + i);
  }
  g.save();
  g.shadowColor = "rgba(255,180,0,0.65)";
  g.shadowBlur = 34;
  centred(g, "STARLIGHT", cx, view.h * 0.155, `900 ${titleSize}px system-ui, sans-serif`, "#ffe66d");
  centred(g, "LABYRINTH", cx, view.h * 0.155 + titleSize * 1.02, `900 ${titleSize}px system-ui, sans-serif`, "#ffffff");
  g.restore();
  centred(
    g,
    "Eight mazes. One lantern. Every door needs its golden key.",
    cx,
    view.h * 0.155 + titleSize * 1.85,
    `600 ${Math.min(24, view.w * 0.026)}px system-ui, sans-serif`,
    "#cdd6ff"
  );
  const lines = [
    "🗝  Find the KEY, then reach the star EXIT",
    "💎  Gather gems for points — dead ends hide the best loot",
    "👁  Sentinels patrol the halls: one touch costs a heart",
    "⌨  Move with WASD / arrow keys, swipe or tap the pad",
    "⏸  P pauses · R restarts the level · M mutes",
  ];
  const lineH = Math.min(38, view.h * 0.055);
  const startY = view.h * 0.52;
  g.fillStyle = "rgba(8,10,28,0.66)";
  const boxW = Math.min(640, view.w * 0.86);
  roundRectPath(g, cx - boxW / 2, startY - lineH * 0.75, boxW, lineH * lines.length + lineH * 0.5, 16);
  g.fill();
  g.strokeStyle = "rgba(255,255,255,0.18)";
  g.lineWidth = 1.5;
  roundRectPath(g, cx - boxW / 2, startY - lineH * 0.75, boxW, lineH * lines.length + lineH * 0.5, 16);
  g.stroke();
  lines.forEach((line, i) => {
    centred(g, line, cx, startY + i * lineH, `600 ${Math.min(21, view.w * 0.024)}px system-ui, sans-serif`, "#eef1ff");
  });
  if (best > 0) {
    centred(g, `Best score so far: ${best.toLocaleString("en-US")}`, cx, startY + lines.length * lineH + 26, "700 19px system-ui, sans-serif", "#ffd166");
  }
}

export function titleButtons(view) {
  const w = Math.min(340, view.w * 0.6);
  return [
    {
      id: "start",
      label: "▶  START ADVENTURE",
      primary: true,
      x: view.w / 2 - w / 2,
      y: view.h * 0.845,
      w,
      h: 58,
    },
  ];
}

export function drawPause(g, view) {
  const p = panel(g, view, Math.min(460, view.w * 0.88), 330);
  centred(g, "PAUSED", p.cx, p.y + 64, "900 52px system-ui, sans-serif", "#ffffff");
  centred(g, "The lantern waits for you.", p.cx, p.y + 112, "600 20px system-ui, sans-serif", "#cdd6ff");
  return p;
}

export function pauseButtons(view) {
  const w = 280;
  const top = view.h / 2 - 165;
  return [
    { id: "resume", label: "▶  RESUME", primary: true, x: view.w / 2 - w / 2, y: top + 150, w, h: 52 },
    { id: "restart", label: "↻  RESTART LEVEL", primary: false, x: view.w / 2 - w / 2, y: top + 216, w, h: 52 },
    { id: "quit", label: "⌂  TITLE SCREEN", primary: false, x: view.w / 2 - w / 2, y: top + 282 - 52, w, h: 52 },
  ];
}

export function drawLevelClear(g, view, tally, time) {
  const p = panel(g, view, Math.min(560, view.w * 0.9), 430);
  for (let i = 0; i < 5; i++) {
    drawStar(g, p.cx - 120 + i * 60, p.y + 52 + Math.sin(time * 4 + i) * 5, 17, 7, "#ffd60a", time * 1.5 + i);
  }
  centred(g, "LEVEL CLEAR!", p.cx, p.y + 112, "900 54px system-ui, sans-serif", "#7bf1a8");
  centred(
    g,
    `${tally.levelName}  ·  finished in ${formatTime(tally.elapsed)} (par ${formatTime(tally.parSeconds)})`,
    p.cx,
    p.y + 156,
    "600 20px system-ui, sans-serif",
    "#cdd6ff"
  );
  const rows = [
    ["Gems gathered", `${tally.gemsTaken}/${tally.gemsTotal}`],
    ["Clear bonus", `+${tally.clearBonus}`],
    ["Speed bonus", tally.speedBonus > 0 ? `+${tally.speedBonus}` : "—"],
    ["Untouched bonus", tally.noHitBonus > 0 ? `+${tally.noHitBonus}` : "—"],
  ];
  rows.forEach((row, i) => {
    const y = p.y + 202 + i * 36;
    g.font = "600 21px system-ui, sans-serif";
    g.fillStyle = "#aeb8e8";
    g.textAlign = "left";
    g.textBaseline = "middle";
    g.fillText(row[0], p.cx - 200, y);
    g.fillStyle = "#ffffff";
    g.textAlign = "right";
    g.fillText(row[1], p.cx + 200, y);
  });
  centred(g, `SCORE  ${tally.score.toLocaleString("en-US")}`, p.cx, p.y + 202 + rows.length * 36 + 8, "900 34px system-ui, sans-serif", "#ffe66d");
  return p;
}

export function clearButtons(view, isLast) {
  const w = 320;
  return [
    {
      id: "next",
      label: isLast ? "★  CLAIM THE STAR" : "▶  NEXT LEVEL",
      primary: true,
      x: view.w / 2 - w / 2,
      y: view.h / 2 + 215 - 78,
      w,
      h: 56,
    },
  ];
}

export function drawGameOver(g, view, state) {
  const p = panel(g, view, Math.min(540, view.w * 0.9), 400);
  drawHeartShape(g, p.cx, p.y + 70, 30, "rgba(255,255,255,0.25)");
  centred(g, "THE LANTERN FADES", p.cx, p.y + 140, "900 46px system-ui, sans-serif", "#ff8fa3");
  centred(
    g,
    `You reached Level ${state.levelIndex + 1} — ${state.levelName}`,
    p.cx,
    p.y + 188,
    "600 21px system-ui, sans-serif",
    "#cdd6ff"
  );
  centred(g, `SCORE  ${state.score.toLocaleString("en-US")}`, p.cx, p.y + 238, "900 38px system-ui, sans-serif", "#ffe66d");
  if (state.isBest) {
    centred(g, "★ New best score! ★", p.cx, p.y + 280, "800 22px system-ui, sans-serif", "#7bf1a8");
  }
  return p;
}

export function overButtons(view) {
  const w = 240;
  const top = view.h / 2 - 200;
  return [
    { id: "retry", label: "↻  TRY AGAIN", primary: true, x: view.w / 2 - w - 10, y: top + 312, w, h: 54 },
    { id: "quit", label: "⌂  TITLE SCREEN", primary: false, x: view.w / 2 + 10, y: top + 312, w, h: 54 },
  ];
}

export function drawVictory(g, view, state, time) {
  const p = panel(g, view, Math.min(600, view.w * 0.92), 450);
  drawStar(g, p.cx, p.y + 78, 44, 18, "#ffd60a", time * 0.8);
  centred(g, "STARLIGHT RESTORED!", p.cx, p.y + 158, "900 46px system-ui, sans-serif", "#ffe66d");
  centred(
    g,
    "All eight realms are lit again. The keeper rests.",
    p.cx,
    p.y + 202,
    "600 21px system-ui, sans-serif",
    "#cdd6ff"
  );
  const rows = [
    ["Final score", state.score.toLocaleString("en-US")],
    ["Total time", formatTime(state.totalElapsed)],
    ["Gems gathered", `${state.totalGems}`],
    ["Hearts remaining", `${state.hearts}`],
  ];
  rows.forEach((row, i) => {
    const y = p.y + 248 + i * 34;
    g.font = "600 21px system-ui, sans-serif";
    g.fillStyle = "#aeb8e8";
    g.textAlign = "left";
    g.textBaseline = "middle";
    g.fillText(row[0], p.cx - 190, y);
    g.fillStyle = "#ffffff";
    g.textAlign = "right";
    g.fillText(row[1], p.cx + 190, y);
  });
  if (state.isBest) {
    centred(g, "★ New best score! ★", p.cx, p.y + 248 + rows.length * 34 + 4, "800 22px system-ui, sans-serif", "#7bf1a8");
  }
  return p;
}

export function victoryButtons(view) {
  const w = 320;
  return [
    {
      id: "again",
      label: "▶  PLAY AGAIN",
      primary: true,
      x: view.w / 2 - w / 2,
      y: view.h / 2 + 225 - 76,
      w,
      h: 56,
    },
  ];
}
