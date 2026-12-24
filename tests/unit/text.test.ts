import { describe, expect, it } from 'vitest';
import { excerptOf, postIdFromPath, postPath, searchTokens, slugify } from '../../src/data/text.js';

describe('direcciones', () => {
  it('conserva la URL de Blogger en ida y vuelta', () => {
    for (const p of ['/2026/01/una-entrada.html', '/2025/12/reloj_23.html', '/2024/07/2024-07-nota.html']) expect(postPath(postIdFromPath(p))).toBe(p);
  });
  it('crea slugs limpios en español', () => {
    expect(slugify('¿Qué es la Química? ¡Año nuevo!')).toBe('que-es-la-quimica-ano-nuevo');
    expect(slugify('***')).toBe('entrada');
    expect(slugify('a'.repeat(200)).length).toBeLessThanOrEqual(80);
  });
});
describe('búsqueda', () => {
  it('encuentra por prefijo, sin tildes', () => {
    const t = searchTokens('Exploración de Júpiter', ['Astronomía']);
    expect(t).toEqual(expect.arrayContaining(['jup', 'jupiter', 'astro', 'exploracion']));
    expect(t).not.toContain('de');
  });
});
it('resume sin cortar palabras', () => { expect(excerptOf('uno dos tres cuatro', 10)).toBe('uno dos…'); });
