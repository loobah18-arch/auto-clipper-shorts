const INK = '#120f18';

export const FLOOR_PROPS_2D = new Set([
  'tile', 'chest', 'clock', 'cage', 'mansion', 'shack', 'tower_block',
  'car', 'police_car', 'vault_door', 'caution_tape', 'spotlight', 'cctv',
  'tv', 'balloon', 'portal', 'money_stack', 'robot', 'rocket', 'arcade',
]);

export function drawProp2D(ctx, name, { x, y, scale = 1, rot = 0, facing = 1, t = 0 }) {
  const lw = Math.max(1.8, 2.8 * scale);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);
  ctx.lineWidth = lw / scale;
  ctx.strokeStyle = INK;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (name) {
    case 'flashlight': {
      // Cast volumetric beam cone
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
      ctx.fillStyle = isMoney ? '#16a34a' : '#78350f';
      ctx.beginPath(); ctx.roundRect(-20, -14, 40, 28, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = isMoney ? '#dcfce7' : '#d4a72c';
      ctx.fillRect(-4, -14, 8, 28);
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
    case 'police_car': {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.roundRect(-55, -24, 110, 36, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-18, -22, 36, 32);
      // Red/Blue siren glow
      const redOn = Math.sin(t * 14) > 0;
      ctx.fillStyle = redOn ? '#ef4444' : '#3b82f6';
      ctx.beginPath(); ctx.arc(-6, -30, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = redOn ? '#3b82f6' : '#ef4444';
      ctx.beginPath(); ctx.arc(6, -30, 7, 0, Math.PI * 2); ctx.fill();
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
    case 'cctv': {
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath(); ctx.roundRect(-18, -10, 32, 18, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = Math.sin(t * 6) > 0 ? '#ef4444' : '#7f1d1d';
      ctx.beginPath(); ctx.arc(8, -2, 3.5, 0, Math.PI * 2); ctx.fill();
      break;
    }
    default: {
      // Clean amber crime clue token for generic props
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath(); ctx.roundRect(-16, -16, 32, 32, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 1);
    }
  }
  ctx.restore();
}
