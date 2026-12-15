import type { AnatomyPartDefinition, MarkerOptions, MarkerSide } from './types.js';
import { measure } from './measure.js';
import { MARKER_ATTRIBUTE } from './markers.js';

export type MarkerRect = { left: number; top: number; right: number; bottom: number };

export type MarkerItem = {
  id: string;
  number: number;
  rect: MarkerRect;
  side?: MarkerSide;
};

export type MarkerPoint = { x: number; y: number };

export type MarkerPlacement = {
  id: string;
  number: number;
  side: MarkerSide;
  center: MarkerPoint;
  path: MarkerPoint[];
};

export type MarkerLayoutOptions = {
  radius?: number;
  gap?: number;
  distance?: number;
  container?: MarkerRect;
};

const CONTAIN_MARGIN = 2;

function clamp(value: number, min: number, max: number): number {
  return min > max ? (min + max) / 2 : Math.min(Math.max(value, min), max);
}

function kneeOf(side: MarkerSide, start: MarkerPoint, bounds: MarkerRect): number {
  switch (side) {
    case 'left':
      return start.x < bounds.left ? (start.x + bounds.left) / 2 : start.x;
    case 'right':
      return start.x > bounds.right ? (start.x + bounds.right) / 2 : start.x;
    case 'top':
      return start.y < bounds.top ? (start.y + bounds.top) / 2 : start.y;
    case 'bottom':
      return start.y > bounds.bottom ? (start.y + bounds.bottom) / 2 : start.y;
  }
}

const DEFAULT_RADIUS = 10;
const DEFAULT_GAP = 6;
const DEFAULT_DISTANCE = 24;
const COVER_RATIO = 0.9;

const SVG_NS = 'http://www.w3.org/2000/svg';
const MARKERS_CLASS = 'ca-callouts';
const MARKER_CLASS = 'ca-callout';
const ACTIVE_CLASS = 'ca-callout--active';
const HAS_ACTIVE_CLASS = 'ca-callouts--has-active';
const STYLE_ID = 'ca-callouts-styles';

function union(rects: MarkerRect[]): MarkerRect {
  return rects.reduce((acc, r) => ({
    left: Math.min(acc.left, r.left),
    top: Math.min(acc.top, r.top),
    right: Math.max(acc.right, r.right),
    bottom: Math.max(acc.bottom, r.bottom),
  }));
}

export function chooseSide(rect: MarkerRect, bounds: MarkerRect): MarkerSide {
  const width = bounds.right - bounds.left;
  const height = bounds.bottom - bounds.top;
  const covers =
    rect.right - rect.left >= width * COVER_RATIO &&
    rect.bottom - rect.top >= height * COVER_RATIO;
  if (covers) return 'right';

  const cx = (rect.left + rect.right) / 2;
  const cy = (rect.top + rect.bottom) / 2;
  const distances: Array<[MarkerSide, number]> = [
    ['left', cx - bounds.left],
    ['right', bounds.right - cx],
    ['top', cy - bounds.top],
    ['bottom', bounds.bottom - cy],
  ];
  return distances.reduce((best, entry) => (entry[1] < best[1] ? entry : best))[0];
}

function anchorOf(rect: MarkerRect, side: MarkerSide): MarkerPoint {
  const cx = (rect.left + rect.right) / 2;
  const cy = (rect.top + rect.bottom) / 2;
  switch (side) {
    case 'left':
      return { x: rect.left, y: cy };
    case 'right':
      return { x: rect.right, y: cy };
    case 'top':
      return { x: cx, y: rect.top };
    case 'bottom':
      return { x: cx, y: rect.bottom };
  }
}

export function spread(desired: number[], minGap: number): number[] {
  if (desired.length === 0) return [];
  const forward = (values: number[]) => {
    const out = values.slice();
    for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1] + minGap);
    return out;
  };
  const pushed = forward(desired);
  const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
  const shift = mean(desired) - mean(pushed);
  return forward(pushed.map((v) => v + shift));
}

const SIDE_ORDER: MarkerSide[] = ['left', 'top', 'right', 'bottom'];

type SidedItem = { item: MarkerItem; side: MarkerSide; anchor: MarkerPoint; tried: Set<MarkerSide> };

const isVertical = (side: MarkerSide): boolean => side === 'left' || side === 'right';

const alongOf = (point: MarkerPoint, side: MarkerSide): number =>
  isVertical(side) ? point.y : point.x;

function spanOf(side: MarkerSide, bounds: MarkerRect, radius: number): [number, number] {
  return isVertical(side)
    ? [bounds.top - radius, bounds.bottom + radius]
    : [bounds.left - radius, bounds.right + radius];
}

function capacityOf(side: MarkerSide, bounds: MarkerRect, radius: number, minGap: number): number {
  const [start, end] = spanOf(side, bounds, radius);
  return Math.max(1, Math.floor((end - start - radius * 2) / minGap) + 1);
}

function sideGroup(sided: SidedItem[], side: MarkerSide): SidedItem[] {
  return sided
    .filter((s) => s.side === side)
    .sort((a, b) => alongOf(a.anchor, side) - alongOf(b.anchor, side));
}

function assignSides(
  items: MarkerItem[],
  bounds: MarkerRect,
  radius: number,
  minGap: number
): SidedItem[] {
  const sided: SidedItem[] = items.map((item) => {
    const side = item.side ?? chooseSide(item.rect, bounds);
    return { item, side, anchor: anchorOf(item.rect, side), tried: new Set([side]) };
  });

  for (let moves = 0; moves < items.length * SIDE_ORDER.length; moves++) {
    const moved = SIDE_ORDER.some((side) => {
      const group = sideGroup(sided, side);
      if (group.length === 0) return false;
      const along = spread(
        group.map((g) => alongOf(g.anchor, side)),
        minGap
      );
      const [start, end] = spanOf(side, bounds, radius);
      const overflow = (value: number) => Math.max(start - value, value - end, 0);
      const candidates = group
        .map((g, index) => ({ g, out: overflow(along[index]) }))
        .filter(({ g, out }) => out > 0 && g.item.side === undefined)
        .sort((a, b) => b.out - a.out);
      if (candidates.length === 0) return false;

      const entry = candidates[0].g;
      const from = SIDE_ORDER.indexOf(side);
      const target = [1, 2, 3]
        .map((step) => SIDE_ORDER[(from + step) % SIDE_ORDER.length])
        .find(
          (next) =>
            !entry.tried.has(next) &&
            sided.filter((s) => s.side === next).length <
              capacityOf(next, bounds, radius, minGap)
        );
      if (!target) return false;

      entry.tried.add(target);
      entry.side = target;
      entry.anchor = anchorOf(entry.item.rect, target);
      return true;
    });
    if (!moved) break;
  }

  return sided;
}

export function layoutMarkers(
  items: MarkerItem[],
  options: MarkerLayoutOptions = {}
): MarkerPlacement[] {
  if (items.length === 0) return [];
  const radius = options.radius ?? DEFAULT_RADIUS;
  const gap = options.gap ?? DEFAULT_GAP;
  const distance = options.distance ?? DEFAULT_DISTANCE;
  const bounds = union(items.map((i) => i.rect));
  const minGap = radius * 2 + gap;

  const sided = assignSides(items, bounds, radius, minGap);
  const container = options.container;
  const box =
    container && container.right > container.left && container.bottom > container.top
      ? union([container, bounds])
      : null;
  const inset = radius + CONTAIN_MARGIN;
  const contain = (point: MarkerPoint): MarkerPoint =>
    box
      ? {
          x: clamp(point.x, box.left + inset, box.right - inset),
          y: clamp(point.y, box.top + inset, box.bottom - inset),
        }
      : point;

  const placements: MarkerPlacement[] = [];
  SIDE_ORDER.forEach((side) => {
    const group = sideGroup(sided, side);
    if (group.length === 0) return;

    const vertical = isVertical(side);
    const along = spread(
      group.map((g) => alongOf(g.anchor, side)),
      minGap
    );
    const edge = {
      left: bounds.left - distance - radius,
      right: bounds.right + distance + radius,
      top: bounds.top - distance - radius,
      bottom: bounds.bottom + distance + radius,
    }[side];

    group.forEach((g, index) => {
      const center = contain(vertical ? { x: edge, y: along[index] } : { x: along[index], y: edge });
      const start = {
        left: { x: center.x + radius, y: center.y },
        right: { x: center.x - radius, y: center.y },
        top: { x: center.x, y: center.y + radius },
        bottom: { x: center.x, y: center.y - radius },
      }[side];
      const knee = kneeOf(side, start, bounds);
      const straight = vertical
        ? Math.abs(center.y - g.anchor.y) < 0.5
        : Math.abs(center.x - g.anchor.x) < 0.5;
      const path = straight
        ? [start, g.anchor]
        : vertical
          ? [start, { x: knee, y: center.y }, { x: knee, y: g.anchor.y }, g.anchor]
          : [start, { x: center.x, y: knee }, { x: g.anchor.x, y: knee }, g.anchor];
      placements.push({ id: g.item.id, number: g.item.number, side, center, path });
    });
  });

  return placements.sort((a, b) => a.number - b.number);
}

function injectStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .${MARKERS_CLASS} {
      position: fixed;
      inset: 0;
      width: 100vw;
      height: 100vh;
      overflow: visible;
      pointer-events: none;
      z-index: var(--ca-overlay-z, 9997);
    }
    .${MARKER_CLASS} {
      transition: opacity var(--ca-transition, 150ms) ease;
    }
    .${MARKER_CLASS} polyline {
      fill: none;
      stroke: var(--ca-overlay-border, rgba(99, 102, 241, 0.75));
      stroke-width: 1;
    }
    .${MARKER_CLASS} circle {
      fill: var(--ca-label-bg, rgba(79, 70, 229, 1));
    }
    .${MARKER_CLASS} text {
      fill: var(--ca-label-fg, #fff);
      font-family: var(--ca-label-font, ui-monospace, 'Cascadia Code', 'Fira Mono', monospace);
      font-size: var(--ca-label-font-size, 11px);
      font-weight: 600;
      text-anchor: middle;
      dominant-baseline: central;
    }
    .${HAS_ACTIVE_CLASS} .${MARKER_CLASS}:not(.${ACTIVE_CLASS}) {
      opacity: 0.35;
    }
    .${ACTIVE_CLASS} polyline {
      stroke-width: 2;
    }
  `;
  document.head.appendChild(style);
}

export function isRendered(rect: DOMRect): boolean {
  return rect.width > 0 || rect.height > 0;
}

export type MarkerEntry = {
  part: AnatomyPartDefinition;
  number: number;
  element: HTMLElement | undefined;
};

export class AnatomyCallouts {
  private svg: SVGSVGElement;
  private entries: MarkerEntry[] = [];
  private activeId: string | null = null;
  private rafId: number | null = null;
  private loopId: number | null = null;
  private layout = '';
  private options: MarkerOptions;
  private getContainer: (() => MarkerRect | null) | null;

  constructor(
    vars: Record<string, string> = {},
    options: MarkerOptions = {},
    getContainer: (() => MarkerRect | null) | null = null
  ) {
    this.options = options;
    this.getContainer = options.contain === false ? null : getContainer;
    injectStyles();
    this.svg = document.createElementNS(SVG_NS, 'svg');
    this.svg.setAttribute('class', MARKERS_CLASS);
    this.svg.setAttribute('aria-hidden', 'true');
    this.svg.setAttribute(MARKER_ATTRIBUTE, '');
    this.setVars(vars);
    document.body.appendChild(this.svg);
  }

  setVars(vars: Record<string, string>): void {
    this.svg.removeAttribute('style');
    for (const [prop, value] of Object.entries(vars)) this.svg.style.setProperty(prop, value);
  }

  render(entries: MarkerEntry[]): void {
    this.entries = entries;
    this.layout = this.readLayout();
    this.draw();
    if (this.loopId === null) this.loopId = requestAnimationFrame(this.tick);
  }

  private tick = (): void => {
    this.loopId = requestAnimationFrame(this.tick);
    const layout = this.readLayout();
    if (layout === this.layout) return;
    this.layout = layout;
    this.draw();
  };

  private readLayout(): string {
    const values: number[] = [window.innerWidth, window.innerHeight];
    const container = this.getContainer?.();
    if (container) values.push(container.left, container.top, container.right, container.bottom);
    this.entries.forEach(({ element }) => {
      if (!element) return;
      const rect = measure(element);
      values.push(rect.left, rect.top, rect.width, rect.height);
    });
    return values.map((v) => Math.round(v * 2) / 2).join(',');
  }

  setActive(partId: string | null): void {
    this.activeId = partId;
    this.svg.classList.toggle(HAS_ACTIVE_CLASS, partId !== null);
    this.svg.querySelectorAll<SVGGElement>(`.${MARKER_CLASS}`).forEach((g) => {
      g.classList.toggle(ACTIVE_CLASS, g.dataset.markerId === partId);
    });
  }

  reposition(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      this.draw();
    });
  }

  destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.loopId !== null) cancelAnimationFrame(this.loopId);
    this.loopId = null;
    this.svg.remove();
  }

  private draw(): void {
    const items: MarkerItem[] = [];
    this.entries.forEach(({ part, number, element }) => {
      if (!element) return;
      const rect = measure(element);
      if (!isRendered(rect)) return;
      items.push({ id: part.id, number, rect, side: part.side });
    });

    const radius = this.options.radius ?? DEFAULT_RADIUS;
    const placements = layoutMarkers(items, {
      radius,
      gap: this.options.gap,
      distance: this.options.distance,
      container: this.getContainer?.() ?? undefined,
    });

    this.svg.replaceChildren(
      ...placements.map((placement) => {
        const g = document.createElementNS(SVG_NS, 'g');
        g.setAttribute('class', MARKER_CLASS);
        g.dataset.markerId = placement.id;
        const line = document.createElementNS(SVG_NS, 'polyline');
        line.setAttribute('points', placement.path.map((p) => `${p.x},${p.y}`).join(' '));
        const circle = document.createElementNS(SVG_NS, 'circle');
        circle.setAttribute('cx', String(placement.center.x));
        circle.setAttribute('cy', String(placement.center.y));
        circle.setAttribute('r', String(radius));
        const text = document.createElementNS(SVG_NS, 'text');
        text.setAttribute('x', String(placement.center.x));
        text.setAttribute('y', String(placement.center.y));
        text.textContent = String(placement.number);
        g.append(line, circle, text);
        return g;
      })
    );
    this.setActive(this.activeId);
  }
}
