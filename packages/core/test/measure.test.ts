import { describe, it, expect, beforeEach } from 'vitest';
import { measure } from '../src/measure.js';
import { createController } from '../src/controller.js';

describe('measure', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('returns the box of an element that has one', () => {
    const el = document.createElement('div');
    el.getBoundingClientRect = () => new DOMRect(10, 20, 30, 40);
    expect(measure(el)).toEqual(new DOMRect(10, 20, 30, 40));
  });

  it('measures a display: contents host by the union of its children', () => {
    const host = document.createElement('ignt-footer');
    const a = document.createElement('div');
    const b = document.createElement('div');
    a.getBoundingClientRect = () => new DOMRect(10, 20, 30, 10);
    b.getBoundingClientRect = () => new DOMRect(5, 40, 10, 10);
    host.append(a, b);
    expect(measure(host)).toEqual(new DOMRect(5, 20, 35, 30));
  });

  it('counts and marks a part whose host has no box of its own', () => {
    document.body.innerHTML = '<div id="root"><ignt-footer data-part="footer"><div class="inner"></div></ignt-footer></div>';
    const root = document.getElementById('root')!;
    root.querySelector<HTMLElement>('.inner')!.getBoundingClientRect = () => new DOMRect(100, 100, 80, 20);
    const c = createController({ root, parts: [{ id: 'footer', name: 'Footer' }], markers: { style: 'callout' } });
    expect(c.getCounts()).toEqual({ footer: 1 });
    expect(document.querySelectorAll('.ca-callouts .ca-callout')).toHaveLength(1);
    c.destroy();
  });
});
