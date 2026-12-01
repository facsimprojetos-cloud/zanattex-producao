// Estado compartilhado (cliente do Supabase, usuário logado e empresa em foco).
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY, SCHEMA } from './config.js';

export const db = createClient(SUPABASE_URL, SUPABASE_KEY, {
  db: { schema: SCHEMA },
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

// empresaId: empresa do usuário (null para o administrador)
// foco: empresa escolhida no menu (administrador pode trocar; demais ficam presos à sua)
export const ctx = { usuario: null, perfis: [], nome: '', email: '', empresaId: null, empresaNome: '', foco: null };

export const ehAdmin = () => ctx.perfis.includes('admin');
export function tem(perfil) { return ehAdmin() || ctx.perfis.includes(perfil); }

// Filtro de empresa para consultas: o banco já bloqueia outras empresas (RLS);
// este filtro só restringe a visão do administrador à empresa escolhida.
export function filtrarEmpresa(q, coluna = 'empresa_id') {
  return ctx.foco ? q.eq(coluna, ctx.foco) : q;
}
