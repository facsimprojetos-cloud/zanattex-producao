import { db, ctx, filtrarEmpresa } from '../estado.js';
import { h, num, chip, ler, toast, msgErro, modal, opcoes, hojeISO, cadastros, limparCache, data as fmtData } from '../util.js';

// Cadastros da empresa em foco. Nada é excluído: operador sai como INATIVO e o resto fica "inativo".
const ABAS = [
  ['operadores', 'Operadores'], ['celulas', 'Células'], ['funcoes', 'Funções e metas'], ['regua', 'Régua de níveis'],
  ['produtos', 'Produtos'], ['processos', 'Processos'], ['clientes', 'Clientes'], ['cargos', 'Cargos'],
];
const NIVEIS = ['I', 'II', 'III', 'IV', 'V'];
let aba = 'operadores';

export async function render(el) {
  el.innerHTML = `
    <div class="cab"><div><h1>Cadastros</h1><p>${ctx.foco ? `Empresa: <b>${h(ctx.empresaNome || (await nomeEmpresa()))}</b>` : 'Mostrando todas as empresas. Para incluir, escolha a empresa no menu.'}</p></div></div>
    <div class="abas" id="abas">${ABAS.map(([k, n]) => `<button type="button" data-aba="${k}" class="${k === aba ? 'ativo' : ''}">${n}</button>`).join('')}</div>
    <div id="caixa"></div>`;
  el.querySelectorAll('[data-aba]').forEach(b => b.onclick = () => { aba = b.dataset.aba; render(el); });
  const box = el.querySelector('#caixa');
  const recarregar = () => { limparCache(); render(el); };
  const fn = { operadores, celulas, funcoes, regua }[aba];
  if (fn) return fn(box, recarregar);
  return catalogo(box, aba, recarregar);
}

async function nomeEmpresa() {
  const { empresas } = await cadastros(db);
  return empresas.find(e => e.id === ctx.foco)?.nome || '';
}
const precisaEmpresa = () => { if (!ctx.foco) { toast('Escolha a empresa no menu lateral antes de incluir.', 'erro'); return true; } return false; };

// ---------- Operadores ----------
async function operadores(box, recarregar) {
  const cad = await cadastros(db);
  const ops = await ler(filtrarEmpresa(db.from('v_operadores').select('*')).order('status').order('nome'));
  const celulasDe = (emp) => cad.celulas.filter(c => c.empresa_id === emp && c.ativo);
  const semCel = ops.filter(o => o.status === 'ATIVO' && !o.celula_id).length;
  box.innerHTML = `
    <div class="filtros">
      <label class="campo">Status<select id="st"><option value="ATIVO">Ativos</option><option value="INATIVO">Inativos</option><option value="">Todos</option></select></label>
      <label class="campo">Célula<select id="fc"><option value="">Todas</option><option value="-">Sem célula</option>${(ctx.foco ? celulasDe(ctx.foco) : cad.celulas).map(c => `<option value="${c.id}">${h(c.nome)}</option>`).join('')}</select></label>
      <label class="campo">Buscar<input id="bs" placeholder="nome"></label>
      <button class="btn pri" id="novo">+ Novo operador</button>
    </div>
    <p class="muted">${num(ops.filter(o => o.status === 'ATIVO').length)} ativo(s)${semCel ? ` · <b>${num(semCel)} sem célula</b> (não aparecem ao filtrar por célula no lançamento)` : ''}</p>
    <div id="tab"></div>`;
  const desenhar = () => {
    const st = box.querySelector('#st').value, fc = box.querySelector('#fc').value, bs = box.querySelector('#bs').value.trim().toLowerCase();
    const l = ops.filter(o => (!st || o.status === st) && (!fc || (fc === '-' ? !o.celula_id : String(o.celula_id) === fc)) && (!bs || o.nome.toLowerCase().includes(bs)));
    box.querySelector('#tab').innerHTML = `<div class="tabela-wrap"><table><thead><tr>${ctx.foco ? '' : '<th>Empresa</th>'}<th>Nome</th><th>Unidade</th><th>Célula</th><th>Cargo</th><th>Status</th><th></th></tr></thead><tbody>
      ${l.map(o => `<tr>${ctx.foco ? '' : `<td>${h(o.empresa)}</td>`}<td class="forte">${h(o.nome)}</td><td>${h(o.unidade || '')}</td>
        <td>${o.celula ? `${h(o.celula)} <span class="muted peq">desde ${fmtData(o.celula_desde)}</span>` : '<span class="muted">—</span>'}</td>
        <td class="peq">${h(o.cargo || '')}</td>
        <td>${o.status === 'ATIVO' ? chip('Ativo', 'ok') : chip(`Inativo${o.data_desligamento ? ' desde ' + fmtData(o.data_desligamento) : ''}`, 'erro')}</td>
        <td style="white-space:nowrap"><button class="btn peq" data-ed="${o.id}">Editar</button>
          ${o.status === 'ATIVO' ? `<button class="btn peq" data-cel="${o.id}">Célula</button> <button class="btn peq perigo" data-ina="${o.id}">Inativar</button>`
            : `<button class="btn peq" data-ati="${o.id}">Reativar</button>`}</td></tr>`).join('') || '<tr><td colspan="7" class="vazio">Nenhum operador.</td></tr>'}
      </tbody></table></div>`;
    const acha = (id) => ops.find(o => String(o.id) === id);
    box.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => formOperador(acha(b.dataset.ed), cad, recarregar));
    box.querySelectorAll('[data-cel]').forEach(b => b.onclick = () => trocarCelula(acha(b.dataset.cel), celulasDe(acha(b.dataset.cel).empresa_id), recarregar));
    box.querySelectorAll('[data-ina]').forEach(b => b.onclick = () => inativar(acha(b.dataset.ina), recarregar));
    box.querySelectorAll('[data-ati]').forEach(b => b.onclick = async () => {
      const { error } = await db.rpc('definir_status_operador', { p_operador_id: Number(b.dataset.ati), p_ativo: true });
      if (error) return toast(msgErro(error), 'erro');
      toast('Operador reativado. Defina a célula dele.', 'ok'); recarregar();
    });
  };
  ['#st', '#fc'].forEach(s => box.querySelector(s).onchange = desenhar);
  box.querySelector('#bs').oninput = desenhar;
  box.querySelector('#novo').onclick = () => { if (!precisaEmpresa()) formOperador(null, cad, recarregar); };
  desenhar();
}

function formOperador(o, cad, depois) {
  const emp = o ? o.empresa_id : ctx.foco;
  const unidades = cad.unidades.filter(u => u.empresa_id === emp);
  modal({
    titulo: o ? `Editar ${o.nome}` : 'Novo operador',
    corpo: `<form id="fo" class="grade">
      <label class="campo">Nome<input name="nome" value="${h(o?.nome || '')}" required maxlength="80"></label>
      <label class="campo">Unidade<select name="unidade">${opcoes(unidades, o?.unidade_id ?? (unidades.length === 1 ? unidades[0].id : ''), 'nome')}</select></label>
      <label class="campo">Cargo<select name="cargo">${opcoes(cad.cargos, o?.cargo_id, 'nome', 'id', '—')}</select></label>
    </form>`,
    botoes: [{ texto: 'Cancelar' }, { texto: 'Salvar', classe: 'pri', acao: async (m) => {
      const f = m.querySelector('#fo'); if (!f.reportValidity()) return false;
      const dados = { nome: f.nome.value.trim(), unidade_id: f.unidade.value ? Number(f.unidade.value) : null, cargo_id: f.cargo.value ? Number(f.cargo.value) : null };
      const { error } = o ? await db.from('operadores').update(dados).eq('id', o.id)
        : await db.from('operadores').insert({ ...dados, empresa_id: emp, status: 'ATIVO' });
      if (error) { toast(msgErro(error), 'erro'); return false; }
      toast(o ? 'Operador salvo.' : 'Operador incluído. Defina a célula dele.', 'ok'); depois();
    } }]
  });
}

function trocarCelula(o, celulas, depois) {
  modal({
    titulo: `Célula · ${o.nome}`,
    corpo: `<form id="fc" class="grade">
      <p class="muted">Atual: <b>${h(o.celula || 'sem célula')}</b>. A célula antiga fica no histórico até o dia anterior à data abaixo.</p>
      <label class="campo">Nova célula<select name="cel">${opcoes(celulas, o.celula_id, 'nome', 'id', 'Sem célula')}</select></label>
      <label class="campo">A partir de<input type="date" name="ini" value="${hojeISO()}" required></label>
    </form>`,
    botoes: [{ texto: 'Cancelar' }, { texto: 'Salvar', classe: 'pri', acao: async (m) => {
      const f = m.querySelector('#fc'); if (!f.reportValidity()) return false;
      const { error } = await db.rpc('definir_celula_operador', { p_operador_id: o.id, p_celula_id: f.cel.value ? Number(f.cel.value) : null, p_inicio: f.ini.value });
      if (error) { toast(msgErro(error), 'erro'); return false; }
      toast('Célula atualizada.', 'ok'); depois();
    } }]
  });
}

function inativar(o, depois) {
  modal({
    titulo: `Inativar ${o.nome}`,
    corpo: `<form id="fi" class="grade"><p>O operador some das listas de lançamento, mas <b>todo o histórico continua</b> nos relatórios.</p>
      <label class="campo">Data de desligamento<input type="date" name="dt" value="${hojeISO()}" required></label></form>`,
    botoes: [{ texto: 'Cancelar' }, { texto: 'Inativar', classe: 'perigo', acao: async (m) => {
      const f = m.querySelector('#fi'); if (!f.reportValidity()) return false;
      const { error } = await db.rpc('definir_status_operador', { p_operador_id: o.id, p_ativo: false, p_data: f.dt.value });
      if (error) { toast(msgErro(error), 'erro'); return false; }
      toast('Operador inativado.', 'ok'); depois();
    } }]
  });
}

// ---------- Células ----------
async function celulas(box, recarregar) {
  const cad = await cadastros(db);
  const emp = porId(cad.empresas);
  const lista = cad.celulas.filter(c => !ctx.foco || c.empresa_id === ctx.foco);
  const unidades = cad.unidades.filter(u => !ctx.foco || u.empresa_id === ctx.foco);
  box.innerHTML = `
    <div class="filtros"><span style="flex:1" class="muted">A empresa e a unidade de cada célula vêm do padrão novo. Novas empresas/unidades: só o administrador.</span>
      <button class="btn pri" id="nova">+ Nova célula</button></div>
    <div class="tabela-wrap"><table><thead><tr><th>Empresa</th><th>Unidade</th><th>Célula</th><th>Status</th><th></th></tr></thead><tbody>
      ${lista.map(c => `<tr><td>${h(emp[c.empresa_id]?.nome || '')}</td><td>${h(c.unidade || '')}</td><td class="forte">${h(c.nome)}</td>
        <td>${c.ativo ? chip('Ativa', 'ok') : chip('Inativa', 'erro')}</td><td><button class="btn peq" data-ed="${c.id}">Editar</button></td></tr>`).join('')}
    </tbody></table></div>`;
  const form = (c) => modal({
    titulo: c ? `Editar ${c.nome}` : 'Nova célula',
    corpo: `<form id="fc" class="grade">
      <label class="campo">Unidade<select name="un" required>${opcoes(unidades.map(u => ({ ...u, rot: `${emp[u.empresa_id]?.nome} · ${u.nome}` })), c?.unidade_id ?? (unidades.length === 1 ? unidades[0].id : ''), 'rot')}</select></label>
      <label class="campo">Nome<input name="nome" value="${h(c?.nome || '')}" required maxlength="60"></label>
      ${c ? `<label><input type="checkbox" name="ativo" ${c.ativo ? 'checked' : ''}> Ativa</label>` : ''}
    </form>`,
    botoes: [{ texto: 'Cancelar' }, { texto: 'Salvar', classe: 'pri', acao: async (m) => {
      const f = m.querySelector('#fc'); if (!f.reportValidity()) return false;
      const dados = { unidade_id: Number(f.un.value), nome: f.nome.value.trim() };
      if (c) dados.ativo = f.ativo.checked;
      const { error } = c ? await db.from('celulas').update(dados).eq('id', c.id) : await db.from('celulas').insert(dados);
      if (error) { toast(msgErro(error), 'erro'); return false; }
      toast('Célula salva.', 'ok'); recarregar();
    } }]
  });
  box.querySelector('#nova').onclick = () => form(null);
  box.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => form(lista.find(c => String(c.id) === b.dataset.ed)));
}

// ---------- Funções e metas ----------
async function funcoes(box, recarregar) {
  const cad = await cadastros(db);
  const lista = await ler(filtrarEmpresa(db.from('v_funcoes').select('*')).order('produto').order('processo'));
  const cels = cad.celulas.filter(c => !ctx.foco || c.empresa_id === ctx.foco);
  box.innerHTML = `
    <div class="filtros">
      <label class="campo">Célula<select id="fc"><option value="">Todas</option><option value="-">Sem célula</option>${cels.map(c => `<option value="${c.id}">${h(c.nome)}</option>`).join('')}</select></label>
      <label class="campo">Situação<select id="fa"><option value="1">Ativas</option><option value="0">Inativas</option><option value="">Todas</option></select></label>
      <label class="campo">Buscar<input id="bs" placeholder="produto ou processo"></label>
      <button class="btn pri" id="nova">+ Nova função</button>
    </div>
    <p class="muted">A meta da função alimenta o saldo e a eficiência do dia. O nível do mês usa a <b>régua de níveis</b>.</p>
    <div id="tab"></div>`;
  const desenhar = () => {
    const fc = box.querySelector('#fc').value, fa = box.querySelector('#fa').value, bs = box.querySelector('#bs').value.trim().toLowerCase();
    const l = lista.filter(x => (!fc || (fc === '-' ? !x.celula_id : String(x.celula_id) === fc)) && (fa === '' || x.ativo === (fa === '1'))
      && (!bs || `${x.produto} ${x.processo}`.toLowerCase().includes(bs)));
    box.querySelector('#tab').innerHTML = `<div class="tabela-wrap"><table><thead><tr>${ctx.foco ? '' : '<th>Empresa</th>'}<th>Célula</th><th>Produto</th><th>Tamanho</th><th>Processo</th><th class="dir">Meta/dia</th><th>Status</th><th></th></tr></thead><tbody>
      ${l.map(x => `<tr>${ctx.foco ? '' : `<td>${h(x.empresa)}</td>`}<td>${x.celula ? h(x.celula) : chip('sem célula', 'alerta')}</td><td class="forte">${h(x.produto)}</td><td>${h(x.tamanho || '')}</td><td>${h(x.processo)}</td>
        <td class="dir">${x.meta_diaria != null ? num(x.meta_diaria) : '<span class="muted">—</span>'}</td>
        <td>${x.ativo ? chip('Ativa', 'ok') : chip('Inativa', 'erro')}</td><td><button class="btn peq" data-ed="${x.id}">Editar</button></td></tr>`).join('') || '<tr><td colspan="8" class="vazio">Nenhuma função.</td></tr>'}
    </tbody></table></div>`;
    box.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => formFuncao(lista.find(x => String(x.id) === b.dataset.ed), cad, recarregar));
  };
  ['#fc', '#fa'].forEach(s => box.querySelector(s).onchange = desenhar);
  box.querySelector('#bs').oninput = desenhar;
  box.querySelector('#nova').onclick = () => { if (!precisaEmpresa()) formFuncao(null, cad, recarregar); };
  desenhar();
}

function formFuncao(x, cad, depois) {
  const emp = x ? x.empresa_id : ctx.foco;
  const cels = cad.celulas.filter(c => c.empresa_id === emp && (c.ativo || c.id === x?.celula_id));
  modal({
    titulo: x ? `Editar função` : 'Nova função',
    corpo: `<form id="ff" class="grade">
      <label class="campo">Célula<select name="cel">${opcoes(cels, x?.celula_id, 'nome', 'id', 'Sem célula')}</select></label>
      <label class="campo">Produto<select name="prod" required>${opcoes(cad.produtos.filter(p => p.ativo || p.id === x?.produto_id), x?.produto_id, 'nome')}</select></label>
      <label class="campo">Tamanho<select name="tam">${opcoes(cad.tamanhos, x?.tamanho_id, 'nome', 'id', 'Sem tamanho')}</select></label>
      <label class="campo">Processo<select name="proc" required>${opcoes(cad.processos.filter(p => p.ativo || p.id === x?.processo_id), x?.processo_id, 'nome')}</select></label>
      <label class="campo">Meta por dia<input type="number" name="meta" min="0" step="any" value="${x?.meta_diaria ?? ''}"></label>
      ${x ? `<label><input type="checkbox" name="ativo" ${x.ativo ? 'checked' : ''}> Ativa (aparece no lançamento)</label>` : ''}
    </form>`,
    botoes: [{ texto: 'Cancelar' }, { texto: 'Salvar', classe: 'pri', acao: async (m) => {
      const f = m.querySelector('#ff'); if (!f.reportValidity()) return false;
      const d = { celula_id: f.cel.value ? Number(f.cel.value) : null, produto_id: Number(f.prod.value), tamanho_id: f.tam.value ? Number(f.tam.value) : null,
        processo_id: Number(f.proc.value), meta_diaria: f.meta.value === '' ? null : Number(f.meta.value) };
      if (x) d.ativo = f.ativo.checked;
      const { error } = x ? await db.from('funcoes').update(d).eq('id', x.id) : await db.from('funcoes').insert({ ...d, empresa_id: emp });
      if (error) { toast(msgErro(error), 'erro'); return false; }
      toast('Função salva.', 'ok'); depois();
    } }]
  });
}

// ---------- Régua de níveis ----------
async function regua(box, recarregar) {
  const cad = await cadastros(db);
  const emp = porId(cad.empresas), prod = porId(cad.produtos), proc = porId(cad.processos);
  const linhas = await ler(filtrarEmpresa(db.from('regua_niveis').select('*')).order('vigencia_inicio', { ascending: false }));
  const grupos = {};
  for (const r of linhas) {
    const k = [r.empresa_id, r.produto_id, r.processo_id, r.vigencia_inicio].join('|');
    (grupos[k] ||= { ...r, metas: {} }).metas[r.nivel] = r.meta;
  }
  const lista = Object.values(grupos).sort((a, b) => `${prod[a.produto_id]?.nome}${proc[a.processo_id]?.nome}`.localeCompare(`${prod[b.produto_id]?.nome}${proc[b.processo_id]?.nome}`) || b.vigencia_inicio.localeCompare(a.vigencia_inicio));
  box.innerHTML = `
    <div class="filtros"><label class="campo">Mostrar<select id="vg"><option value="1">Só a vigente</option><option value="">Todas as versões</option></select></label>
      <label class="campo">Buscar<input id="bs" placeholder="produto ou processo"></label>
      <button class="btn pri" id="nova">+ Nova régua</button></div>
    <p class="muted">Uma régua nova encerra a anterior do mesmo produto e processo no dia anterior ao início. Meses já fechados não mudam.</p>
    <div id="tab"></div>`;
  const desenhar = () => {
    const vg = box.querySelector('#vg').value, bs = box.querySelector('#bs').value.trim().toLowerCase();
    const l = lista.filter(g => (!vg || !g.vigencia_fim) && (!bs || `${prod[g.produto_id]?.nome} ${proc[g.processo_id]?.nome}`.toLowerCase().includes(bs)));
    box.querySelector('#tab').innerHTML = `<div class="tabela-wrap"><table><thead><tr>${ctx.foco ? '' : '<th>Empresa</th>'}<th>Produto</th><th>Processo</th><th>Cargo ref.</th>${NIVEIS.map(n => `<th class="dir">${n}</th>`).join('')}<th>Vigência</th><th></th></tr></thead><tbody>
      ${l.map(g => `<tr>${ctx.foco ? '' : `<td>${h(emp[g.empresa_id]?.nome)}</td>`}<td class="forte">${h(prod[g.produto_id]?.nome)}</td><td>${h(proc[g.processo_id]?.nome)}</td><td class="peq">${h(g.cargo_referencia || '')}</td>
        ${NIVEIS.map(n => `<td class="dir">${g.metas[n] != null ? num(g.metas[n]) : '—'}</td>`).join('')}
        <td class="peq">${fmtData(g.vigencia_inicio)}${g.vigencia_fim ? ' a ' + fmtData(g.vigencia_fim) : ' em diante'}</td>
        <td>${g.vigencia_fim ? '' : `<button class="btn peq" data-nv="${g.produto_id}|${g.processo_id}|${g.empresa_id}">Nova versão</button>`}</td></tr>`).join('') || '<tr><td colspan="11" class="vazio">Nenhuma régua cadastrada para esta empresa. Os lançamentos aparecem como "Sem Régua".</td></tr>'}
    </tbody></table></div>`;
    box.querySelectorAll('[data-nv]').forEach(b => b.onclick = () => {
      const [p, pr, e] = b.dataset.nv.split('|').map(Number);
      formRegua(lista.find(g => g.produto_id === p && g.processo_id === pr && g.empresa_id === e && !g.vigencia_fim), cad, recarregar);
    });
  };
  box.querySelector('#vg').onchange = desenhar;
  box.querySelector('#bs').oninput = desenhar;
  box.querySelector('#nova').onclick = () => { if (!precisaEmpresa()) formRegua(null, cad, recarregar); };
  desenhar();
}

function formRegua(base, cad, depois) {
  const emp = base ? base.empresa_id : ctx.foco;
  modal({
    titulo: base ? 'Nova versão da régua' : 'Nova régua de níveis',
    corpo: `<form id="fr" class="grade">
      <label class="campo">Produto<select name="prod" required ${base ? 'disabled' : ''}>${opcoes(cad.produtos.filter(p => p.ativo), base?.produto_id, 'nome')}</select></label>
      <label class="campo">Processo<select name="proc" required ${base ? 'disabled' : ''}>${opcoes(cad.processos.filter(p => p.ativo), base?.processo_id, 'nome')}</select></label>
      <label class="campo">Cargo de referência<input name="cargo" value="${h(base?.cargo_referencia || '')}" maxlength="60"></label>
      <div class="grade g4">${NIVEIS.map(n => `<label class="campo">Nível ${n}<input type="number" name="n${n}" min="0" step="any" value="${base?.metas[n] ?? ''}" ${n === 'I' ? 'required' : ''}></label>`).join('')}</div>
      <label class="campo">Vale a partir de<input type="date" name="ini" value="${hojeISO()}" required></label>
    </form>`,
    botoes: [{ texto: 'Cancelar' }, { texto: 'Salvar', classe: 'pri', acao: async (m) => {
      const f = m.querySelector('#fr'); if (!f.reportValidity()) return false;
      const produto_id = Number(f.prod.value), processo_id = Number(f.proc.value), ini = f.ini.value;
      if (base && ini <= base.vigencia_inicio) { toast('A nova versão precisa começar depois da atual.', 'erro'); return false; }
      const novas = NIVEIS.filter(n => f['n' + n].value !== '').map(n => ({ empresa_id: emp, produto_id, processo_id, nivel: n,
        meta: Number(f['n' + n].value), cargo_referencia: f.cargo.value.trim() || null, vigencia_inicio: ini }));
      const fimAnterior = new Date(new Date(ini + 'T12:00:00Z').getTime() - 864e5).toISOString().slice(0, 10);
      const { error: e1 } = await db.from('regua_niveis').update({ vigencia_fim: fimAnterior })
        .eq('empresa_id', emp).eq('produto_id', produto_id).eq('processo_id', processo_id).is('vigencia_fim', null).lt('vigencia_inicio', ini);
      if (e1) { toast(msgErro(e1), 'erro'); return false; }
      const { error } = await db.from('regua_niveis').insert(novas);
      if (error) { toast(msgErro(error), 'erro'); return false; }
      toast('Régua salva.', 'ok'); depois();
    } }]
  });
}

// ---------- Catálogos compartilhados ----------
const porId = (l) => Object.fromEntries(l.map(x => [x.id, x]));
async function catalogo(box, tabela, recarregar) {
  const temAtivo = tabela !== 'cargos';
  const lista = await ler(db.from(tabela).select('*').order('nome'));
  const titulo = ABAS.find(a => a[0] === tabela)[1];
  box.innerHTML = `
    <div class="filtros"><span class="muted" style="flex:1">${h(titulo)} são compartilhados entre as empresas (cada empresa usa os que estão nas suas funções).</span>
      <label class="campo">Buscar<input id="bs"></label><button class="btn pri" id="novo">+ Incluir</button></div>
    <div id="tab"></div>`;
  const desenhar = () => {
    const bs = box.querySelector('#bs').value.trim().toLowerCase();
    const l = lista.filter(x => !bs || x.nome.toLowerCase().includes(bs));
    box.querySelector('#tab').innerHTML = `<div class="tabela-wrap"><table><thead><tr><th>Nome</th>${tabela === 'produtos' ? '<th>Categoria</th>' : ''}${temAtivo ? '<th>Status</th>' : ''}<th></th></tr></thead><tbody>
      ${l.map(x => `<tr><td class="forte">${h(x.nome)}</td>${tabela === 'produtos' ? `<td>${h(x.categoria || '')}</td>` : ''}
        ${temAtivo ? `<td>${x.ativo ? chip('Ativo', 'ok') : chip('Inativo', 'erro')}</td>` : ''}<td><button class="btn peq" data-ed="${x.id}">Editar</button></td></tr>`).join('')}
    </tbody></table></div>`;
    box.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => form(lista.find(x => String(x.id) === b.dataset.ed)));
  };
  const form = (x) => modal({
    titulo: x ? `Editar ${x.nome}` : `Incluir em ${titulo}`,
    corpo: `<form id="fx" class="grade"><label class="campo">Nome<input name="nome" value="${h(x?.nome || '')}" required maxlength="80"></label>
      ${tabela === 'produtos' ? `<label class="campo">Categoria<input name="cat" value="${h(x?.categoria || '')}" maxlength="40"></label>` : ''}
      ${x && temAtivo ? `<label><input type="checkbox" name="ativo" ${x.ativo ? 'checked' : ''}> Ativo</label>` : ''}</form>`,
    botoes: [{ texto: 'Cancelar' }, { texto: 'Salvar', classe: 'pri', acao: async (m) => {
      const f = m.querySelector('#fx'); if (!f.reportValidity()) return false;
      const d = { nome: f.nome.value.trim() };
      if (tabela === 'produtos') d.categoria = f.cat.value.trim().toUpperCase() || null;
      if (x && temAtivo) d.ativo = f.ativo.checked;
      const { error } = x ? await db.from(tabela).update(d).eq('id', x.id) : await db.from(tabela).insert(d);
      if (error) { toast(msgErro(error), 'erro'); return false; }
      toast('Salvo.', 'ok'); recarregar();
    } }]
  });
  box.querySelector('#bs').oninput = desenhar;
  box.querySelector('#novo').onclick = () => form(null);
  desenhar();
}
