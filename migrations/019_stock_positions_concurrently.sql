CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_ops_reservation_inventory_status
ON app_ops.inventory_reservation (inventory_id, status)
INCLUDE (quantity);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_inventory_ledger_company_material_id
ON app.inventory_ledger (company_code, material_id, id)
INCLUDE (batch_no, warehouse_id, location_id, quantity);
