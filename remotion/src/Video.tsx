import React, { useEffect, useState } from 'react';
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { Scene, shotAt, captionAt } from './Scene';
import meta from './meta.json';

export const Video: React.FC = () => {
  const [payload, setPayload] = useState<any>(null);
  const [handle] = useState(() => delayRender('load payload and caption font'));
  useEffect(() => {
    (async () => {
      try {
        const fontP = new FontFace('Anton', `url(${staticFile('fonts/Anton-Regular.ttf')})`).load()
          .then((f) => { document.fonts.add(f); })
          .catch(() => undefined);
        const resP = fetch(staticFile('payload.json')).then((r) => r.json());
        const [data] = await Promise.all([resP, fontP]);
        setPayload(data);
      } catch (e) {
        // eslint-disable-next-line no-console
        console.error('payload load failed', e);
      }
      continueRender(handle);
    })();
  }, [handle]);

  const frame = useCurrentFrame();
  if (!payload) return <AbsoluteFill style={{ backgroundColor: '#10141c' }} />;
  const t = frame / meta.fps;
  const shot = shotAt(payload.timeline, t);
  const cap = captionAt(shot, t);
  let words: { text: string; active: boolean; pop: number }[] = [];
  if (cap) {
    let active = 0;
    for (let i = 0; i < cap.words.length; i++) if (t >= cap.words[i].start) active = i;
    words = cap.words.map((w: any, i: number) => ({
      text: w.text.toUpperCase(),
      active: i === active,
      pop: i === active ? 1 + 0.16 * Math.exp(-Math.max(0, t - w.start) * 18) : 1,
    }));
  }
  const size = Math.round(meta.height * 0.052);

  return (
    <AbsoluteFill style={{ backgroundColor: '#10141c' }}>
      <ThreeCanvas
        width={meta.width}
        height={meta.height}
        dpr={1}
        gl={{ antialias: false, preserveDrawingBuffer: true }}
        camera={{ fov: 40, position: [0, 2, 6], near: 0.08, far: 400 }}
        shadows
      >
        <Scene t={t} frame={frame} payload={payload} />
      </ThreeCanvas>
      {words.length > 0 && (
        <div
          style={{
            position: 'absolute', left: 0, right: 0, top: '74%', textAlign: 'center',
            fontFamily: 'Anton, Impact, sans-serif', fontSize: size, lineHeight: 1.08,
            maxWidth: '86%', marginLeft: 'auto', marginRight: 'auto',
          }}
        >
          {words.map((w, i) => (
            <span
              key={i}
              style={{
                display: 'inline-block',
                marginRight: i < words.length - 1 ? size * 0.26 : 0,
                color: w.active ? '#ffd21f' : '#ffffff',
                transform: w.pop !== 1 ? `scale(${w.pop})` : undefined,
                WebkitTextStroke: `${size * 0.17}px #120d08`,
                paintOrder: 'stroke fill',
                textShadow: `0 ${size * 0.05}px ${size * 0.22}px rgba(0,0,0,0.5)`,
              }}
            >
              {w.text}
            </span>
          ))}
        </div>
      )}
    </AbsoluteFill>
  );
};
