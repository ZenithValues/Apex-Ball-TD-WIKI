import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { iconText } from './IconText';

describe('shared Coolicon labels', () => {
  it('renders legacy icon glyphs using the shared icon component', () => {
    const html = renderToStaticMarkup(<span>{iconText('💎 Gems')}</span>);
    expect(html).toContain('cool-icon');
    expect(html).toContain('Gems');
    expect(html).not.toContain('💎');
  });
  it('preserves non-icon text and values', () => {
    expect(iconText('1.2M')).toBe('1.2M');
    expect(iconText(42)).toBe(42);
    expect(iconText(null)).toBeNull();
  });
});
