// Generates compact 2.5D depth maps for real-life archival photos using
// HuggingFace Depth Anything V2 (small) on CPU when available, with a
// deterministic geometric radial/horizon depth fallback when offline.

let depthPipelinePromise = null;
let transformersMissing = false;

async function getDepthEstimator() {
  if (transformersMissing) return null;
  if (!depthPipelinePromise) {
    depthPipelinePromise = (async () => {
      try {
        const { pipeline, RawImage } = await import('@huggingface/transformers');
        const est = await pipeline('depth-estimation', 'onnx-community/depth-anything-v2-small', {
          device: 'cpu',
          dtype: 'q8',
        });
        return { est, RawImage };
      } catch (err) {
        transformersMissing = true;
        console.warn(`[depth] Depth Anything V2 unavailable (${err?.message || 'offline'}); using geometric depth fallback`);
        return null;
      }
    })();
  }
  return depthPipelinePromise;
}

export function buildFallbackDepthGrid(w = 32, h = 32) {
  const bytes = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const ny = y / Math.max(1, h - 1);
    for (let x = 0; x < w; x++) {
      const nx = x / Math.max(1, w - 1) - 0.5;
      // Foreground lower-center subject pops closer than upper/edge backdrop
      const radial = Math.max(0, 1 - Math.hypot(nx * 1.45, (ny - 0.56) * 1.35));
      const floor = ny * 0.48;
      const val = Math.max(0, Math.min(255, Math.round((radial * 0.58 + floor * 0.42) * 255)));
      bytes[y * w + x] = val;
    }
  }
  return { w, h, data: Buffer.from(bytes).toString('base64'), mode: 'geometric' };
}

function downsampleDepth(srcData, srcW, srcH, dstW = 48, dstH = 48) {
  const out = new Uint8Array(dstW * dstH);
  for (let y = 0; y < dstH; y++) {
    const sy = Math.min(srcH - 1, Math.floor((y / dstH) * srcH));
    for (let x = 0; x < dstW; x++) {
      const sx = Math.min(srcW - 1, Math.floor((x / dstW) * srcW));
      out[y * dstW + x] = srcData[sy * srcW + sx];
    }
  }
  return { w: dstW, h: dstH, data: Buffer.from(out).toString('base64'), mode: 'depth-anything-v2' };
}

export async function attachDepthMapsToPhotos(realPhotos = {}, { allowModel = true } = {}) {
  const entries = Object.entries(realPhotos || {});
  if (!entries.length) return realPhotos;

  const runner = allowModel ? await getDepthEstimator() : null;
  for (const [, meta] of entries) {
    if (!meta?.dataUrl || meta.depthGrid) continue;
    if (!runner) {
      meta.depthGrid = buildFallbackDepthGrid(48, 48);
      continue;
    }
    try {
      const idx = meta.dataUrl.indexOf(',');
      const b64 = idx >= 0 ? meta.dataUrl.slice(idx + 1) : '';
      const rawBuf = Buffer.from(b64, 'base64');
      const blob = new Blob([rawBuf]);
      const img = await runner.RawImage.fromBlob(blob);
      const out = await runner.est(img);
      const depthImg = out?.depth;
      if (depthImg?.data && depthImg.width && depthImg.height) {
        meta.depthGrid = downsampleDepth(depthImg.data, depthImg.width, depthImg.height, 48, 48);
      } else {
        meta.depthGrid = buildFallbackDepthGrid(48, 48);
      }
    } catch (err) {
      console.warn(`[depth] depth pass failed for "${meta.caption || 'photo'}": ${err?.message || err}`);
      meta.depthGrid = buildFallbackDepthGrid(48, 48);
    }
  }
  return realPhotos;
}
