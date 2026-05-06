export interface UserProfile {
  id: string;
  email: string;
  businessName: string;
  displayName?: string;
  createdAt: any;
}

export interface Product {
  id: string;
  userId: string;
  name: string;
  category: string;
  costPrice: number;
  sellingPrice: number;
  stock: number;
  stockThreshold?: number;
  createdAt: any;
}

export interface Sale {
  id: string;
  userId: string;
  productId: string;
  productName: string;
  quantity: number;
  totalPrice: number;
  profit: number;
  date: any;
}

export interface Notification {
  id: string;
  userId: string;
  type: 'low_stock' | 'milestone' | 'system';
  message: string;
  read: boolean;
  createdAt: any;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}
