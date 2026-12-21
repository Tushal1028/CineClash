'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { nanoid } from 'nanoid';
import { CANVAS_H, CANVAS_W } from '@shared/constants';
import type { Stroke } from '@shared/types';
import { Icon } from '@/components/ui/Icon';

/** Letterboxed 800x600 logical canvas, so every screen size sees the same drawing. */
export function DrawingCanvas({
  strokes, editable, color, size, onStroke,
}: {
  strokes: Stroke[]; editable: boolean; color: string; size: number; onStroke?: (s: Stroke) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const live = useRef<Stroke | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setBox({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const scale = Math.min(box.w / CANVAS_W, box.h / CANVAS_H) || 1;
  const ox = (box.w - CANVAS_W * scale) / 2;
  const oy = (box.h - CANVAS_H * scale) / 2;

  const paint = useCallback(() => {
    const c = cv.current;
    if (!c || !box.w) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = box.w * dpr; c.height = box.h * dpr;
    const g = c.getContext('2d')!;
    g.scale(dpr, dpr);
    g.clearRect(0, 0, box.w, box.h);
    g.save();
    g.translate(ox, oy); g.scale(scale, scale);
    g.fillStyle = '#fffdf6';
    g.beginPath(); g.roundRect(0, 0, CANVAS_W, CANVAS_H, 24); g.fill();
    g.clip();
    g.lineCap = 'round'; g.lineJoin = 'round';
    const all = live.current ? [...strokes, live.current] : strokes;
    for (const s of all) {
      g.strokeStyle = s.color; g.fillStyle = s.color; g.lineWidth = s.size;
      if (s.points.length === 1) {
        g.beginPath(); g.arc(s.points[0][0], s.points[0][1], s.size / 2, 0, Math.PI * 2); g.fill();
        continue;
      }
      g.beginPath();
      s.points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
    }
    g.restore();
  }, [strokes, box, scale, ox, oy]);

  useEffect(paint, [paint]);

  const pos = (e: React.PointerEvent): [number, number] => {
    const r = cv.current!.getBoundingClientRect();
    const x = Math.max(0, Math.min(CANVAS_W, (e.clientX - r.left - ox) / scale));
    const y = Math.max(0, Math.min(CANVAS_H, (e.clientY - r.top - oy) / scale));
    return [Math.round(x), Math.round(y)];
  };

  return (
    <div ref={wrap} className="h-full w-full">
      <canvas
        ref={cv}
        className="h-full w-full touch-none"
        style={{ cursor: editable ? 'crosshair' : 'default', filter: 'drop-shadow(0 8px 0 rgba(27,17,64,.3))' }}
        onPointerDown={(e) => {
          if (!editable) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          live.current = { id: nanoid(6), color, size, points: [pos(e)] };
          paint();
        }}
        onPointerMove={(e) => {
          if (!live.current) return;
          const p = pos(e);
          const last = live.current.points[live.current.points.length - 1];
          if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 2) return;
          live.current.points.push(p);
          paint();
        }}
        onPointerUp={() => {
          const s = live.current;
          live.current = null;
          if (s) onStroke?.(s);
        }}
        onPointerCancel={() => { live.current = null; paint(); }}
      />
    </div>
  );
}

const PALETTE = ['#1b1140', '#ffffff', '#ff4f4f', '#ff9a2e', '#ffd23f', '#5ad13a', '#2fb7ff', '#2a5bff', '#9b6bff', '#ff5fa8', '#8b5a2b', '#9aa0a6'];
const SIZES = [4, 8, 16, 28];

export function DrawTools({
  color, size, onColor, onSize, onUndo, onClear,
}: {
  color: string; size: number; onColor: (c: string) => void; onSize: (s: number) => void; onUndo: () => void; onClear: () => void;
}) {
  return (
    <div className="glass flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 rounded-2xl px-2 py-1.5">
      <div className="flex flex-wrap justify-center gap-1">
        {PALETTE.map((c) => (
          <button
            key={c} aria-label={`Colour ${c}`} onClick={() => onColor(c)} className="h-6 w-6 rounded-full transition-transform hover:scale-110"
            style={{ background: c, border: color === c ? '3px solid #ffb020' : '2px solid rgba(255,255,255,.7)', transform: color === c ? 'scale(1.2)' : undefined }}
          />
        ))}
      </div>
      <div className="flex items-center gap-1.5">
        {SIZES.map((s) => (
          <button
            key={s} aria-label={`Brush ${s}`} onClick={() => onSize(s)} data-on={size === s}
            className="pill grid h-8 w-8 place-items-center !p-0"
          >
            <span className="rounded-full" style={{ width: Math.min(s, 26) * 0.8 + 4, height: Math.min(s, 26) * 0.8 + 4, background: size === s ? '#1b1140' : '#fff' }} />
          </button>
        ))}
      </div>
      <div className="flex gap-1.5">
        <button className="pill inline-flex items-center gap-1" onClick={() => onColor('#fffdf6')} data-on={color === '#fffdf6'} title="Eraser"><Icon name="eraser" size={14} /> Erase</button>
        <button className="pill inline-flex items-center gap-1" onClick={onUndo}><Icon name="undo" size={14} /> Undo</button>
        <button className="pill inline-flex items-center gap-1" onClick={onClear}><Icon name="trash" size={14} /> Clear</button>
      </div>
    </div>
  );
}
