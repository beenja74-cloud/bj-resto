-- Instrucción libre por producto, visible en la comanda de cocina/barra.
ALTER TABLE public.order_lines
  ADD COLUMN IF NOT EXISTS note text;
