import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { Presentation } from '../src/presentation';
import { labelLines } from '../src/label-card';

beforeEach(() => { vi.stubGlobal('DOMParser', DOMParser); vi.stubGlobal('XMLSerializer', XMLSerializer); });

describe('animation labels with a heading, lines and a moved card', () => {
  it('keeps the heading, the new lines and the shift through saving and opening', () => {
    const document = Presentation.create();
    document.setLabels([
      { title: 'Krakova hola', text: '1752 m\nVstup do jaskyne\n\nPriepast 120 m', icon: 'peak', position: [-400000, -1200000, 1752], from: 0, to: 0, offset: [40, -25] },
      { text: 'Plain', icon: 'none', position: [0, 0, 0], from: 0, to: 0 },
    ]);
    const xml = document.xml();
    expect(xml).toContain('dx="40"');
    expect(xml).not.toMatch(/text="1752 m\n/);
    const [first, second] = Presentation.parse(xml).labels();
    expect(first.title).toBe('Krakova hola');
    expect(first.text).toBe('1752 m\nVstup do jaskyne\n\nPriepast 120 m');
    expect(first.offset).toEqual([40, -25]);
    expect(second.title).toBeUndefined();
    expect(second.offset).toBeUndefined();
    expect(xml.match(/<LochJsLabel[^>]*text="Plain"[^>]*>/)?.[0]).not.toMatch(/title=|dx=/);
  });

  it('splits the text into tidy lines', () => {
    expect(labelLines('\n  Prva   riadka \r\n\r\nTretia\n\n')).toEqual(['Prva riadka', '', 'Tretia']);
    expect(labelLines(Array.from({ length: 12 }, (_, i) => `r${i}`).join('\n'))).toHaveLength(8);
    expect(labelLines('')).toEqual([]);
  });
});
