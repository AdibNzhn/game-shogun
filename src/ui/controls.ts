/** Turns pointers, wheel and keys on the village canvas into a few plain intentions. */
export interface MapHandlers {
  pan(dx: number, dy: number): void;
  zoom(factor: number, x: number, y: number): void;
  hover(x: number, y: number): void;
  leave(): void;
  tap(x: number, y: number, touch: boolean): void;
  /** Right click. False when there was no tool to put down, so the click counts as a tap. */
  putDown(): boolean;
  /** True when a drag from here should draw instead of pan. */
  drawing(x: number, y: number, touch: boolean): boolean;
  stroke(x: number, y: number, phase: 'start' | 'move' | 'end' | 'cancel'): void;
}

const SLOP = 7;

export function bindMap(canvas: HTMLCanvasElement, on: MapHandlers): void {
  const down = new Map<number, { x: number; y: number }>();
  let start = { x: 0, y: 0 };
  let moved = false;
  let stroke = false;
  let second = false;
  let pinch = 0;
  const at = (e: { clientX: number; clientY: number }): { x: number; y: number } => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const spread = (): { d: number; x: number; y: number } => {
    const [a, b] = [...down.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    const p = at(e);
    down.set(e.pointerId, p);
    if (down.size === 2) {
      // A second finger turns a half-drawn road back into a pan.
      if (stroke) on.stroke(p.x, p.y, 'cancel');
      stroke = false;
      moved = true;
      pinch = spread().d;
      return;
    }
    start = p;
    moved = false;
    // Control-click is the right click of a one-button Mac mouse.
    second = e.pointerType === 'mouse' && (e.button === 2 || (e.button === 0 && e.ctrlKey));
    stroke = e.button === 0 && !second && on.drawing(p.x, p.y, e.pointerType !== 'mouse');
    if (stroke) on.stroke(p.x, p.y, 'start');
  });

  canvas.addEventListener('pointermove', (e) => {
    const p = at(e);
    const old = down.get(e.pointerId);
    if (!old) {
      on.hover(p.x, p.y);
      return;
    }
    if (down.size === 2) {
      const a = spread();
      down.set(e.pointerId, p);
      const b = spread();
      on.pan(b.x - a.x, b.y - a.y);
      if (pinch > 0) on.zoom(b.d / Math.max(1, a.d), b.x, b.y);
      return;
    }
    if (!moved && Math.hypot(p.x - start.x, p.y - start.y) < SLOP) return;
    if (stroke) on.stroke(p.x, p.y, 'move');
    else on.pan(moved ? p.x - old.x : p.x - start.x, moved ? p.y - old.y : p.y - start.y);
    moved = true;
    down.set(e.pointerId, p);
  });

  const up = (e: PointerEvent, cancelled: boolean): void => {
    if (!down.delete(e.pointerId)) return;
    const p = at(e);
    if (down.size) return;
    pinch = 0;
    if (stroke) on.stroke(p.x, p.y, cancelled ? 'cancel' : 'end');
    else if (!moved && !cancelled && !(second && on.putDown())) on.tap(p.x, p.y, e.pointerType !== 'mouse');
    stroke = false;
  };
  canvas.addEventListener('pointerup', (e) => up(e, false));
  canvas.addEventListener('pointercancel', (e) => up(e, true));
  canvas.addEventListener('pointerleave', () => { if (!down.size) on.leave(); });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const p = at(e);
    if (e.ctrlKey || Math.abs(e.deltaX) < Math.abs(e.deltaY)) on.zoom(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.0022), p.x, p.y);
    else on.pan(-e.deltaX, 0);
  }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}
