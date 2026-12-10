import { describe, it, expect, beforeEach } from 'vitest';
import { createController } from '../src/controller.js';
import { AnatomyRegistry } from '../src/registry.js';

const tick = () => new Promise((r) => setTimeout(r, 0));

function mount() {
  document.body.innerHTML = `
    <div id="root"><button data-part="trigger"></button></div>
    <div class="cdk-overlay-container">
      <div class="panel"><div data-part="option"></div><div data-part="option"></div></div>
    </div>`;
  return document.getElementById('root')!;
}

describe('portals', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('finds parts inside a portal outside the root', () => {
    const registry = new AnatomyRegistry(mount(), { portals: ['.cdk-overlay-container'] });
    expect(registry.partIds()).toEqual(['trigger', 'option']);
    expect(registry.query().get('option')).toHaveLength(2);
    expect(registry.portalElements()).toHaveLength(1);
  });

  it('ignores portals when none are configured', () => {
    const registry = new AnatomyRegistry(mount());
    expect(registry.partIds()).toEqual(['trigger']);
  });

  it('never counts a part twice when a portal contains the root', () => {
    const registry = new AnatomyRegistry(mount(), { portals: ['body'] });
    expect(registry.query().get('trigger')).toHaveLength(1);
  });

  it('counts portal parts through the controller', () => {
    const root = mount();
    document.querySelectorAll<HTMLElement>('[data-part]').forEach((el) => {
      el.getBoundingClientRect = () => new DOMRect(10, 10, 20, 20);
    });
    const c = createController({
      root,
      parts: [
        { id: 'trigger', name: 'Trigger' },
        { id: 'option', name: 'Option' },
      ],
      portals: ['.cdk-overlay-container'],
    });
    expect(c.getCounts()).toEqual({ trigger: 1, option: 2 });
    c.destroy();
  });

  it('rediscovers parts when one appears inside a portal', async () => {
    const root = mount();
    const c = createController({ root, portals: ['.cdk-overlay-container'] });
    expect(c.getParts().map((p) => p.id)).toEqual(['trigger', 'option']);

    let changed = 0;
    c.on('parts:change', () => changed++);
    const extra = document.createElement('div');
    extra.setAttribute('data-part', 'search');
    document.querySelector('.panel')!.appendChild(extra);
    await tick();

    expect(changed).toBe(1);
    expect(c.getParts().map((p) => p.id)).toContain('search');
    c.destroy();
  });

  it('does not react to its own overlay elements', async () => {
    const root = mount();
    const c = createController({ root, portals: ['.cdk-overlay-container'] });
    let changed = 0;
    c.on('parts:change', () => changed++);
    const own = document.createElement('div');
    own.className = 'ca-overlay';
    own.setAttribute('data-part', 'ghost');
    document.body.appendChild(own);
    await tick();
    expect(changed).toBe(0);
    c.destroy();
  });
});
