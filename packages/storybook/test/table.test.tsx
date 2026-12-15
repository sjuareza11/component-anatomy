import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AnatomyTable } from '../src/AnatomyTable.js';

const headers = (html: string) => Array.from(html.matchAll(/<th[^>]*>([^<]*)<\/th>/g)).map((m) => m[1]);

describe('AnatomyTable table layout', () => {
  it('renders a table with every column when parts use them', () => {
    const html = renderToStaticMarkup(
      <AnatomyTable
        layout="table"
        markerOrder={["label", "option"]}
        counts={{ label: 1, option: 3 }}
        parts={[
          { id: 'label', name: 'Label', description: 'Names the field.' },
          {
            id: 'option',
            name: 'Option',
            optional: true,
            component: { name: 'List Item', href: '/?path=/docs/list-item--docs' },
          },
        ]}
      />
    );
    expect(html).toContain('<table');
    expect(headers(html)).toEqual(['Item', 'Name', 'Description', 'Component', 'Optional']);
    expect(html).toContain('×3');
    expect(html).toContain('>Yes<');
    expect(html).toContain('href="/?path=/docs/list-item--docs"');
    expect(html).not.toContain('<ul');
    expect(html).toContain('aria-label="2, Option"');
  });

  it('drops the Component and Optional columns when no part uses them', () => {
    const html = renderToStaticMarkup(
      <AnatomyTable layout="table" parts={[{ id: 'label', name: 'Label' }]} counts={{ label: 0 }} />
    );
    expect(headers(html)).toEqual(['Item', 'Name', 'Description']);
    expect(html).toContain('Not shown');
    expect(html).toMatch(/<td[^>]*>1<\/td>/);
  });

  it('keeps the list layout by default', () => {
    const html = renderToStaticMarkup(<AnatomyTable parts={[{ id: 'label', name: 'Label' }]} />);
    expect(html).toContain('<ul');
    expect(html).not.toContain('<table');
  });
});
