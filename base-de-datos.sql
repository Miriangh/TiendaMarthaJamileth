-- Pegar TODO en Supabase > SQL Editor y pulsar Run (una sola vez)
create table public.productos (
  id uuid primary key default gen_random_uuid(),
  categoria text not null check (categoria in ('pijamas','perfumes')),
  nombre text not null,
  precio text not null default '',
  descripcion text not null default '',
  tallas text[] not null default '{}',
  foto text not null default '',
  creado timestamptz not null default now()
);
create table public.administradores (user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.productos enable row level security;
alter table public.administradores enable row level security;  -- sin permisos: nadie la modifica desde la página

create function public.es_admin() returns boolean
language sql security definer set search_path = '' as
$$ select exists (select 1 from public.administradores where user_id = auth.uid()) $$;

create policy "todos ven" on public.productos for select using (true);
create policy "admin crea" on public.productos for insert to authenticated with check (public.es_admin());
create policy "admin edita" on public.productos for update to authenticated using (public.es_admin()) with check (public.es_admin());
create policy "admin borra" on public.productos for delete to authenticated using (public.es_admin());

insert into storage.buckets (id, name, public) values ('fotos', 'fotos', true);
create policy "admin sube fotos" on storage.objects for insert to authenticated with check (bucket_id = 'fotos' and public.es_admin());

-- AVISOS (campanita) y CALIFICACIONES
create table public.avisos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (char_length(titulo) <= 80),
  mensaje text not null default '' check (char_length(mensaje) <= 300),
  creado timestamptz not null default now()
);
alter table public.avisos enable row level security;
create policy "todos ven avisos" on public.avisos for select using (true);
create policy "admin crea avisos" on public.avisos for insert to authenticated with check (public.es_admin());
create policy "admin borra avisos" on public.avisos for delete to authenticated using (public.es_admin());

create table public.calificaciones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  producto_id text not null,
  estrellas int not null check (estrellas between 1 and 5),
  comentario text not null default '' check (char_length(comentario) <= 500),
  nombre text not null default '' check (char_length(nombre) <= 40),
  creado timestamptz not null default now(),
  unique (user_id, producto_id)
);
alter table public.calificaciones enable row level security;
create policy "todos ven calificaciones" on public.calificaciones for select using (true);
create policy "cada clienta califica" on public.calificaciones for insert to authenticated with check (user_id = auth.uid());

-- DESPUÉS de crear TU cuenta en la página, ejecuta solo esta línea con tu correo (sin los dos guiones):
-- insert into public.administradores select id from auth.users where email = 'TU_CORREO';
