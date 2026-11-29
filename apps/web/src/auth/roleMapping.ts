import type { DemoRole } from '../types';
import type { RealRole } from './types';

export const realToUxRole: Record<RealRole, DemoRole> = {
  admin: 'SYSTEM_ADMIN',
  boss: 'SYSTEM_EXECUTIVE',
  finance_manager: 'SYSTEM_FINANCE_MANAGER',
  finance_cashier: 'SYSTEM_FINANCE_STAFF',
  purchase_manager: 'SYSTEM_PROCUREMENT_MANAGER',
  purchase_staff: 'SYSTEM_PROCUREMENT_STAFF',
  sales_manager: 'SYSTEM_SALES_MANAGER',
  sales_staff: 'SYSTEM_SALES_STAFF',
  layer_farm_manager: 'SYSTEM_FARM_LEADER',
  vet: 'SYSTEM_VETERINARIAN',
  feeder: 'SYSTEM_FARM_WORKER',
  warehouse: 'SYSTEM_SORTING_WORKER',
  external_affairs: 'SYSTEM_EXTERNAL_LIAISON',
  driver: 'SYSTEM_DRIVER',
  engineering: 'SYSTEM_MAINTENANCE',
};
