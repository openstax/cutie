import { describe, expect, it } from 'vitest';
import { applyThemeVars, removeThemeVars } from './theme.js';

describe('theme', () => {
  it('sets each color as its custom property', () => {
    const container = document.createElement('div');
    applyThemeVars(container, { textColor: '#ff0', bgColor: '#000' });
    expect(container.style.getPropertyValue('--cutie-text')).toBe('#ff0');
    expect(container.style.getPropertyValue('--cutie-bg')).toBe('#000');
  });

  it('sets the color scheme native controls draw for, and removes it with the colors', () => {
    const container = document.createElement('div');
    applyThemeVars(container, { bgColor: '#000', colorScheme: 'dark' });
    expect(container.style.getPropertyValue('color-scheme')).toBe('dark');

    removeThemeVars(container);
    expect(container.style.getPropertyValue('color-scheme')).toBe('');
    expect(container.style.getPropertyValue('--cutie-bg')).toBe('');
  });

  it('leaves the color scheme to the stylesheet (light) when the theme doesn\'t say', () => {
    const container = document.createElement('div');
    applyThemeVars(container, { bgColor: '#fff' });
    expect(container.style.getPropertyValue('color-scheme')).toBe('');
  });
});
