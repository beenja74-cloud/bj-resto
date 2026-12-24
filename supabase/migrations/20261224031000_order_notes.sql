-- Nota libre del pedido: instrucciones del cliente que no son productos.
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS notes text;
