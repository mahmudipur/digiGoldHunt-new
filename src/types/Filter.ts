export interface UserFilter {
  id: string;
  title?: string;
  categoryUri: string;
  source: 'incredible' | 'widget';
  useDigiPay: boolean;
  customProfit?: number;
  active: boolean;
  createdAt: number;
  filters?: {
    priceMin?: number;
    priceMax?: number;
    weightMin?: number;
    keyword?: string;
    sort?: 'profit' | 'price' | 'weight';
  };
}