export type GroceryItem = {
  id: string;
  name: string;
  purchased: boolean;
  removing?: boolean;
};

export type Store = {
  id: string;
  name: string;
  items: GroceryItem[];
};

export type StoreSummary = {
  id: string;
  name: string;
  itemCount: number;
  purchasedCount: number;
};

export type GroceryItemWithStore = GroceryItem & {
  storeId: string;
  storeName: string;
};
