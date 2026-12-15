import { categories, type ProductMode, type StorageType } from './product-list-model';

export type StockStatus = 'sufficient' | 'below_minimum' | 'out_of_stock';
export interface StockLocation { id: number; name: string; storageType: StorageType; quantity: number; lots: StockLot[]; packages: StockPackage[] }
export interface StockLot { id: number; receivedAt: string; expiry: string | null; quantity: number }
export interface StockPackage { id: number; code: string; receivedAt: string; receivedBy: string; expiry: string | null; quantity: number }
export interface StockItem {
  id: string; name: string; categoryId: number; categoryName: string; baseUnit: 'g'|'ml'|'un'; controlMode: ProductMode;
  storageType: StorageType; minStock: number | null; totalQuantity: number; status: StockStatus; locations: StockLocation[];
}

export const stockCategories = categories;
export const stockLocations = [
  { id: 1, name: 'Câmara fria', storageType: 'refrigerated' as StorageType },
  { id: 2, name: 'Freezer 1', storageType: 'frozen' as StorageType },
  { id: 3, name: 'Freezer 2', storageType: 'frozen' as StorageType },
  { id: 4, name: 'Estoque seco', storageType: 'dry' as StorageType },
  { id: 5, name: 'Prateleira da cozinha', storageType: 'dry' as StorageType },
];

type SeedProduct = Omit<StockItem, 'totalQuantity'|'status'|'locations'>;
const products: SeedProduct[] = [
  ['1','Creme de leite',1,'g','bulk','dry',2000], ['2','Leite integral',1,'ml','bulk','refrigerated',12000],
  ['3','Leite condensado',1,'g','bulk','dry',1185], ['4','Queijo muçarela',1,'g','package','refrigerated',3000],
  ['5','Filé de frango',3,'g','package','frozen',5000], ['6','Carne moída',3,'g','package','frozen',null],
  ['7','Tomate',4,'g','package','refrigerated',2000], ['8','Cebola',4,'g','package','dry',null],
  ['9','Arroz branco',2,'g','bulk','dry',10000], ['10','Feijão carioca',2,'g','bulk','dry',5000],
  ['11','Óleo de soja',2,'ml','bulk','dry',null], ['12','Molho de tomate',2,'g','bulk','dry',null],
  ['13','Refrigerante lata',5,'un','bulk','refrigerated',24], ['14','Água mineral',5,'un','bulk','dry',24],
].map(([id,name,categoryId,baseUnit,controlMode,storageType,minStock]) => ({
  id: id as string, name: name as string, categoryId: categoryId as number,
  categoryName: stockCategories.find(c => c.id === categoryId)?.name ?? '', baseUnit: baseUnit as SeedProduct['baseUnit'],
  controlMode: controlMode as ProductMode, storageType: storageType as StorageType, minStock: minStock as number|null,
}));

const lot = (id:number, locationId:number, quantity:number, expiry:string|null, receivedAt:string): StockLot & { locationId:number } => ({ id, locationId, quantity, expiry, receivedAt });
const pack = (id:number, locationId:number, productId:string, quantity:number, expiry:string|null, receivedAt:string): StockPackage & { locationId:number; productId:string } => ({ id, locationId, productId, quantity, expiry, receivedAt, code: `JG-${String(id).padStart(6,'0')}`, receivedBy: id % 2 ? 'Marta Lima' : 'Carlos Menezes' });
const lots = [
  [1,'4','2700','2027-01-20','2026-11-28'],[1,'4','2300','2027-03-10','2026-12-09'],[1,'5','400',null,'2026-12-01'],
  [2,'1','9000','2026-12-20','2026-12-10'],[3,'4','1975','2027-06-01','2026-12-03'],[9,'4','15000',null,'2026-11-20'],[9,'4','15000','2027-08-01','2026-12-09'],[11,'4','9000',null,'2026-12-04'],[12,'5','3400','2027-02-15','2026-12-06'],[13,'1','48','2027-05-30','2026-12-07'],[14,'4','12',null,'2026-12-01'],
].map((x,i) => lot(i+1, Number(x[1]), Number(x[2]), x[3] === null ? null : String(x[3]), String(x[4]))).map((x,i) => ({ ...x, productId: String([1,1,1,2,3,9,9,11,12,13,14][i]) }));
const packages = [pack(115,4,'7',3000,null,'2026-12-05'), pack(118,1,'4',1240,'2026-12-18','2026-12-06'), pack(119,1,'4',1185,'2026-12-21','2026-12-09'), pack(120,2,'5',2000,'2027-01-15','2026-12-09'), pack(121,2,'5',1850,'2027-01-15','2026-12-09'), pack(122,3,'5',2100,'2027-01-22','2026-12-10'), pack(123,3,'6',1000,'2027-01-05','2026-12-10')];

function fixtureItems(): StockItem[] {
  return products.map(product => {
    const entries = [...lots.filter(x => x.productId === product.id), ...packages.filter(x => x.productId === product.id)].map(x => ({ ...x }));
    const byLocation = stockLocations.map(location => {
      const locationLots = entries.filter(x => 'receivedAt' in x && x.locationId === location.id && !('code' in x)) as StockLot[];
      const locationPackages = entries.filter(x => 'code' in x && x.locationId === location.id) as unknown as StockPackage[];
      return { ...location, quantity: [...locationLots, ...locationPackages].reduce((sum,x) => sum + x.quantity, 0), lots: locationLots, packages: locationPackages };
    }).filter(location => location.quantity > 0);
    const totalQuantity = byLocation.reduce((sum, location) => sum + location.quantity, 0);
    const status: StockStatus = totalQuantity === 0 ? 'out_of_stock' : product.minStock !== null && totalQuantity < product.minStock ? 'below_minimum' : 'sufficient';
    return { ...product, totalQuantity, status, locations: byLocation };
  });
}

export const fixtureStock = fixtureItems();
export const statusLabel = (status: StockStatus) => ({ sufficient: 'Suficiente', below_minimum: 'Abaixo do mínimo', out_of_stock: 'Sem estoque' }[status]);
export const unitLabel = (unit: StockItem['baseUnit']) => unit === 'g' ? 'g' : unit === 'ml' ? 'ml' : 'un';
