export type ProductMode = 'bulk' | 'package';
export type StorageType = 'dry' | 'refrigerated' | 'frozen';

export interface ProductSummary {
  id: string;
  name: string;
  categoryId: number | string | null;
  categoryName: string | null;
  baseUnit: 'g' | 'ml' | 'un';
  controlMode: ProductMode;
  storageType: StorageType | null;
  active: boolean;
  activePresentations: number;
  presentationsWithoutCode: number;
  stock?: ProductStock;
}

export interface ProductStock {
  id: string;
  totalQuantity: number;
  status: 'sufficient' | 'below_minimum' | 'out_of_stock';
  minStock: number | null;
  locations: readonly { id: number; name: string; quantity: number }[];
}

export const productPageSize = 8;
const collator = new Intl.Collator('pt-BR');
const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');

export const categories = [
  { id: 1, name: 'Laticínios' }, { id: 2, name: 'Mercearia' }, { id: 3, name: 'Carnes' },
  { id: 4, name: 'Hortifrúti' }, { id: 5, name: 'Bebidas' },
] as const;

export const fixtureProducts: readonly ProductSummary[] = [
  ['1', 'Creme de leite', 1, 'g', 'bulk', 'dry', true, 3, 1],
  ['2', 'Leite integral', 1, 'ml', 'bulk', 'refrigerated', true, 2, 0],
  ['3', 'Leite condensado', 1, 'g', 'bulk', 'dry', true, 1, 0],
  ['4', 'Queijo muçarela', 1, 'g', 'package', 'refrigerated', true, 1, 0],
  ['5', 'Filé de frango', 3, 'g', 'package', 'frozen', true, 1, 0],
  ['6', 'Carne moída', 3, 'g', 'package', 'frozen', true, 1, 0],
  ['7', 'Tomate', 4, 'g', 'package', 'refrigerated', true, 1, 0],
  ['8', 'Cebola', 4, 'g', 'package', 'dry', true, 1, 0],
  ['9', 'Arroz branco', 2, 'g', 'bulk', 'dry', true, 2, 1],
  ['10', 'Feijão carioca', 2, 'g', 'bulk', 'dry', true, 1, 0],
  ['11', 'Óleo de soja', 2, 'ml', 'bulk', 'dry', true, 2, 0],
  ['12', 'Molho de tomate', 2, 'g', 'bulk', 'dry', true, 1, 0],
  ['13', 'Refrigerante lata', 5, 'un', 'bulk', 'refrigerated', true, 2, 0],
  ['14', 'Água mineral', 5, 'un', 'bulk', 'dry', true, 1, 0],
  ['15', 'Farinha de trigo', 2, 'g', 'bulk', 'dry', false, 0, 0],
].map(([id, name, categoryId, baseUnit, controlMode, storageType, active, activePresentations, presentationsWithoutCode]) => ({
  id: id as string, name: name as string, categoryId: categoryId as number,
  categoryName: categories.find(category => category.id === categoryId)?.name ?? '',
  baseUnit: baseUnit as ProductSummary['baseUnit'], controlMode: controlMode as ProductMode,
  storageType: storageType as StorageType, active: active as boolean,
  activePresentations: activePresentations as number, presentationsWithoutCode: presentationsWithoutCode as number,
}));

export function filterProducts(items: readonly ProductSummary[], filters: { q: string; category: string; mode: string; storage: string; status: string; low: boolean }) {
  const query = normalize(filters.q.trim());
  return items.filter(item => normalize(item.name).includes(query)
    && (!filters.category || String(item.categoryId) === filters.category)
    && (!filters.mode || item.controlMode === filters.mode)
    && (!filters.storage || item.storageType === filters.storage)
    && (!filters.status || item.active === (filters.status === 'ativos'))
    && (!filters.low || (item.active && (item.stock?.status === 'below_minimum' || item.stock?.status === 'out_of_stock'))))
    .sort((a, b) => collator.compare(a.name, b.name));
}
