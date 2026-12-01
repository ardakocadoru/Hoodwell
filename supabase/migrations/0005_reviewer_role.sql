-- Faz 2 · İkinci yetkili onayı için kontrol rolü (HW-PM-003 bölüm 3.1).
-- Yeni enum değeri eklendiği işlemde kullanılamadığı için tek başına ayrı bir migration'dır.

alter type public.staff_role add value if not exists 'problem_reviewer';
