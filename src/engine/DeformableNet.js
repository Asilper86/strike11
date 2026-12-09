/**
 * Red 3D deformable de alta densidad basada en simulación física masa-muelle
 */
export class DeformableNet {
  constructor(goalW, goalH, goalZ, depth) {
    this.gw = goalW;
    this.gh = goalH;
    this.gz = goalZ;
    this.depth = depth;
    this.energy = 0;
    this.reset();
  }

  reset() {
    const hw = this.gw * 0.5;
    const bz = this.gz + this.depth;
    this.nodes = [];
    this.springs = [];
    this.energy = 0;

    const makeGrid = (cols, rows, posFn, pinFn) => {
      const grid = [];
      for (let r = 0; r <= rows; r++) {
        const rowArr = [];
        for (let c = 0; c <= cols; c++) {
          const p = posFn(c / cols, r / rows);
          const node = {
            x: p.x, y: p.y, z: p.z,
            ox: p.x, oy: p.y, oz: p.z,
            vx: 0, vy: 0, vz: 0,
            pin: pinFn(c, r, cols, rows)
          };
          this.nodes.push(node);
          rowArr.push(node);
        }
        grid.push(rowArr);
      }
      for (let r = 0; r <= rows; r++) {
        for (let c = 0; c <= cols; c++) {
          if (c < cols) this.addSpring(grid[r][c], grid[r][c + 1]);
          if (r < rows) this.addSpring(grid[r][c], grid[r + 1][c]);
        }
      }
      return grid;
    };

    this.backGrid = makeGrid(
      18, 8,
      (u, v) => ({ x: -hw + u * this.gw, y: v * this.gh * 0.94, z: bz }),
      (c, r, cols, rows) => r === 0 || r === rows || c === 0 || c === cols
    );
    this.roofGrid = makeGrid(
      18, 5,
      (u, v) => ({ x: -hw + u * this.gw, y: this.gh * (1 - 0.06 * v), z: this.gz + v * this.depth }),
      (c, r, cols, rows) => r === 0 || r === rows || c === 0 || c === cols
    );
    this.leftGrid = makeGrid(
      5, 8,
      (u, v) => ({ x: -hw, y: v * this.gh * (1 - 0.06 * u), z: this.gz + u * this.depth }),
      (c, r, cols, rows) => c === 0 || c === cols || r === 0 || r === rows
    );
    this.rightGrid = makeGrid(
      5, 8,
      (u, v) => ({ x: hw, y: v * this.gh * (1 - 0.06 * u), z: this.gz + u * this.depth }),
      (c, r, cols, rows) => c === 0 || c === cols || r === 0 || r === rows
    );
  }

  addSpring(a, b) {
    const rest = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    this.springs.push({ a, b, rest });
  }

  applyBallImpact(ball) {
    const radius = 1.25;
    let hit = false;
    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      if (n.pin) continue;
      const dx = n.x - ball.x;
      const dy = n.y - ball.y;
      const dz = n.z - ball.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < radius) {
        const factor = 1 - dist / radius;
        n.vx += ball.vx * 0.45 * factor;
        n.vy += ball.vy * 0.38 * factor;
        n.vz += ball.vz * 0.54 * factor;
        hit = true;
      }
    }
    if (hit) this.energy = Math.min(1, this.energy + 0.65);
    return hit;
  }

  update(dt) {
    const k = 136;
    const restore = 26;
    const damp = Math.pow(0.055, dt);
    if (this.energy > 0) this.energy = Math.max(0, this.energy - dt * 1.15);

    for (let i = 0; i < this.springs.length; i++) {
      const sp = this.springs[i];
      const dx = sp.b.x - sp.a.x;
      const dy = sp.b.y - sp.a.y;
      const dz = sp.b.z - sp.a.z;
      const dist = Math.hypot(dx, dy, dz) || 0.0001;
      const force = (dist - sp.rest) * k;
      const fx = (dx / dist) * force * dt;
      const fy = (dy / dist) * force * dt;
      const fz = (dz / dist) * force * dt;
      if (!sp.a.pin) { sp.a.vx += fx; sp.a.vy += fy; sp.a.vz += fz; }
      if (!sp.b.pin) { sp.b.vx -= fx; sp.b.vy -= fy; sp.b.vz -= fz; }
    }

    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      if (n.pin) continue;
      n.vx += (n.ox - n.x) * restore * dt;
      n.vy += (n.oy - n.y) * restore * dt;
      n.vz += (n.oz - n.z) * restore * dt;
      n.vx *= damp;
      n.vy *= damp;
      n.vz *= damp;
      n.x += n.vx * dt;
      n.y += n.vy * dt;
      n.z += n.vz * dt;
    }
  }

  draw(ctx, projectFn, tint = 'rgba(241, 248, 255, 0.42)') {
    ctx.save();
    const boost = this.energy * 0.24;

    const drawGrid = (grid, strokeStyle, width = 1.05, shadowStyle = null) => {
      const rows = grid.length;
      const cols = grid[0].length;
      if (shadowStyle) {
        ctx.strokeStyle = shadowStyle;
        ctx.lineWidth = width + 0.9;
        ctx.beginPath();
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const p = projectFn(grid[r][c].x, grid[r][c].y, grid[r][c].z);
            if (c === 0) ctx.moveTo(p.x, p.y + 0.8);
            else ctx.lineTo(p.x, p.y + 0.8);
          }
        }
        ctx.stroke();
      }

      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const p = projectFn(grid[r][c].x, grid[r][c].y, grid[r][c].z);
          if (c === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
      }
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const p = projectFn(grid[r][c].x, grid[r][c].y, grid[r][c].z);
          if (r === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
      }
      ctx.stroke();
    };

    // Subtle interior depth scrim so white net strands pop sharply against stadium stands
    const backAlpha = Math.min(0.88, 0.38 + boost).toFixed(2);
    const roofAlpha = Math.min(0.92, 0.44 + boost).toFixed(2);
    drawGrid(this.backGrid, `rgba(228, 240, 255, ${backAlpha})`, 1.05, 'rgba(3, 8, 18, 0.34)');
    drawGrid(this.roofGrid, `rgba(242, 248, 255, ${roofAlpha})`, 1.0);
    drawGrid(this.leftGrid, tint, 1.15);
    drawGrid(this.rightGrid, tint, 1.15);

    // Reinforced ground anchor cord along back floor of the net
    const lastRow = this.backGrid[0];
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let c = 0; c < lastRow.length; c++) {
      const p = projectFn(lastRow[c].x, lastRow[c].y, lastRow[c].z);
      if (c === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.restore();
  }
}
