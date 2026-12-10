import { describe, it, expect, beforeEach } from 'vitest';
import { createController } from '../src/controller.js';

const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));

function mount() {
  document.body.innerHTML = `<div id="root"><div data-part="label"></div></div>`;
  const root = document.getElementById('root')!;
  const label = root.querySelector<HTMLElement>('[data-part="label"]')!;
  let x = 100;
  label.getBoundingClientRect = () => new DOMRect(x, 100, 80, 20);
  return { root, label, move: (to: number) => (x = to) };
}

const markerX = () =>
  Number(document.querySelector('.ca-markers circle')?.getAttribute('cx') ?? NaN);

describe('tracking parts that move', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  const create = (root: HTMLElement) =>
    createController({
      root,
      parts: [{ id: 'label', name: 'Label', side: 'left' }],
      markers: { contain: false },
    });

  it('redraws the markers after a transition ends inside the root', async () => {
    const { root, label, move } = mount();
    const c = create(root);
    const before = markerX();

    move(200);
    label.dispatchEvent(new Event('transitionend', { bubbles: true }));
    await frame();

    expect(markerX()).toBe(before + 100);
    c.destroy();
  });

  it('redraws the markers after a class changes inside the root', async () => {
    const { root, label, move } = mount();
    const c = create(root);
    const before = markerX();

    move(150);
    label.classList.add('moved');
    await new Promise((r) => setTimeout(r, 0));
    await frame();

    expect(markerX()).toBe(before + 50);
    c.destroy();
  });

  it('stops tracking once destroyed', async () => {
    const { root, label, move } = mount();
    const c = create(root);
    c.destroy();

    move(300);
    label.dispatchEvent(new Event('animationend', { bubbles: true }));
    await frame();

    expect(document.querySelector('.ca-markers')).toBeNull();
  });
});
