import { describe, expect, it } from 'vitest';
import { Grid } from '../src/core/grid';
import { createEmbedScene } from '../src/ui/embed';
import { allowedParent } from '../src/ui/embed-messages';

describe('embed parent origins', () => {
  it.each(['https://ramiar-ch.github.io', 'http://localhost', 'http://localhost:5173', 'http://localhost:65535'])(
    'accepts %s', (origin) => expect(allowedParent(origin)).toBe(true),
  );

  it.each([
    '', 'null', '*', 'https://localhost:5173', 'http://127.0.0.1:4173', 'http://localhost.example',
    'http://localhost:65536', 'http://localhost:1234/path', 'http://ramiar-ch.github.io',
    'https://ramiar-ch.github.io.example', 'https://ramiar-ch.github.io:8443',
  ])('ignores %s', (origin) => expect(allowedParent(origin)).toBe(false));
});

describe('embed examples', () => {
  it.each([
    ['explicit', 'explicit'], ['polar', 'polar'], ['implicit', 'implicit'], ['animated', 'explicit'],
  ])('draws one %s example without a panel', (name, form) => {
    const scene = createEmbedScene(name);
    scene.init();
    expect(scene.state.expressions).toHaveLength(1);
    expect(scene.state.selected?.curve?.form).toBe(form);
    const grid = new Grid(160, 24);
    scene.draw(grid);
    const first = grid.toString();
    expect(grid.inks.filter((ink) => ink === 'accent').length).toBeGreaterThan(12);
    scene.update(0.5, 0.5);
    grid.clear();
    scene.draw(grid);
    expect(first !== grid.toString()).toBe(name === 'animated');
  });
});
