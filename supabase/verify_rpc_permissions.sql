select
  p.oid::regprocedure as signature,
  p.proname as function_name,
  has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_can_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'inventory_assert_sucursal_access',
    'inventory_suppliers_list',
    'inventory_purchases_list',
    'inventory_supplier_save',
    'inventory_supplier_delete'
  )
order by p.proname, p.oid::regprocedure;

select
  p.oid::regprocedure as signature,
  p.prosecdef as security_definer,
  pg_get_functiondef(p.oid) like '%current_tenant_id%' as includes_tenant_context
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname = 'inventory_assert_sucursal_access'
limit 1;
