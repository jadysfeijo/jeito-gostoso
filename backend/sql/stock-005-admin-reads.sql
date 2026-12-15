-- API-STOCK-ADMIN-READS-v0-15-0: administrator-only stock read RPCs.
BEGIN;

CREATE OR REPLACE FUNCTION public.jg_admin_stock(
  p_category_id uuid DEFAULT NULL,
  p_location_id uuid DEFAULT NULL,
  p_storage_type text DEFAULT NULL,
  p_below_minimum boolean DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE result jsonb;
BEGIN
  IF public.jg_is_admin() IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Administrator privileges required' USING ERRCODE = '42501';
  END IF;
  IF p_storage_type IS NOT NULL AND p_storage_type NOT IN ('dry','refrigerated','frozen') THEN
    RAISE EXCEPTION 'Invalid storage type' USING ERRCODE = '22023';
  END IF;
  SELECT jsonb_build_object('items', coalesce(jsonb_agg(x.item ORDER BY lower(x.name), x.product_id), '[]'::jsonb)) INTO result
  FROM (
    SELECT p.name, p.id product_id,
      jsonb_build_object(
        'id', p.id, 'name', p.name, 'categoryId', p.category_id,
        'categoryName', c.name, 'baseUnit', p.base_unit, 'controlMode', p.control_mode,
        'storageType', p.storage_type, 'minStock', p.min_stock,
        'totalQuantity', coalesce(b.total_quantity, 0),
        'status', CASE WHEN coalesce(b.total_quantity,0) = 0 THEN 'out_of_stock'
          WHEN p.min_stock IS NOT NULL AND coalesce(b.total_quantity,0) < p.min_stock THEN 'below_minimum'
          ELSE 'sufficient' END,
        'locations', coalesce(b.locations, '[]'::jsonb),
        'lots', CASE WHEN p.control_mode = 'bulk' THEN coalesce(b.lots, '[]'::jsonb) ELSE '[]'::jsonb END,
        'packages', CASE WHEN p.control_mode = 'package' THEN coalesce(b.packages, '[]'::jsonb) ELSE '[]'::jsonb END
      ) item
    FROM public.products p
    LEFT JOIN public.product_categories c ON c.id = p.category_id
    LEFT JOIN LATERAL (
      SELECT coalesce(sum(q.quantity),0)::bigint total_quantity,
        coalesce((SELECT jsonb_agg(jsonb_build_object('id', z.location_id, 'name', z.location_name, 'storageType', z.storage_type, 'quantity', z.quantity) ORDER BY lower(z.location_name), z.location_id) FROM (
          SELECT l.id location_id, l.name location_name, l.storage_type, sum(lot.quantity)::bigint quantity
          FROM public.stock_lots lot JOIN public.storage_locations l ON l.id=lot.location_id
          WHERE lot.product_id=p.id AND lot.quantity>0 AND l.active GROUP BY l.id,l.name,l.storage_type
          UNION ALL
          SELECT l.id, l.name, l.storage_type, sum(sp.quantity)::bigint
          FROM public.stock_packages sp JOIN public.storage_locations l ON l.id=sp.location_id
          WHERE sp.product_id=p.id AND sp.status='in_stock' AND l.active GROUP BY l.id,l.name,l.storage_type
        ) z WHERE (p_location_id IS NULL OR z.location_id=p_location_id) AND (p_storage_type IS NULL OR z.storage_type=p_storage_type)), '[]'::jsonb) locations,
        coalesce((SELECT jsonb_agg(jsonb_build_object('id',lot.id,'locationId',lot.location_id,'locationName',l.name,'expiryDate',lot.expiry_date,'quantity',lot.quantity) ORDER BY lot.expiry_date NULLS LAST,lot.received_at,lot.id) FROM public.stock_lots lot JOIN public.storage_locations l ON l.id=lot.location_id WHERE lot.product_id=p.id AND lot.quantity>0 AND l.active AND (p_location_id IS NULL OR lot.location_id=p_location_id) AND (p_storage_type IS NULL OR l.storage_type=p_storage_type)), '[]'::jsonb) lots,
        coalesce((SELECT jsonb_agg(jsonb_build_object('id',sp.id,'code',sp.code,'locationId',sp.location_id,'locationName',l.name,'quantity',sp.quantity,'expiryDate',sp.expiry_date,'status',sp.status) ORDER BY sp.code) FROM public.stock_packages sp JOIN public.storage_locations l ON l.id=sp.location_id WHERE sp.product_id=p.id AND sp.status='in_stock' AND l.active AND (p_location_id IS NULL OR sp.location_id=p_location_id) AND (p_storage_type IS NULL OR l.storage_type=p_storage_type)), '[]'::jsonb) packages
      FROM (
        SELECT lot.quantity FROM public.stock_lots lot JOIN public.storage_locations l ON l.id=lot.location_id WHERE lot.product_id=p.id AND lot.quantity>0 AND l.active AND (p_location_id IS NULL OR lot.location_id=p_location_id) AND (p_storage_type IS NULL OR l.storage_type=p_storage_type)
        UNION ALL SELECT sp.quantity FROM public.stock_packages sp JOIN public.storage_locations l ON l.id=sp.location_id WHERE sp.product_id=p.id AND sp.status='in_stock' AND l.active AND (p_location_id IS NULL OR sp.location_id=p_location_id) AND (p_storage_type IS NULL OR l.storage_type=p_storage_type)
      ) q
    ) b ON true
    WHERE p.active AND (p_category_id IS NULL OR p.category_id=p_category_id)
      AND (p_below_minimum IS NULL OR (p_below_minimum AND p.min_stock IS NOT NULL AND coalesce(b.total_quantity,0)<p.min_stock) OR (NOT p_below_minimum AND NOT (p.min_stock IS NOT NULL AND coalesce(b.total_quantity,0)<p.min_stock)))
  ) x;
  RETURN result;
END; $$;

CREATE OR REPLACE FUNCTION public.jg_admin_stock_movements(
  p_from timestamptz DEFAULT NULL, p_to timestamptz DEFAULT NULL, p_kind text DEFAULT NULL,
  p_product_id uuid DEFAULT NULL, p_location_id uuid DEFAULT NULL, p_employee_id uuid DEFAULT NULL,
  p_destination_id uuid DEFAULT NULL, p_divergence boolean DEFAULT NULL,
  p_page integer DEFAULT 1, p_page_size integer DEFAULT 25
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE result jsonb; total_count integer;
BEGIN
  IF public.jg_is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Administrator privileges required' USING ERRCODE='42501'; END IF;
  IF p_kind IS NOT NULL AND p_kind NOT IN ('receipt','withdrawal','transfer','discard','adjust_in','adjust_out') THEN RAISE EXCEPTION 'Invalid movement type' USING ERRCODE='22023'; END IF;
  IF p_page < 1 OR p_page_size < 1 OR p_page_size > 100 THEN RAISE EXCEPTION 'Invalid pagination' USING ERRCODE='22023'; END IF;
  SELECT count(*)::int INTO total_count FROM public.stock_movements m
    WHERE (p_from IS NULL OR m.created_at >= p_from) AND (p_to IS NULL OR m.created_at < p_to)
      AND (p_kind IS NULL OR m.kind=p_kind) AND (p_employee_id IS NULL OR m.employee_id=p_employee_id) AND (p_destination_id IS NULL OR m.destination_id=p_destination_id)
      AND (p_product_id IS NULL OR EXISTS (SELECT 1 FROM public.stock_movement_items i WHERE i.movement_id=m.id AND i.product_id=p_product_id))
      AND (p_location_id IS NULL OR EXISTS (SELECT 1 FROM public.stock_movement_items i WHERE i.movement_id=m.id AND (i.from_location_id=p_location_id OR i.to_location_id=p_location_id)))
      AND (p_divergence IS NULL OR (EXISTS (SELECT 1 FROM public.stock_movement_items i WHERE i.movement_id=m.id AND i.shortfall_quantity>0) = p_divergence));
  SELECT jsonb_build_object('items', coalesce(jsonb_agg(jsonb_build_object('id',m.id,'type',m.kind,'createdAt',m.created_at,'employeeId',m.employee_id,'employeeName',e.display_name,'destinationId',m.destination_id,'destinationName',d.name,'reason',m.reason,'note',m.note,'hasDivergence',EXISTS(SELECT 1 FROM public.stock_movement_items di WHERE di.movement_id=m.id AND di.shortfall_quantity>0),'itemCount',(SELECT count(*) FROM public.stock_movement_items ci WHERE ci.movement_id=m.id)) ORDER BY m.created_at DESC,m.id DESC), '[]'::jsonb), 'page',p_page, 'pageSize',p_page_size, 'total',total_count) INTO result
  FROM (SELECT * FROM public.stock_movements m
    WHERE (p_from IS NULL OR m.created_at >= p_from) AND (p_to IS NULL OR m.created_at < p_to) AND (p_kind IS NULL OR m.kind=p_kind) AND (p_employee_id IS NULL OR m.employee_id=p_employee_id) AND (p_destination_id IS NULL OR m.destination_id=p_destination_id)
      AND (p_product_id IS NULL OR EXISTS (SELECT 1 FROM public.stock_movement_items i WHERE i.movement_id=m.id AND i.product_id=p_product_id)) AND (p_location_id IS NULL OR EXISTS (SELECT 1 FROM public.stock_movement_items i WHERE i.movement_id=m.id AND (i.from_location_id=p_location_id OR i.to_location_id=p_location_id))) AND (p_divergence IS NULL OR (EXISTS (SELECT 1 FROM public.stock_movement_items i WHERE i.movement_id=m.id AND i.shortfall_quantity>0)=p_divergence))
    ORDER BY m.created_at DESC,m.id DESC OFFSET (p_page-1)*p_page_size LIMIT p_page_size) m
    LEFT JOIN public.employees e ON e.id=m.employee_id LEFT JOIN public.withdrawal_destinations d ON d.id=m.destination_id;
  RETURN result;
END; $$;

CREATE OR REPLACE FUNCTION public.jg_admin_stock_movement(p_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE result jsonb;
BEGIN
  IF public.jg_is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Administrator privileges required' USING ERRCODE='42501'; END IF;
  SELECT jsonb_build_object('id',m.id,'type',m.kind,'createdAt',m.created_at,'employeeId',m.employee_id,'employeeName',e.display_name,'terminalId',m.terminal_id,'destinationId',m.destination_id,'destinationName',d.name,'reason',m.reason,'note',m.note,'items',coalesce((SELECT jsonb_agg(jsonb_build_object('id',i.id,'productId',i.product_id,'productName',p.name,'presentationId',i.presentation_id,'lotId',i.lot_id,'packageId',i.package_id,'fromLocationId',i.from_location_id,'toLocationId',i.to_location_id,'requestedQuantity',i.requested_quantity,'appliedQuantity',i.applied_quantity,'difference',i.shortfall_quantity,'purchaseValueCents',i.purchase_value_cents,'expiryDate',i.expiry_date) ORDER BY i.id) FROM public.stock_movement_items i JOIN public.products p ON p.id=i.product_id WHERE i.movement_id=m.id),'[]'::jsonb)) INTO result
  FROM public.stock_movements m LEFT JOIN public.employees e ON e.id=m.employee_id LEFT JOIN public.withdrawal_destinations d ON d.id=m.destination_id WHERE m.id=p_id;
  IF result IS NULL THEN RETURN NULL; END IF;
  RETURN result;
END; $$;

REVOKE ALL ON FUNCTION public.jg_admin_stock(uuid,uuid,text,boolean), public.jg_admin_stock_movements(timestamptz,timestamptz,text,uuid,uuid,uuid,uuid,boolean,integer,integer), public.jg_admin_stock_movement(uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.jg_admin_stock(uuid,uuid,text,boolean), public.jg_admin_stock_movements(timestamptz,timestamptz,text,uuid,uuid,uuid,uuid,boolean,integer,integer), public.jg_admin_stock_movement(uuid) TO authenticated;
COMMIT;
