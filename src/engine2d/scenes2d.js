const SKY_MODES = {
  morning: ['#3b82c4', '#7cc4eb', '#dff2fc'],
  noon: ['#2276d2', '#64b8f2', '#d7f0ff'],
  afternoon: ['#d48858', '#f0b87d', '#fae2b8'],
  dusk: ['#3c3568', '#9b4f6e', '#f59e6c'],
  night: ['#060919', '#111b3a', '#21305b'],
  space: ['#02030c', '#0b1026', '#1b2048'],
  redalert: ['#2b080e', '#75141c', '#d9482b'],
};

const hash01 = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function drawMoonAndStars(ctx, w, h, lighting, t) {
  if (lighting !== 'night' && lighting !== 'space' && lighting !== 'dusk') return;
  const count = lighting === 'space' ? 65 : 34;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const sx = hash01(i * 11 + 1) * w;
    const sy = hash01(i * 11 + 2) * h * 0.44;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.2 + i));
    ctx.fillStyle = `rgba(255, 255, 240, ${tw.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, (1 + hash01(i * 11 + 3) * 1.4) * (w / 540), 0, Math.PI * 2);
    ctx.fill();
  }
  const mx = w * 0.8;
  const my = h * 0.16;
  const mr = w * 0.055;
  const glow = ctx.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 3.4);
  glow.addColorStop(0, 'rgba(226, 238, 255, 0.42)');
  glow.addColorStop(1, 'rgba(226, 238, 255, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(mx, my, mr * 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f1f5f9';
  ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawSpotCone(ctx, x, y, spreadW, len, color = 'rgba(253, 230, 138, 0.18)') {
  ctx.save();
  const g = ctx.createLinearGradient(x, y, x, y + len);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - spreadW * 0.12, y);
  ctx.lineTo(x + spreadW * 0.12, y);
  ctx.lineTo(x + spreadW * 0.65, y + len);
  ctx.lineTo(x - spreadW * 0.65, y + len);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSkyline(ctx, w, horizonY, dark, t) {
  ctx.save();
  const cols = ['#16213e', '#1e293b', '#273549', '#0f172a'];
  let bx = -w * 0.04;
  for (let i = 0; i < 11; i++) {
    const bw = w * (0.09 + hash01(i * 19 + 1) * 0.07);
    const bh = w * (0.14 + hash01(i * 19 + 2) * 0.28);
    ctx.fillStyle = dark ? cols[i % cols.length] : '#475569';
    ctx.fillRect(bx, horizonY - bh, bw + 2, bh);
    ctx.strokeStyle = '#0b101d';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, horizonY - bh, bw + 2, bh);
    // Lit windows grid
    const colsN = Math.max(2, Math.floor(bw / (w * 0.028)));
    const rowsN = Math.max(3, Math.floor(bh / (w * 0.036)));
    for (let r = 0; r < rowsN; r++) {
      for (let c = 0; c < colsN; c++) {
        if (hash01(i * 101 + r * 17 + c) > 0.56) {
          const pulse = 0.72 + 0.28 * Math.sin(t * 0.8 + i + r);
          ctx.fillStyle = dark ? `rgba(253, 224, 118, ${pulse.toFixed(2)})` : 'rgba(186, 230, 253, 0.75)';
          ctx.fillRect(bx + 6 + c * (bw - 10) / colsN, horizonY - bh + 8 + r * (bh - 14) / rowsN, w * 0.013, w * 0.017);
        }
      }
    }
    bx += bw * 0.94;
  }
  ctx.restore();
}

export function drawScene2D(ctx, w, h, env = {}, t = 0, variant = 0) {
  const lighting = env.lighting || 'morning';
  const place = env.place || 'plaza';
  const dark = lighting === 'night' || lighting === 'space' || lighting === 'redalert';
  const sky = SKY_MODES[lighting] || SKY_MODES.morning;
  const horizonY = h * 0.50;
  const unit = w / 540;

  // 1. Sky / wall base gradient (overscanned to stay covered during shake & Dutch roll)
  const padX = w * 0.35;
  const padY = h * 0.30;
  ctx.fillStyle = sky[0];
  ctx.fillRect(-padX, -padY, w + padX * 2, h * 0.55 + padY);
  ctx.fillStyle = dark ? '#0b0e18' : '#2f3542';
  ctx.fillRect(-padX, horizonY, w + padX * 2, h - horizonY + padY);

  const grad = ctx.createLinearGradient(0, 0, 0, horizonY);
  grad.addColorStop(0, sky[0]);
  grad.addColorStop(0.65, sky[1]);
  grad.addColorStop(1, sky[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(-padX, 0, w + padX * 2, horizonY + 4);

  const indoorPlaces = new Set(['museum', 'vault', 'prison', 'precinct', 'courtroom', 'diner', 'room', 'school']);
  if (!indoorPlaces.has(place)) {
    drawMoonAndStars(ctx, w, h, lighting, t);
  }

  // 2. Place-specific backdrop + floor
  ctx.save();
  if (place === 'museum') {
    const v = Math.abs(Math.floor(variant)) % 3;
    const wg = ctx.createLinearGradient(0, 0, 0, horizonY);
    wg.addColorStop(0, dark ? '#1a1625' : '#2d2638');
    wg.addColorStop(1, dark ? '#2a2238' : '#4a3d5a');
    ctx.fillStyle = wg;
    ctx.fillRect(-padX, 0, w + padX * 2, horizonY);

    if (v === 0) {
      // Gallery wall with 3 slashed gold frames
      for (let i = 0; i < 3; i++) {
        const fx = w * (0.14 + i * 0.28), fy = h * 0.14, fw = w * 0.19, fh = h * 0.21;
        ctx.fillStyle = '#0f0c14'; ctx.fillRect(fx, fy, fw, fh);
        ctx.strokeStyle = '#d4a72c'; ctx.lineWidth = 6 * unit; ctx.strokeRect(fx, fy, fw, fh);
        ctx.strokeStyle = '#991b1b'; ctx.lineWidth = 2 * unit;
        ctx.beginPath(); ctx.moveTo(fx + 10 * unit, fy + 10 * unit); ctx.lineTo(fx + fw - 10 * unit, fy + fh - 12 * unit); ctx.stroke();
        drawSpotCone(ctx, fx + fw / 2, h * 0.04, fw * 1.4, h * 0.44, 'rgba(254, 243, 199, 0.11)');
      }
    } else if (v === 1) {
      // Display pedestal gallery wing
      for (const px of [w * 0.24, w * 0.76]) {
        ctx.fillStyle = '#3b334f';
        ctx.fillRect(px - 28 * unit, horizonY - 82 * unit, 56 * unit, 82 * unit);
        ctx.strokeStyle = '#93c5fd'; ctx.lineWidth = 2 * unit;
        ctx.strokeRect(px - 24 * unit, horizonY - 128 * unit, 48 * unit, 46 * unit);
        drawSpotCone(ctx, px, h * 0.06, 95 * unit, h * 0.44, 'rgba(186, 230, 253, 0.13)');
      }
      ctx.fillStyle = '#181424';
      ctx.fillRect(w * 0.43, horizonY - 138 * unit, w * 0.14, 138 * unit);
      ctx.strokeStyle = '#475569'; ctx.lineWidth = 3 * unit;
      ctx.strokeRect(w * 0.43, horizonY - 138 * unit, w * 0.14, 138 * unit);
    } else {
      // Tall marble column hall & security archway
      for (const cx of [w * 0.15, w * 0.85]) {
        ctx.fillStyle = '#423957';
        ctx.fillRect(cx - 20 * unit, h * 0.04, 40 * unit, horizonY - h * 0.04);
      }
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(w * 0.44, h * 0.13, w * 0.12, 22 * unit);
      ctx.fillStyle = '#fca5a5';
      ctx.font = `700 ${Math.round(11 * unit)}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.fillText('EXIT', w * 0.5, h * 0.145);
      drawSpotCone(ctx, w * 0.5, h * 0.16, w * 0.38, h * 0.34, 'rgba(239, 68, 68, 0.09)');
    }

    const fg = ctx.createLinearGradient(0, horizonY, 0, h);
    fg.addColorStop(0, '#33293f'); fg.addColorStop(1, '#15101c');
    ctx.fillStyle = fg; ctx.fillRect(-padX, horizonY, w + padX * 2, h - horizonY + padY);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 2 * unit;
    for (let i = -4; i <= 4; i++) {
      ctx.beginPath(); ctx.moveTo(w * 0.5 + i * w * 0.1, horizonY); ctx.lineTo(w * 0.5 + i * w * 0.34, h); ctx.stroke();
    }
    ctx.strokeStyle = '#b91c1c'; ctx.lineWidth = 4.5 * unit;
    ctx.beginPath();
    ctx.moveTo(-padX, horizonY + 12 * unit);
    ctx.quadraticCurveTo(w * 0.28, horizonY + 32 * unit, w * 0.5, horizonY + 12 * unit);
    ctx.quadraticCurveTo(w * 0.72, horizonY + 32 * unit, w + padX, horizonY + 12 * unit);
    ctx.stroke();
  } else if (place === 'vault') {
    // Vault, Prison, Precinct, Outdoor use overscan floor and subtle shot parallax shift
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-padX, 0, w + padX * 2, horizonY);
    const shift = ((variant % 3) - 1) * 32 * unit;
    if (variant % 3 !== 2) {
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2 * unit;
      for (let x = -48 * unit; x < w + 64 * unit; x += 48 * unit) {
        for (let y = h * 0.1; y < horizonY - 12 * unit; y += 34 * unit) {
          ctx.strokeRect(x + shift * 0.4, y, 42 * unit, 28 * unit);
        }
      }
      const vx = w * 0.24 + shift * 0.35, vy = h * 0.28, vr = w * 0.17;
      ctx.fillStyle = '#475569';
      ctx.beginPath(); ctx.arc(vx, vy, vr, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 6 * unit; ctx.stroke();
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 4 * unit;
      ctx.beginPath(); ctx.arc(vx, vy, vr * 0.72, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + Math.sin(t * 0.5) * 0.06;
        ctx.beginPath(); ctx.moveTo(vx, vy);
        ctx.lineTo(vx + Math.cos(a) * vr * 0.65, vy + Math.sin(a) * vr * 0.65); ctx.stroke();
      }
    } else {
      // Exposed brick / tunnel break-in alcove inside vault
      ctx.fillStyle = '#1e293b'; ctx.fillRect(w * 0.22, h * 0.14, w * 0.56, horizonY - h * 0.14);
      ctx.fillStyle = '#050811'; ctx.beginPath(); ctx.arc(w * 0.5, horizonY - 30 * unit, 68 * unit, 0, Math.PI * 2); ctx.fill();
    }
    const alarmA = 0.08 + 0.14 * Math.max(0, Math.sin(t * 5));
    drawSpotCone(ctx, w * 0.5 + shift * 0.4, h * 0.03, w * 0.65, h * 0.65, `rgba(239, 68, 68, ${alarmA.toFixed(2)})`);
    ctx.fillStyle = '#182032';
    ctx.fillRect(-padX, horizonY, w + padX * 2, h - horizonY + padY);
  } else if (place === 'prison') {
    const shift = ((variant % 3) - 1) * 24 * unit;
    ctx.fillStyle = '#1b2029';
    ctx.fillRect(-padX, 0, w + padX * 2, horizonY);
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#0b0e14';
    ctx.lineWidth = 2 * unit;
    for (let x = -w * 0.1; x < w + w * 0.1; x += w * 0.095) {
      ctx.fillRect(x + shift, h * 0.04, 8 * unit, horizonY - h * 0.04);
      ctx.strokeRect(x + shift, h * 0.04, 8 * unit, horizonY - h * 0.04);
    }
    ctx.fillRect(-padX, h * 0.24, w + padX * 2, 12 * unit);
    const beamX = w * 0.5 + Math.sin(t * 0.9) * w * 0.35;
    drawSpotCone(ctx, beamX, h * 0.05, w * 0.3, h * 0.62, 'rgba(226, 242, 255, 0.18)');
    ctx.fillStyle = '#111622';
    ctx.fillRect(-padX, horizonY, w + padX * 2, h - horizonY + padY);
  } else if (place === 'precinct' || place === 'courtroom' || place === 'room' || place === 'diner' || place === 'school') {
    const shift = ((variant % 3) - 1) * 28 * unit;
    const wallColor = place === 'courtroom' ? '#3f281b' : place === 'diner' ? '#1e3545' : place === 'room' ? '#1f293b' : '#263042';
    ctx.fillStyle = wallColor;
    ctx.fillRect(-padX, 0, w + padX * 2, horizonY);
    ctx.fillStyle = place === 'precinct' ? '#6b4f34' : place === 'courtroom' ? '#5c3c24' : '#0f172a';
    ctx.fillRect(w * 0.14 + shift, h * 0.13, w * 0.72, h * 0.26);
    ctx.strokeStyle = '#111827'; ctx.lineWidth = 5 * unit;
    ctx.strokeRect(w * 0.14 + shift, h * 0.13, w * 0.72, h * 0.26);
    if (place === 'precinct') {
      const pins = [[0.24, 0.2], [0.46, 0.31], [0.68, 0.19], [0.76, 0.31]];
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2.2 * unit;
      ctx.beginPath();
      pins.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(w * px + shift, h * py) : ctx.lineTo(w * px + shift, h * py)));
      ctx.stroke();
      for (const [px, py] of pins) {
        ctx.fillStyle = '#f8fafc'; ctx.fillRect(w * px + shift - 16 * unit, h * py - 12 * unit, 32 * unit, 24 * unit);
        ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(w * px + shift, h * py - 10 * unit, 3.5 * unit, 0, Math.PI * 2); ctx.fill();
      }
    }
    drawSpotCone(ctx, w * 0.5, h * 0.04, w * 0.55, h * 0.58, 'rgba(254, 240, 199, 0.11)');
    ctx.fillStyle = place === 'diner' ? '#1e293b' : place === 'courtroom' ? '#2c1d13' : '#18202c';
    ctx.fillRect(-padX, horizonY, w + padX * 2, h - horizonY + padY);
    if (place === 'diner') {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      for (let row = 0; row < 5; row++) {
        for (let col = row % 2; col < 10; col += 2) {
          ctx.fillRect(col * w * 0.1, horizonY + row * 48 * unit, w * 0.1, 24 * unit);
        }
      }
    }
  } else if (place === 'cabin' || place === 'park') {
    const shift = ((variant % 3) - 1) * 26 * unit;
    ctx.fillStyle = dark ? '#0d1e1c' : '#2d5a42';
    for (let i = -1; i < 9; i++) {
      const tx = w * (0.06 + i * 0.13) + shift;
      const th = h * (0.14 + (Math.abs(i) % 3) * 0.04);
      ctx.beginPath();
      ctx.moveTo(tx, horizonY - th);
      ctx.lineTo(tx - w * 0.08, horizonY);
      ctx.lineTo(tx + w * 0.08, horizonY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = place === 'cabin' ? '#2b1f18' : (dark ? '#17281e' : '#3d7042');
    ctx.fillRect(-padX, horizonY, w + padX * 2, h - horizonY + padY);
  } else {
    const shift = ((variant % 3) - 1) * 30 * unit;
    ctx.save(); ctx.translate(shift * 0.5, 0);
    drawSkyline(ctx, w, horizonY, dark || place === 'alley', t);
    ctx.restore();
    const groundG = ctx.createLinearGradient(0, horizonY, 0, h);
    groundG.addColorStop(0, dark || place === 'alley' ? '#1e2436' : '#57606f');
    groundG.addColorStop(1, dark || place === 'alley' ? '#0b0e18' : '#2f3542');
    ctx.fillStyle = groundG;
    ctx.fillRect(-padX, horizonY, w + padX * 2, h - horizonY + padY);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
    ctx.lineWidth = 3 * unit;
    ctx.setLineDash([16 * unit, 14 * unit]);
    ctx.beginPath(); ctx.moveTo(w * 0.5, horizonY + 12 * unit); ctx.lineTo(w * 0.5, h); ctx.stroke();
    ctx.setLineDash([]);
    for (const lx of [w * 0.16, w * 0.84]) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(lx - 3 * unit, horizonY - h * 0.24, 6 * unit, h * 0.24);
      drawSpotCone(ctx, lx, horizonY - h * 0.24, w * 0.26, h * 0.42, 'rgba(253, 224, 130, 0.16)');
    }
  }

  // Horizon atmospheric separator & rain / dust motes
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 3 * unit;
  ctx.beginPath(); ctx.moveTo(0, horizonY); ctx.lineTo(w, horizonY); ctx.stroke();

  if (dark || place === 'alley') {
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.16)';
    ctx.lineWidth = 1.2 * unit;
    for (let i = 0; i < 24; i++) {
      const rx = ((hash01(i * 7 + 1) * w + t * 90) % (w + 40)) - 20;
      const ry = ((hash01(i * 7 + 2) * h + t * 540) % (h + 40)) - 20;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 4 * unit, ry + 18 * unit);
      ctx.stroke();
    }
  }
  ctx.restore();
}
