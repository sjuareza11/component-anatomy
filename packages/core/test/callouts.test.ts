import { describe, it, expect, beforeEach } from 'vitest';
import { chooseSide, layoutMarkers, spread } from '../src/callouts.js';
import { createController } from '../src/controller.js';

const rect = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom });
const bounds = rect(100, 100, 400, 200);

describe('chooseSide', () => {
  it('picks the side of the component nearest to the part', () => {
    expect(chooseSide(rect(100, 140, 120, 160), bounds)).toBe('left');
    expect(chooseSide(rect(380, 140, 400, 160), bounds)).toBe('right');
    expect(chooseSide(rect(200, 100, 260, 110), bounds)).toBe('top');
    expect(chooseSide(rect(200, 190, 260, 200), bounds)).toBe('bottom');
  });

  it('puts a part that covers the whole component on the right', () => {
    expect(chooseSide(bounds, bounds)).toBe('right');
  });
});

describe('spread', () => {
  it('leaves positions that already have room untouched', () => {
    expect(spread([0, 30, 60], 26)).toEqual([0, 30, 60]);
  });

  it('pushes crowded positions apart around their mean', () => {
    const out = spread([100, 100, 100], 20);
    expect(out[1] - out[0]).toBe(20);
    expect(out[2] - out[1]).toBe(20);
    expect((out[0] + out[1] + out[2]) / 3).toBeCloseTo(100);
  });
});

describe('layoutMarkers', () => {
  it('draws a straight line from a marker to a part it lines up with', () => {
    const [placement] = layoutMarkers(
      [
        { id: 'box', number: 1, rect: bounds, side: 'right' },
        { id: 'icon', number: 2, rect: rect(100, 140, 120, 160) },
      ],
      { radius: 10, distance: 24 }
    ).filter((p) => p.id === 'icon');

    expect(placement.side).toBe('left');
    expect(placement.center).toEqual({ x: 66, y: 150 });
    expect(placement.path).toEqual([
      { x: 76, y: 150 },
      { x: 100, y: 150 },
    ]);
  });

  it('bends the line when the marker had to move to make room', () => {
    const placements = layoutMarkers(
      [
        { id: 'a', number: 1, rect: rect(200, 100, 210, 110), side: 'top' },
        { id: 'b', number: 2, rect: rect(205, 100, 215, 110), side: 'top' },
      ],
      { radius: 10, gap: 6, distance: 24 }
    );

    const [a, b] = placements;
    expect(b.center.x - a.center.x).toBe(26);
    expect(a.path).toHaveLength(4);
    expect(a.path[3]).toEqual({ x: 205, y: 100 });
  });

  it('keeps the side a part asks for and returns markers in number order', () => {
    const placements = layoutMarkers([
      { id: 'b', number: 2, rect: rect(380, 140, 400, 160), side: 'bottom' },
      { id: 'a', number: 1, rect: rect(100, 140, 120, 160) },
    ]);
    expect(placements.map((p) => [p.number, p.side])).toEqual([
      [1, 'left'],
      [2, 'bottom'],
    ]);
  });
});

describe('layoutMarkers when a side is crowded', () => {
  const small = rect(100, 100, 180, 120);
  const crowdedLeft = [0, 1, 2, 3].map((i) => ({
    id: `p${i}`,
    number: i + 1,
    rect: rect(100, 100 + i * 2, 110, 104 + i * 2),
    side: undefined,
  }));

  it('moves markers that do not fit on their side to the next side with room', () => {
    const items = [{ id: 'box', number: 0, rect: small, side: 'bottom' as const }, ...crowdedLeft];
    const placements = layoutMarkers(items, { radius: 10, gap: 6, distance: 24 });
    const sides = placements.filter((p) => p.id !== 'box').map((p) => p.side);

    expect(sides.filter((s) => s === 'left').length).toBeLessThan(4);
    expect(sides).toContain('top');
    placements
      .filter((p) => p.side === 'left')
      .forEach((p) => {
        expect(p.center.y).toBeGreaterThanOrEqual(90);
        expect(p.center.y).toBeLessThanOrEqual(130);
      });
  });

  it('never moves a part that asks for a side', () => {
    const items = crowdedLeft.map((item) => ({ ...item, side: 'left' as const }));
    const placements = layoutMarkers(items, { radius: 10, gap: 6, distance: 24 });
    expect(placements.every((p) => p.side === 'left')).toBe(true);
  });
});

describe('createController with markers', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  const mount = () => {
    document.body.innerHTML = `
      <div id="root">
        <div data-part="label"></div>
        <div data-part="hidden"></div>
      </div>`;
    const root = document.getElementById('root')!;
    const label = root.querySelector<HTMLElement>('[data-part="label"]')!;
    label.getBoundingClientRect = () => new DOMRect(100, 100, 80, 20);
    return root;
  };

  const markers = () => document.querySelectorAll<SVGGElement>('.ca-callouts .ca-callout');

  it('draws one numbered marker per rendered part, numbered in part order', () => {
    const c = createController({
      root: mount(),
      parts: [
        { id: 'hidden', name: 'Hidden' },
        { id: 'label', name: 'Label' },
      ],
      markers: { style: 'callout' },
    });

    expect(markers()).toHaveLength(1);
    expect(markers()[0].dataset.markerId).toBe('label');
    expect(markers()[0].querySelector('text')?.textContent).toBe('2');
    c.destroy();
    expect(document.querySelector('.ca-callouts')).toBeNull();
  });

  it('marks the highlighted part and dims the others', () => {
    const c = createController({ root: mount(), parts: [{ id: 'label', name: 'Label' }], markers: { style: 'callout' } });

    c.highlight('label');
    expect(document.querySelector('.ca-callouts')?.classList.contains('ca-callouts--has-active')).toBe(true);
    expect(markers()[0].classList.contains('ca-callout--active')).toBe(true);

    c.unhighlight();
    expect(document.querySelector('.ca-callouts')?.classList.contains('ca-callouts--has-active')).toBe(false);
    c.destroy();
  });

  it('counts the rendered elements of each part', () => {
    const root = mount();
    const extra = document.createElement('div');
    extra.dataset.part = 'label';
    extra.getBoundingClientRect = () => new DOMRect(100, 130, 80, 20);
    root.appendChild(extra);
    const c = createController({
      root,
      parts: [
        { id: 'label', name: 'Label' },
        { id: 'hidden', name: 'Hidden' },
        { id: 'missing', name: 'Missing' },
      ],
    });

    expect(c.getCounts()).toEqual({ label: 2, hidden: 0, missing: 0 });
    c.destroy();
  });

  it('draws nothing without the option', () => {
    const c = createController({ root: mount(), parts: [{ id: 'label', name: 'Label' }] });
    expect(document.querySelector('.ca-callouts')).toBeNull();
    c.destroy();
  });
});

describe('layoutMarkers containment', () => {
  const item = { id: 'icon', number: 1, rect: rect(100, 140, 120, 160), side: 'left' as const };

  it('clamps a marker inside the container and keeps its line to the part', () => {
    const [placement] = layoutMarkers([item], {
      radius: 10,
      distance: 24,
      container: rect(80, 0, 500, 300),
    });
    expect(placement.center).toEqual({ x: 92, y: 150 });
    expect(placement.path).toEqual([
      { x: 102, y: 150 },
      { x: 100, y: 150 },
    ]);
  });

  it('leaves a marker alone when the container has room for it', () => {
    const [placement] = layoutMarkers([item], {
      radius: 10,
      distance: 24,
      container: rect(0, 0, 500, 300),
    });
    expect(placement.center).toEqual({ x: 66, y: 150 });
  });

  it('grows the container to the parts when a part sits outside it', () => {
    const [placement] = layoutMarkers([item], {
      radius: 10,
      distance: 24,
      container: rect(200, 200, 500, 300),
    });
    expect(placement.center.x).toBe(112);
  });

  it('ignores an empty container', () => {
    const [placement] = layoutMarkers([item], { radius: 10, distance: 24, container: rect(0, 0, 0, 0) });
    expect(placement.center).toEqual({ x: 66, y: 150 });
  });
});
