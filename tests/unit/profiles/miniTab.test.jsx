/** The small picture of a profile shows the background that profile really has. */
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { MiniTab } from '../../../app/components/profiles/MiniTab';

const draw = (canvasBg, isDark = true) => render(
  <MiniTab look={{ isDark, accent: 'Blueberry', cardStyle: 'glass', canvasBg }} map={[]} />,
).container.firstChild;
const page = (tab) => tab.style.getPropertyValue('--mini-page');

describe('MiniTab', () => {
  it('draws plain and motion as they are', () => {
    expect(page(draw({ type: 'solid' }))).toContain('radial-gradient');
    const moving = draw({ type: 'orb' });
    expect(page(moving)).toBe('#060608');
    expect(moving.dataset.moving).toBe('true');
  });

  it('shows a photo small, a link as it is and the default picture', () => {
    const src = (bg) => draw(bg).querySelector('img')?.getAttribute('src');
    expect(src({ type: 'photo', url: 'https://images.unsplash.com/a?w=2560&q=80' })).toBe('https://images.unsplash.com/a?w=640&q=80');
    expect(src({ type: 'custom', url: 'https://x.test/a.jpg' })).toBe('https://x.test/a.jpg');
    expect(src({ type: 'default' })).toBeTruthy();
  });
});
