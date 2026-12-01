// Configuração pública do app (a chave publicável do Supabase é feita para ficar no front-end;
// a proteção dos dados é feita por login + RLS + funções com checagem de perfil e de empresa no banco).
export const SUPABASE_URL = 'https://swledaccsxcqpffjvtdh.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_CP90sN-553zB3BfUW05NTA_S5ZVPNrP';
export const SCHEMA = 'zanattex';
export const EMPRESA = 'ZANATTEX';
// Logins sem e-mail real (celulares/tablets da produção) viram <usuario>@zanattex.app
export const DOMINIO_INTERNO = 'zanattex.app';
