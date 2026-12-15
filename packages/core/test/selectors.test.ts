import { describe, it, expect, beforeEach } from 'vitest';
import { createController } from '../src/controller.js';
import { AnatomyRegistry } from '../src/registry.js';

const tick = () => new Promise((r) => setTimeout(r, 0));
const raf = () => new Promise((r) => requestAnimationFrame(() => r(null)));

const box = (el: Element, x: number) => {
  (el as HTMLElement).getBoundingClientRect = () => new DOMRect(x, 100, 40, 20);
};

describe('parts found by selector', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('finds a part by selector alongside data-part parts', () => {
    document.body.innerHTML = `
      <div id="root">
        <span class="field__label">Name</span>
        <div data-part="box" class="field__box"></div>
      </div>`;
    const registry = new AnatomyRegistry(document.getElementById('root')!, {
      selectors: { label: '.field__label', container: '.field__box' },
    });
    expect(registry.partIds()).toEqual(['label', 'box', 'container']);
    const [, ids] = registry.elements()[1];
    expect(ids).toEqual(['box', 'container']);
  });

  it('highlights, counts and numbers a part found only by selector', async () => {
    document.body.innerHTML = `<div id="root"><span class="field__label">Name</span></div>`;
    const root = document.getElementById('root')!;
    box(root.querySelector('.field__label')!, 100);
    const c = createController({
      root,
      parts: [{ id: 'label', name: 'Label', selector: '.field__label' }],
      markers: { style: 'callout', contain: false },
    });

    expect(c.getCounts()).toEqual({ label: 1 });
    expect(document.querySelectorAll('.ca-callouts .ca-callout')).toHaveLength(1);

    c.highlight('label');
    await raf();
    expect(document.querySelectorAll('.ca-overlay')).toHaveLength(1);
    c.destroy();
  });

  it('finds a selector match inside a portal', () => {
    document.body.innerHTML = `
      <div id="root"><button class="trigger"></button></div>
      <div class="cdk-overlay-container"><div class="option"></div><div class="option"></div></div>`;
    const registry = new AnatomyRegistry(document.getElementById('root')!, {
      portals: ['.cdk-overlay-container'],
      selectors: { option: '.option' },
    });
    expect(registry.query().get('option')).toHaveLength(2);
  });

  it('picks up a node added later that matches', async () => {
    document.body.innerHTML = `<div id="root"></div>`;
    const root = document.getElementById('root')!;
    const c = createController({ root, parts: [{ id: 'hint', name: 'Hint', selector: '.hint' }] });
    expect(c.getCounts()).toEqual({ hint: 0 });

    const hint = document.createElement('p');
    hint.className = 'hint';
    box(hint, 10);
    root.appendChild(hint);
    await tick();

    expect(c.getCounts()).toEqual({ hint: 1 });
    c.destroy();
  });

  it('rescans when a class change makes a selector match', async () => {
    document.body.innerHTML = `<div id="root"><p></p></div>`;
    const root = document.getElementById('root')!;
    const p = root.querySelector('p')!;
    box(p, 10);
    const registry = new AnatomyRegistry(root, { selectors: { hint: '.hint' } });
    let changed = 0;
    registry.observe(() => changed++);

    p.className = 'hint';
    await tick();
    expect(changed).toBe(1);

    p.className = 'hint other';
    await tick();
    expect(changed).toBe(1);
    registry.destroy();
  });

  it('ignores an invalid selector', () => {
    document.body.innerHTML = `<div id="root"><p class="hint"></p></div>`;
    const registry = new AnatomyRegistry(document.getElementById('root')!, {
      selectors: { broken: '::nope(', hint: '.hint' },
    });
    expect(registry.partIds()).toEqual(['hint']);
  });
});
