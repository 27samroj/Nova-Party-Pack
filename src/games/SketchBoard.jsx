import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react';

// Paper-white sketch canvas shared by the phone controller and the host screen.
// It redraws from server strokes incrementally and exposes helpers so the artist's
// phone can paint its own stroke instantly while the server catches up.
export const SKETCH_BG = '#FFFDF7';

function paintStroke(ctx, stroke, fromIndex, w, h) {
  const pts = stroke?.points;
  if (!Array.isArray(pts) || pts.length === 0) return;
  if (fromIndex > 0 && pts.length <= fromIndex) return;
  const lw = Math.max(1.25, ((Number(stroke.width) || 8) * w) / 900);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineWidth = lw;
  if (fromIndex <= 0) {
    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(pts[0][0] * w, pts[0][1] * h, lw / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(pts[0][0] * w, pts[0][1] * h);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0] * w, pts[i][1] * h);
    ctx.stroke();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(pts[fromIndex - 1][0] * w, pts[fromIndex - 1][1] * h);
  for (let i = fromIndex; i < pts.length; i += 1) ctx.lineTo(pts[i][0] * w, pts[i][1] * h);
  ctx.stroke();
}

const SketchBoard = forwardRef(function SketchBoard(
  { strokes, roundKey = '', interactive = false, className = '', label = 'Drawing canvas', onPointerDown, onPointerMove, onPointerUp, onPointerCancel },
  ref
) {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1 });
  const countsRef = useRef(new Map());
  const keyRef = useRef('');
  const strokesRef = useRef(strokes || []);
  strokesRef.current = strokes || [];

  const redrawAll = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { w, h, dpr } = sizeRef.current;
    if (!w || !h) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = SKETCH_BG;
    ctx.fillRect(0, 0, w, h);
    countsRef.current = new Map();
    for (const s of strokesRef.current) {
      paintStroke(ctx, s, 0, w, h);
      countsRef.current.set(s.id, s.points.length);
    }
  }, []);

  // Keep the backing store crisp and sized to the wrapper.
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return undefined;
    const apply = () => {
      const rect = wrap.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const prev = sizeRef.current;
      if (prev.w === w && prev.h === h && prev.dpr === dpr) return;
      sizeRef.current = { w, h, dpr };
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      redrawAll();
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(wrap);
    window.addEventListener('orientationchange', apply);
    return () => {
      ro.disconnect();
      window.removeEventListener('orientationchange', apply);
    };
  }, [redrawAll]);

  // Incremental painting of server strokes (new points only).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { w, h, dpr } = sizeRef.current;
    if (!w || !h) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const list = strokes || [];
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (keyRef.current !== roundKey) {
      keyRef.current = roundKey;
      countsRef.current = new Map();
      ctx.fillStyle = SKETCH_BG;
      ctx.fillRect(0, 0, w, h);
    }

    const known = countsRef.current;
    const ids = new Set(list.map((s) => s.id));
    let needsReset = false;
    for (const id of known.keys()) {
      if (!ids.has(id)) {
        needsReset = true;
        break;
      }
    }
    if (needsReset) {
      ctx.fillStyle = SKETCH_BG;
      ctx.fillRect(0, 0, w, h);
      countsRef.current = new Map();
      if (list.length === 0) return;
      for (const s of list) {
        paintStroke(ctx, s, 0, w, h);
        countsRef.current.set(s.id, s.points.length);
      }
      return;
    }

    for (const s of list) {
      const prevCount = countsRef.current.get(s.id) || 0;
      const total = s.points.length;
      if (total > prevCount) {
        paintStroke(ctx, s, prevCount, w, h);
        countsRef.current.set(s.id, total);
      }
    }
  }, [strokes, roundKey]);

  useImperativeHandle(
    ref,
    () => ({
      pointFromEvent(event) {
        const canvas = canvasRef.current;
        if (!canvas) return null;
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        return [
          Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
          Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
        ];
      },
      drawDot(color, width, point) {
        const canvas = canvasRef.current;
        const { w, h, dpr } = sizeRef.current;
        if (!canvas || !w || !h) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const lw = Math.max(1.25, ((Number(width) || 8) * w) / 900);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(point[0] * w, point[1] * h, lw / 2, 0, Math.PI * 2);
        ctx.fill();
      },
      drawLine(color, width, a, b) {
        const canvas = canvasRef.current;
        const { w, h, dpr } = sizeRef.current;
        if (!canvas || !w || !h) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1.25, ((Number(width) || 8) * w) / 900);
        ctx.beginPath();
        ctx.moveTo(a[0] * w, a[1] * h);
        ctx.lineTo(b[0] * w, b[1] * h);
        ctx.stroke();
      },
      redraw() {
        redrawAll();
      },
    }),
    [redrawAll]
  );

  return (
    <div ref={wrapRef} className={`sketch-board ${interactive ? 'is-live' : ''} ${className}`}>
      <canvas
        ref={canvasRef}
        className={`sketch-board-canvas ${interactive ? 'is-live' : ''}`}
        aria-label={label}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onLostPointerCapture={onPointerUp}
      />
    </div>
  );
});

export default SketchBoard;
