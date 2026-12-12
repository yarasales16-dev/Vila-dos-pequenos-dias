import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { Repository } from '../db/repository';
import { addItem, clampItem, drawOrder, fromCanvas, initialComposition, MAX_ITEMS, moveItem, toCanvas, CONTAINER_DEFS } from '../domain/terrarium';

describe('terrário', () => {
  it('mantém posições dentro da área útil', () => {
    expect(clampItem({ id: 'a', kind: 'seixo', x: -0.4, y: 1.7 })).toMatchObject({ x: 0, y: 1 });
    expect(moveItem({ id: 'a', kind: 'seixo', x: 0.98, y: 0.5 }, 0.1, 0)).toMatchObject({ x: 1, y: 0.5 });
    expect(clampItem({ id: 'a', kind: 'seixo', x: Number.NaN, y: 0.2 }).x).toBe(0.5);
  });

  it('converte entre coordenadas relativas e do desenho sem sair da área', () => {
    const area = CONTAINER_DEFS.pote.area;
    const { cx, cy } = toCanvas('pote', { x: 0.25, y: 0.5 });
    expect(cx).toBeCloseTo(area.x + area.w * 0.25);
    expect(fromCanvas('pote', cx, cy)).toEqual({ x: 0.25, y: 0.5 });
    expect(fromCanvas('pote', -500, 9999)).toEqual({ x: 0, y: 1 });
  });

  it('posição relativa preserva a composição ao trocar de recipiente', () => {
    const p = toCanvas('aquario', { x: 1, y: 0 });
    const a = CONTAINER_DEFS.aquario.area;
    expect(p).toEqual({ cx: a.x + a.w, cy: a.y });
  });

  it(`limita a ${MAX_ITEMS} objetos e ignora tipos desconhecidos`, () => {
    let items = initialComposition(0).items;
    for (let i = 0; i < 40; i++) items = addItem(items, 'seixo', `s${i}`);
    expect(items).toHaveLength(MAX_ITEMS);
    expect(addItem([], 'dragao', 'x')).toEqual([]);
  });

  it('desenha de trás para frente', () => {
    const order = drawOrder([
      { id: 'frente', kind: 'seixo', x: 0, y: 0.9 },
      { id: 'fundo', kind: 'seixo', x: 0, y: 0.1 },
    ]);
    expect(order.map((i) => i.id)).toEqual(['fundo', 'frente']);
  });

  it('persiste composição, iluminação e opções', async () => {
    const factory = new IDBFactory();
    let repo = await Repository.open('terr', factory);
    const c = { ...initialComposition(1), container: 'cupula' as const, lighting: 'noite' as const, rain: true, items: [{ id: 'i', kind: 'cristal', x: 0.3, y: 0.6 }] };
    await repo.putTerrarium(c);
    repo.close();
    repo = await Repository.open('terr', factory);
    expect((await repo.loadAll()).terrarium).toEqual(c);
  });
});
