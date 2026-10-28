-- Finanzas: cobros y gastos de cada proyecto.
--
-- Igual que las demás entidades: la fila guarda el movimiento completo en `datos` y gana la
-- edición más reciente (trigger `antes_de_sincronizar`). Sin borrado físico (`datos.eliminadoEn`).
-- El monto acordado del proyecto viaja dentro de `proyectos.datos.presupuesto`: no requiere cambios.

create table public.movimientos (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  datos jsonb not null,
  updated_at timestamptz not null,
  servidor_en timestamptz not null default clock_timestamp()
);
create index movimientos_user_servidor_en on public.movimientos (user_id, servidor_en);

create trigger antes_de_sincronizar
  before insert or update on public.movimientos
  for each row execute function public.antes_de_sincronizar();

alter table public.movimientos enable row level security;
create policy "ver lo propio" on public.movimientos
  for select to authenticated using (user_id = (select auth.uid()));
create policy "crear lo propio" on public.movimientos
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "editar lo propio" on public.movimientos
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.movimientos from anon;
revoke delete, truncate on public.movimientos from authenticated;

alter publication supabase_realtime add table public.movimientos;
