import type { ContainerKind, TerrariumComposition, TerrariumItem } from './types';

export const MAX_ITEMS = 24;

export type CatalogCategory = 'planta' | 'pedra' | 'objeto';

export interface CatalogEntry {
  kind: string;
  label: string;
  category: CatalogCategory;
  /** Largura e altura em unidades do desenho (viewBox do terrário). */
  w: number;
  h: number;
}

export const CATALOG: CatalogEntry[] = [
  { kind: 'musgo', label: 'Musgo', category: 'planta', w: 70, h: 26 },
  { kind: 'samambaia', label: 'Samambaia', category: 'planta', w: 70, h: 70 },
  { kind: 'suculenta', label: 'Suculenta', category: 'planta', w: 44, h: 32 },
  { kind: 'fitonia', label: 'Fitônia', category: 'planta', w: 52, h: 42 },
  { kind: 'cacto', label: 'Cacto', category: 'planta', w: 30, h: 64 },
  { kind: 'hera', label: 'Hera', category: 'planta', w: 56, h: 80 },
  { kind: 'seixo', label: 'Seixo', category: 'pedra', w: 34, h: 18 },
  { kind: 'pedra-alta', label: 'Pedra alta', category: 'pedra', w: 34, h: 48 },
  { kind: 'cristal', label: 'Cristal', category: 'pedra', w: 26, h: 38 },
  { kind: 'cogumelo', label: 'Cogumelo', category: 'objeto', w: 28, h: 30 },
  { kind: 'casinha', label: 'Casinha de cerâmica', category: 'objeto', w: 44, h: 46 },
  { kind: 'lanterna', label: 'Lanterna', category: 'objeto', w: 22, h: 44 },
  { kind: 'caracol', label: 'Caracol', category: 'objeto', w: 32, h: 22 },
  { kind: 'banquinho', label: 'Banquinho', category: 'objeto', w: 40, h: 24 },
];

export const catalogEntry = (kind: string) => CATALOG.find((c) => c.kind === kind);

export interface ContainerDef {
  kind: ContainerKind;
  label: string;
  /** Área útil no viewBox 0 0 400 400 — onde a base dos objetos pode ficar. */
  area: { x: number; y: number; w: number; h: number };
}

export const CONTAINER_DEFS: Record<ContainerKind, ContainerDef> = {
  pote: { kind: 'pote', label: 'Pote redondo', area: { x: 100, y: 268, w: 200, h: 56 } },
  cupula: { kind: 'cupula', label: 'Cúpula de vidro', area: { x: 100, y: 300, w: 200, h: 30 } },
  aquario: { kind: 'aquario', label: 'Caixa de vidro', area: { x: 78, y: 262, w: 244, h: 40 } },
};

export const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5);

export function clampItem(item: TerrariumItem): TerrariumItem {
  return { ...item, x: clamp01(item.x), y: clamp01(item.y) };
}

export function moveItem(item: TerrariumItem, dx: number, dy: number): TerrariumItem {
  return clampItem({ ...item, x: item.x + dx, y: item.y + dy });
}

/** Converte posição relativa em coordenadas do desenho. */
export function toCanvas(container: ContainerKind, item: Pick<TerrariumItem, 'x' | 'y'>) {
  const { area } = CONTAINER_DEFS[container];
  return { cx: area.x + clamp01(item.x) * area.w, cy: area.y + clamp01(item.y) * area.h };
}

export function fromCanvas(container: ContainerKind, cx: number, cy: number) {
  const { area } = CONTAINER_DEFS[container];
  return { x: clamp01((cx - area.x) / area.w), y: clamp01((cy - area.y) / area.h) };
}

export function canAdd(items: TerrariumItem[]): boolean {
  return items.length < MAX_ITEMS;
}

export function addItem(items: TerrariumItem[], kind: string, id: string): TerrariumItem[] {
  if (!canAdd(items) || !catalogEntry(kind)) return items;
  // Espalha novos objetos para não empilhar tudo no mesmo ponto.
  const offset = ((items.length * 37) % 70) / 100;
  return [...items, { id, kind, x: clamp01(0.15 + offset), y: 0.8 }];
}

/** Ordena de trás para frente: objetos mais baixos (y maior) são desenhados por cima. */
export function drawOrder(items: TerrariumItem[]): TerrariumItem[] {
  return [...items].sort((a, b) => a.y - b.y);
}

export function initialComposition(now: number): TerrariumComposition {
  return {
    id: 'main',
    container: 'pote',
    lighting: 'dia',
    rain: false,
    animations: true,
    updatedAt: now,
    items: [
      { id: 'inicial-musgo', kind: 'musgo', x: 0.5, y: 0.95 },
      { id: 'inicial-samambaia', kind: 'samambaia', x: 0.3, y: 0.7 },
      { id: 'inicial-pedra', kind: 'pedra-alta', x: 0.68, y: 0.75 },
      { id: 'inicial-cogumelo', kind: 'cogumelo', x: 0.82, y: 0.9 },
      { id: 'inicial-seixo', kind: 'seixo', x: 0.15, y: 0.92 },
    ],
  };
}
