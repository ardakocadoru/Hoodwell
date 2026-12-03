-- Faz 2 · Kayıt olma ve iki seviyeli kimlik (HW-RES-001 TR-05)
-- Seviye 1 (temel): e-posta ve şifreyle kayıt; bildirim, harita ve kesinti takibi.
-- Seviye 2 (doğrulanmış): e-Devlet ile doğrulanmış kullanıcı; resmî dilekçe ve oylama gibi ileride gelecek işlemler için.
-- e-Devlet bağlantısı kurum anlaşması gerektirdiği için bu migration yalnızca alanı ve kuralı hazırlar.
-- Açık kayıt Supabase panelinde (Authentication → Sign In / Providers) açılana kadar yalnızca davetle hesap açılır.

alter table public.profiles
  add column identity_tier text not null default 'basic' check (identity_tier in ('basic', 'verified')),
  add column verified_at   timestamptz;

grant select (identity_tier, verified_at) on public.profiles to authenticated;

-- Kayıt olan kullanıcının profili, kayıt sırasında verdiği ad ve mahalleyle oluşturulur.
-- Bilgi eksik ya da geçersizse profil oluşturulmaz (hesap hiçbir veriye erişemez) ama kayıt engellenmez;
-- tetikleyicideki bir hata Supabase'de kaydın tamamını düşürür.
create or replace function private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text := nullif(trim(new.raw_user_meta_data ->> 'full_name'), '');
  v_hood text := nullif(trim(new.raw_user_meta_data ->> 'neighbourhood_id'), '');
begin
  if v_name is null or v_hood is null or char_length(v_name) not between 2 and 80
     or not exists (select 1 from public.neighbourhoods where id = v_hood) then
    return new;
  end if;

  insert into public.profiles (id, full_name, neighbourhood_id)
  values (new.id, v_name, v_hood)
  on conflict (id) do nothing;
  return new;
exception when others then
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function private.handle_new_user();
