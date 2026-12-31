import { useRef, useState } from 'react';

/**
 * Touch + mouse joystick for phone controllers.
 * onChange(x, y) gets a vector in [-1, 1]; (0, 0) when released.
 */
export default function Joystick({ onChange, color = '#6C4CF1', label = 'MOVE', disabled = false }) {
  const padRef = useRef(null);
  const activeRef = useRef(false);
  const lastSent = useRef(0);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const emit = (x, y, force = false) => {
    const now = performance.now();
    if (!force && now - lastSent.current < 40) return;
    lastSent.current = now;
    onChange?.(x, y);
  };

  const track = (event) => {
    const el = padRef.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const max = Math.max(20, r.width / 2 - 30);
    let dx = event.clientX - cx;
    let dy = event.clientY - cy;
    const len = Math.hypot(dx, dy);
    if (len > max) {
      dx = (dx / len) * max;
      dy = (dy / len) * max;
    }
    return { dx, dy, nx: dx / max, ny: dy / max };
  };

  const onPointerDown = (event) => {
    if (disabled) return;
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* pointer capture can be unavailable */
    }
    activeRef.current = true;
    const pos = track(event);
    if (!pos) return;
    setKnob({ x: pos.dx, y: pos.dy });
    emit(pos.nx, pos.ny, true);
  };

  const onPointerMove = (event) => {
    if (!activeRef.current || disabled) return;
    const pos = track(event);
    if (!pos) return;
    setKnob({ x: pos.dx, y: pos.dy });
    emit(pos.nx, pos.ny);
  };

  const release = () => {
    if (!activeRef.current) return;
    activeRef.current = false;
    setKnob({ x: 0, y: 0 });
    emit(0, 0, true);
  };

  return (
    <div className={`joystick ${disabled ? 'is-disabled' : ''}`} style={{ '--jc': color }}>
      <div
        ref={padRef}
        className="joystick-pad"
        role="application"
        aria-label={`${label} joystick`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onContextMenu={(event) => event.preventDefault()}
      >
        <span className="joystick-ring" aria-hidden="true" />
        <span
          className="joystick-knob"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
          aria-hidden="true"
        />
      </div>
      <span className="joystick-label">{label}</span>
    </div>
  );
}
