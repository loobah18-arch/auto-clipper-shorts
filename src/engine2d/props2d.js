const INK = '#120f18';

export const FLOOR_PROPS_2D = new Set([
  'tile', 'chest', 'clock', 'cage', 'mansion', 'shack', 'tower_block',
  'car', 'police_car', 'vault_door', 'caution_tape', 'spotlight', 'cctv',
  'tv', 'balloon', 'portal', 'money_stack', 'robot', 'rocket', 'arcade',
  'rope', 'glass', 'painting', 'alarm', 'drill', 'raft',
]);

// Resolves unknown or AI-invented prop keys cleanly onto concrete illustrated objects.
export function resolvePropName2D(name = '', line = '') {
  const n = String(name).toLowerCase();
  const l = String(line).toLowerCase();
  const known = [
    'flashlight', 'walkie_talkie', 'phone', 'handcuffs', 'vault_door', 'clock',
    'stopwatch', 'diamond', 'evidence_file', 'briefcase', 'money_stack', 'key',
    'magnifying_glass', 'police_car', 'car', 'caution_tape', 'cctv', 'badge',
    'watch', 'rope', 'painting', 'spoon', 'note', 'glass', 'parachute', 'plane',
    'raft', 'alarm', 'lock', 'uniform', 'dna', 'sandwich', 'drill',
  ];
  if (known.includes(n)) return n;
  if (/badge|shield/.test(n) || /badge/.test(l)) return 'badge';
  if (/watch/.test(n) || /watch/.test(l)) return 'watch';
  if (/glass|crystal|shard|pigment/.test(n) || /broken glass|pigment|glass/.test(l)) return 'glass';
  if (/rope|cord|tie/.test(n) || /rope|bound|tied/.test(l)) return 'rope';
  if (/paint|canvas|frame|art/.test(n) || /painting|canvas|art/.test(l)) return 'painting';
  if (/uniform|coat|cloth|sleeve/.test(n) || /uniform|torn piece/.test(l)) return 'uniform';
  if (/spoon|tool/.test(n)) return 'spoon';
  if (/note|cipher|letter|poem/.test(n)) return 'note';
  if (/radio|walkie/.test(n)) return 'walkie_talkie';
  return 'evidence_file';
}

export function drawProp2D(ctx, rawName, { x, y, scale = 1, rot = 0, facing = 1, t = 0, stageW = 540, stageH = 960, line = '' }) {
  const name = resolvePropName2D(rawName, line);
  const lw = Math.max(1.8, 2.8 * scale);
  ctx.save();

  if (name === 'cctv') {
    const mountX = stageW * 0.86;
    const mountY = stageH * 0.27;
    ctx.translate(mountX, mountY);
    ctx.scale(scale, scale);
    ctx.lineWidth = lw / scale;
    ctx.strokeStyle = INK;
    const sweep = 0.25 + Math.sin(t * 2.1) * 0.18;
    ctx.save();
    ctx.rotate(sweep);
    const cg = ctx.createLinearGradient(0, 0, -240, 220);
    cg.addColorStop(0, 'rgba(239, 68, 68, 0.34)');
    cg.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(-14, 4);
    ctx.lineTo(-240, 140);
    ctx.lineTo(-180, 250);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#334155';
    ctx.fillRect(6, -6, 26, 8); ctx.strokeRect(6, -6, 26, 8);
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath(); ctx.roundRect(-24, -10, 34, 18, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = Math.sin(t * 6) > 0 ? '#ef4444' : '#7f1d1d';
    ctx.beginPath(); ctx.arc(-15, -1, 3.8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return;
  }

  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);
  ctx.lineWidth = lw / scale;
  ctx.strokeStyle = INK;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (name) {
    case 'flashlight': {
      ctx.save();
      const bx = facing * 14;
      const g = ctx.createLinearGradient(bx, 0, bx + facing * 240, 0);
      g.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
      g.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(bx, -7);
      ctx.lineTo(bx + facing * 240, -68);
      ctx.lineTo(bx + facing * 240, 68);
      ctx.lineTo(bx, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#334155';
      ctx.beginPath(); ctx.roundRect(-14, -7, 26, 14, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.roundRect(facing > 0 ? 10 : -20, -9, 10, 18, 3); ctx.fill(); ctx.stroke();
      break;
    }
    case 'walkie_talkie': {
      ctx.fillStyle = '#1e293b';
      ctx.beginPath(); ctx.roundRect(-11, -14, 22, 34, 4); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(6, -14); ctx.lineTo(6, -32); ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-7, -8, 14, 10);
      ctx.fillStyle = Math.sin(t * 9) > 0 ? '#22c55e' : '#14532d';
      ctx.beginPath(); ctx.arc(-4, -11, 2.5, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'badge': {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(14, -12);
      ctx.lineTo(12, 8);
      ctx.lineTo(0, 18);
      ctx.lineTo(-12, 8);
      ctx.lineTo(-14, -12);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#b45309';
      ctx.beginPath(); ctx.arc(0, -1, 5, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'watch': {
      ctx.fillStyle = '#475569';
      ctx.fillRect(-5, -20, 10, 40); ctx.strokeRect(-5, -20, 10, 40);
      ctx.fillStyle = '#fef08a';
      ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -7); ctx.moveTo(0, 0); ctx.lineTo(5, 3); ctx.stroke();
      break;
    }
    case 'glass': {
      ctx.fillStyle = 'rgba(147, 197, 253, 0.8)';
      for (const [dx, dy, s] of [[-12, 2, 1], [4, -4, 0.9], [14, 4, 0.7]]) {
        ctx.beginPath();
        ctx.moveTo(dx, dy - 12 * s);
        ctx.lineTo(dx + 10 * s, dy + 6 * s);
        ctx.lineTo(dx - 8 * s, dy + 8 * s);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
      break;
    }
    case 'rope': {
      ctx.strokeStyle = '#b45309'; ctx.lineWidth = 5;
      for (const dy of [-5, 0, 5]) {
        ctx.beginPath(); ctx.ellipse(0, dy, 18, 6, 0, 0, Math.PI * 2); ctx.stroke();
      }
      break;
    }
    case 'uniform': {
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.moveTo(-16, -12); ctx.lineTo(14, -14); ctx.lineTo(18, 8); ctx.lineTo(2, 16); ctx.lineTo(-14, 12);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#facc15'; ctx.fillRect(-10, -4, 18, 5);
      break;
    }
    case 'painting': {
      ctx.fillStyle = '#d4a72c';
      ctx.fillRect(-20, -24, 40, 48); ctx.strokeRect(-20, -24, 40, 48);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-14, -18, 28, 36);
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(-12, -16); ctx.lineTo(12, 16); ctx.stroke();
      break;
    }
    case 'spoon': {
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath(); ctx.ellipse(10, -4, 9, 6, -0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 4; ctx.strokeStyle = '#cbd5e1';
      ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(-18, 12); ctx.stroke();
      break;
    }
    case 'note': {
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(-14, -18, 28, 36); ctx.strokeRect(-14, -18, 28, 36);
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-9, -8); ctx.lineTo(9, -8); ctx.moveTo(-9, 0); ctx.lineTo(6, 0); ctx.moveTo(-9, 8); ctx.lineTo(9, 8); ctx.stroke();
      break;
    }
    case 'phone': {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.roundRect(-10, -18, 20, 34, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-7, -14, 14, 24);
      break;
    }
    case 'handcuffs': {
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(-13, 0, 9, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(13, 0, 9, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(4, 0); ctx.stroke();
      break;
    }
    case 'vault_door': {
      ctx.fillStyle = '#475569';
      ctx.beginPath(); ctx.arc(0, -12, 34, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(0, -12, 22, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + t * 0.4;
        ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(Math.cos(a) * 20, -12 + Math.sin(a) * 20); ctx.stroke();
      }
      break;
    }
    case 'clock':
    case 'stopwatch': {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -11); ctx.moveTo(0, 0); ctx.lineTo(9, 4); ctx.stroke();
      break;
    }
    case 'diamond': {
      const pulse = 0.8 + 0.2 * Math.sin(t * 6);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(-16, -6); ctx.lineTo(0, -18); ctx.lineTo(16, -6); ctx.lineTo(0, 20); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = `rgba(224, 242, 254, ${pulse.toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(-7, -6); ctx.lineTo(0, -14); ctx.lineTo(7, -6); ctx.lineTo(0, 12); ctx.closePath();
      ctx.fill();
      break;
    }
    case 'evidence_file': {
      ctx.fillStyle = '#d97706';
      ctx.beginPath(); ctx.roundRect(-16, -20, 32, 40, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-10, -12, 20, 4);
      ctx.fillRect(-10, -4, 16, 4);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-10, 6, 18, 8);
      break;
    }
    case 'briefcase':
    case 'money_stack': {
      const isMoney = name === 'money_stack';
      // Ground shadow under stack
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(0, 15, 22, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = isMoney ? '#16a34a' : '#78350f';
      ctx.beginPath(); ctx.roundRect(-20, -12, 40, 26, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = isMoney ? '#dcfce7' : '#d4a72c';
      ctx.fillRect(-4, -12, 8, 26);
      break;
    }
    case 'key': {
      ctx.fillStyle = '#facc15';
      ctx.beginPath(); ctx.arc(-10, 0, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillRect(-1, -3, 24, 6); ctx.strokeRect(-1, -3, 24, 6);
      ctx.fillRect(15, 3, 5, 7);
      break;
    }
    case 'magnifying_glass': {
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(6, 6); ctx.lineTo(20, 20); ctx.stroke();
      ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
      ctx.beginPath(); ctx.arc(-2, -2, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      break;
    }
    case 'police_car':
    case 'car': {
      ctx.fillStyle = name === 'police_car' ? '#0f172a' : '#dc2626';
      ctx.beginPath(); ctx.roundRect(-55, -24, 110, 36, 10); ctx.fill(); ctx.stroke();
      if (name === 'police_car') {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-18, -22, 36, 32);
        const redOn = Math.sin(t * 14) > 0;
        ctx.fillStyle = redOn ? '#ef4444' : '#3b82f6';
        ctx.beginPath(); ctx.arc(-6, -30, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = redOn ? '#3b82f6' : '#ef4444';
        ctx.beginPath(); ctx.arc(6, -30, 7, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#1e293b';
      ctx.beginPath(); ctx.arc(-32, 14, 12, 0, Math.PI * 2); ctx.arc(32, 14, 12, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'caution_tape': {
      ctx.save();
      ctx.rotate(-0.14);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-260, -14, 520, 28);
      ctx.strokeRect(-260, -14, 520, 28);
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('CRIME SCENE  •  DO NOT CROSS  •  POLICE LINE', 0, 0);
      ctx.restore();
      break;
    }
    default: {
      ctx.fillStyle = '#d97706';
      ctx.beginPath(); ctx.roundRect(-14, -18, 28, 36, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-8, -10, 16, 4);
      ctx.fillRect(-8, -2, 12, 4);
    }
  }
  ctx.restore();
}
