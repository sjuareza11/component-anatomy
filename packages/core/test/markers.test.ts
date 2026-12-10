import { describe, it, expect, beforeEach } from 'vitest';
import { chooseSide, layoutMarkers, spread } from '../src/markers.js';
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

  const markers = () => document.querySelectorAll<SVGGElement>('.ca-markers .ca-marker');

  it('draws one numbered marker per rendered part, numbered in part order', () => {
    const c = createController({
      root: mount(),
      parts: [
        { id: 'hidden', name: 'Hidden' },
        { id: 'label', name: 'Label' },
      ],
      markers: true,
    });

    expect(markers()).toHaveLength(1);
    expect(markers()[0].dataset.markerId).toBe('label');
    expect(markers()[0].querySelector('text')?.textContent).toBe('2');
    c.destroy();
    expect(document.querySelector('.ca-markers')).toBeNull();
  });

  it('marks the highlighted part and dims the others', () => {
    const c = createController({ root: mount(), parts: [{ id: 'label', name: 'Label' }], markers: true });

    c.highlight('label');
    expect(document.querySelector('.ca-markers')?.classList.contains('ca-markers--has-active')).toBe(true);
    expect(markers()[0].classList.contains('ca-marker--active')).toBe(true);

    c.unhighlight();
    expect(document.querySelector('.ca-markers')?.classList.contains('ca-markers--has-active')).toBe(false);
    c.destroy();
  });

  it('draws nothing without the option', () => {
    const c = createController({ root: mount(), parts: [{ id: 'label', name: 'Label' }] });
    expect(document.querySelector('.ca-markers')).toBeNull();
    c.destroy();
  });
});
