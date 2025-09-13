import { UserFilter } from './Filter';

export type Language = 'en' | 'fa';

export interface UserSession {
  id: number;
  credit: number;             // in IRR
  maxProfit: number;          // percent (e.g., 15 = 15%)
  language: Language;
  filters: UserFilter[];
}