import { describe, expect, it } from 'vitest';
import {
  authThemeData,
  darkThemeData,
  lightThemeData,
  rimpoAccent,
  workspaceNavThemeData,
} from './themePalettes';

const channels = (hex: string): number[] =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);

const luminance = (hex: string): number => {
  const [r, g, b] = channels(hex).map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (a: string, b: string): number => {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
};

const themes = {
  light: lightThemeData,
  dark: darkThemeData,
  auth: authThemeData,
  workspaceNav: workspaceNavThemeData,
};
const brandVariants = ['Primary', 'Secondary', 'Success'] as const;
const surfaces = ['Background', 'Surface', 'SurfaceVariant'] as const;

describe.each(Object.entries(themes))('%s palette', (name, theme) => {
  it('keeps text at 4.5:1 on solid and soft fills, at rest, hovered and pressed', () => {
    const failing = brandVariants.flatMap((variant) => {
      const c = theme[variant];
      return [
        [c.OnMain, c.Main],
        [c.OnMain, c.MainHover],
        [c.OnMain, c.MainActive],
        [c.OnContainer, c.Container],
        [c.OnContainer, c.ContainerHover],
        [c.OnContainer, c.ContainerActive],
      ].filter(([text, fill]) => contrast(text, fill) < 4.5);
    });
    expect(failing).toEqual([]);
  });

  it('keeps text buttons (Main on a surface) at 4.5:1', () => {
    const failing = brandVariants.flatMap((variant) =>
      surfaces
        .map((surface) => [theme[variant].Main, theme[surface].Container])
        .filter(([text, fill]) => contrast(text, fill) < 4.5)
    );
    expect(failing).toEqual([]);
  });

  it('has no neutral grey, black or white secondary fill', () => {
    const { Main, Container, ContainerHover, ContainerActive } = theme.Secondary;
    [Main, Container, ContainerHover, ContainerActive].forEach((hex) => {
      expect(new Set(channels(hex)).size, `${name} ${hex}`).toBeGreaterThan(1);
    });
  });
});

it('keeps the mention badge readable', () => {
  expect(contrast(rimpoAccent.OnMain, rimpoAccent.Main)).toBeGreaterThanOrEqual(4.5);
});
