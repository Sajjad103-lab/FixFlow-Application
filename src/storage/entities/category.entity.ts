export interface Category {
  id: number;
  name: string;
  description: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}
export type NewCategory = Omit<Category, 'id'>;
