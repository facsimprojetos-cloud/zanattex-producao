import { db, ctx } from '../estado.js';
import { h, chip, modal, ler, toast, msgErro, confirmar, opcoes, cadastros } from '../util.js';
import { DOMINIO_INTERNO } from '../config.js';

// Usuários (só administrador). Cada usuário pertence a UMA empresa e só enxerga os dados dela.
// O administrador não tem empresa e enxerga todas.
const PERFIS = [
  ['admin', 'Administrador (todas as empresas, inclusive usuários)'],
  ['gestao', 'Gestão (níveis do mês, corrige e exclui lançamentos)'],
  ['cadastros', 'Cadastros (operadores, células, funções, régua)'],
  ['producao', 'Produção (lança produção e intercorrências)'],
];
const interno = (email) => String(email || '').toLowerCase().endsWith('@' + DOMINIO_INTERNO);
const loginDe = (email) => interno(email) ? email.split('@')[0] : email;

export async function render(el) {
  const { empresas } = await cadastros(db);
  const nomeEmp = Object.fromEntries(empresas.map(e => [e.id, e.nome]));
  let usuarios = await ler(db.from('usuarios').select('*').order('ativo', { ascending: false }).order('nome'));
  if (ctx.foco) usuarios = usuarios.filter(u => u.empresa_id === ctx.foco || (u.perfis || []).includes('admin'));
  el.innerHTML = `
    <div class="cab"><div><h1>Usuários</h1><p>Cada usuário vê só a empresa dele. O <b>administrador</b> vê todas. Celulares e tablets da produção entram com <b>usuário e senha</b> criados aqui.</p></div>
      <button class="btn pri" id="novo">+ Novo usuário</button></div>
    <div class="tabela-wrap"><table><thead><tr><th>Nome</th><th>Login</th><th>Empresa</th><th>Perfis</th><th>Status</th><th></th></tr></thead>
      <tbody>${usuarios.map(u => `<tr><td class="forte">${h(u.nome || '')}</td>
        <td>${h(loginDe(u.email))} ${interno(u.email) ? chip('usuário e senha', 'info') : chip('e-mail')}</td>
        <td>${(u.perfis || []).includes('admin') ? chip('Todas', 'acento') : h(nomeEmp[u.empresa_id] || '')}</td>
        <td>${(u.perfis || []).map(p => chip(p, p === 'admin' ? 'acento' : '')).join(' ')}</td>
        <td>${u.ativo ? chip('Ativo', 'ok') : chip('Inativo', 'erro')}</td>
        <td style="white-space:nowrap"><button class="btn peq" data-ed="${u.usuario_id}">Editar</button>
          ${interno(u.email) ? `<button class="btn peq" data-senha="${u.usuario_id}">Redefinir senha</button>` : ''}
          ${String(u.email).toLowerCase() !== String(ctx.email || '').toLowerCase() ? `<button class="btn peq perigo" data-exc="${u.usuario_id}">Excluir</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
  const recarregar = () => render(el);
  const acha = (id) => usuarios.find(u => String(u.usuario_id) === id);
  el.querySelector('#novo').onclick = () => form(null, empresas, recarregar);
  el.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => form(acha(b.dataset.ed), empresas, recarregar));
  el.querySelectorAll('[data-senha]').forEach(b => b.onclick = () => senha(acha(b.dataset.senha)));
  el.querySelectorAll('[data-exc]').forEach(b => b.onclick = () => excluir(acha(b.dataset.exc), recarregar));
}

async function excluir(u, depois) {
  const login = loginDe(u.email);
  if (!await confirmar('Excluir usuário', `Excluir <b>${h(u.nome || login)}</b> (${h(login)})? O acesso deixa de existir. Os lançamentos já feitos continuam no histórico.`, 'Excluir', 'perigo')) return;
  const { error } = await db.rpc('excluir_usuario', { p_usuario_id: u.usuario_id });
  if (error) return toast(msgErro(error), 'erro');
  toast(`Usuário ${login} excluído.`, 'ok');
  depois();
}

function form(u, empresas, depois) {
  const sel = u?.perfis || ['producao'];
  modal({
    titulo: u ? `Editar ${u.nome || u.email}` : 'Novo usuário',
    corpo: `<form id="fu" class="grade">
      ${u ? `<div class="muted">Login: <b>${h(loginDe(u.email))}</b></div>` : `
        <div class="abas" id="tipo"><button type="button" class="ativo" data-t="int">Usuário e senha</button><button type="button" data-t="mail">E-mail</button></div>
        <label class="campo" id="lb-login">Usuário<input name="login" required autocapitalize="none" spellcheck="false" placeholder="ex.: giattex.manta"></label>
        <label class="campo" id="lb-senha">Senha (mín. 6)<input name="senha" type="text" minlength="6" autocomplete="off"></label>`}
      <label class="campo">Nome<input name="nome" value="${h(u?.nome || '')}" required></label>
      <label class="campo" id="lb-emp">Empresa<select name="empresa">${opcoes(empresas, u?.empresa_id ?? ctx.foco, 'nome')}</select></label>
      <div><b>Perfis</b>${PERFIS.map(([k, r]) => `<label style="display:block;margin:6px 0"><input type="checkbox" name="perfil" value="${k}" ${sel.includes(k) ? 'checked' : ''}> ${h(r)}</label>`).join('')}</div>
      ${u ? `<label><input type="checkbox" name="ativo" ${u.ativo ? 'checked' : ''}> Acesso ativo</label>` : ''}
    </form>`,
    aoAbrir: (m) => {
      const f = m.querySelector('#fu');
      const ajustaEmp = () => { m.querySelector('#lb-emp').style.display = f.querySelector('[value=admin]').checked ? 'none' : ''; };
      f.querySelectorAll('[name=perfil]').forEach(i => i.onchange = ajustaEmp); ajustaEmp();
      const tipo = m.querySelector('#tipo'); if (!tipo) return;
      tipo.querySelectorAll('button').forEach(b => b.onclick = () => {
        tipo.querySelectorAll('button').forEach(x => x.classList.toggle('ativo', x === b));
        const mail = b.dataset.t === 'mail';
        m.querySelector('#lb-login').firstChild.textContent = mail ? 'E-mail' : 'Usuário';
        f.login.placeholder = mail ? 'nome@empresa.com.br' : 'ex.: giattex.manta';
        m.querySelector('#lb-senha').style.display = mail ? 'none' : '';
      });
    },
    botoes: [{ texto: 'Cancelar' }, {
      texto: 'Salvar', classe: 'pri', acao: async (m) => {
        const f = m.querySelector('#fu'); if (!f.reportValidity()) return false;
        const perfis = [...f.querySelectorAll('[name=perfil]:checked')].map(i => i.value);
        if (!perfis.length) { toast('Marque ao menos um perfil.', 'erro'); return false; }
        const admin = perfis.includes('admin');
        const empresa = admin ? null : (f.empresa.value ? Number(f.empresa.value) : null);
        if (!admin && !empresa) { toast('Escolha a empresa do usuário.', 'erro'); return false; }
        if (u) {
          const souEu = String(u.email).toLowerCase() === String(ctx.email).toLowerCase();
          if (souEu && (!admin || !f.ativo.checked)) { toast('Você não pode remover o seu próprio acesso de administrador.', 'erro'); return false; }
          const { error } = await db.from('usuarios').update({ nome: f.nome.value.trim(), perfis, empresa_id: empresa, ativo: f.ativo.checked }).eq('usuario_id', u.usuario_id);
          if (error) { toast(msgErro(error), 'erro'); return false; }
          toast('Usuário salvo.', 'ok'); return depois();
        }
        const mail = m.querySelector('#tipo .ativo').dataset.t === 'mail';
        const login = f.login.value.trim();
        if (mail && !login.includes('@')) { toast('Informe um e-mail válido.', 'erro'); return false; }
        if (!mail && login.includes('@')) { toast('O usuário não pode ter @. Para e-mail, use a aba "E-mail".', 'erro'); return false; }
        if (!mail && f.senha.value.length < 6) { toast('A senha precisa ter pelo menos 6 caracteres.', 'erro'); return false; }
        const { data, error } = await db.rpc('criar_usuario', { p_login: login, p_nome: f.nome.value.trim(), p_perfis: perfis, p_empresa_id: empresa, p_senha: mail ? null : f.senha.value });
        if (error) { toast(msgErro(error), 'erro'); return false; }
        toast(data.interno ? `Usuário "${login.toLowerCase()}" criado.`
          : data.conta_existente ? 'Liberado. Este e-mail já tinha conta: entra com a senha que já usa.'
          : 'Liberado. A pessoa entra com o e-mail e a senha inicial 123456.', 'ok');
        depois();
      }
    }]
  });
}

function senha(u) {
  modal({
    titulo: `Redefinir senha · ${loginDe(u.email)}`,
    corpo: `<form id="fs" class="grade"><label class="campo">Nova senha (mín. 6)<input name="s" type="text" minlength="6" required autocomplete="off"></label></form>`,
    botoes: [{ texto: 'Cancelar' }, { texto: 'Redefinir', classe: 'pri', acao: async (m) => {
      const f = m.querySelector('#fs'); if (!f.reportValidity()) return false;
      const { error } = await db.rpc('redefinir_senha', { p_usuario_id: u.usuario_id, p_senha: f.s.value });
      if (error) { toast(msgErro(error), 'erro'); return false; }
      toast('Senha redefinida.', 'ok');
    } }]
  });
}
