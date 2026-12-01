import { db, ctx, tem, filtrarEmpresa } from '../estado.js';
import { h, num, chip, ler, toast, msgErro, opcoes, hojeISO, cadastros, confirmar, data as fmtData } from '../util.js';

// Lançar produção: data → célula → operador → função (produto | tamanho | processo) → quantidade.
// A meta, o produto, o processo e o tamanho são copiados da função no servidor (zanattex.lancar_producao).
const memo = { data: null, celula: '', operador: '' };

export async function render(el) {
  if (!ctx.foco) {
    el.innerHTML = `<div class="cab"><div><h1>Lançar produção</h1></div></div>
      <div class="card aviso-box">Escolha a empresa no menu lateral para lançar a produção.</div>`;
    return;
  }
  const cad = await cadastros(db);
  const [ops, funcs] = await Promise.all([
    ler(filtrarEmpresa(db.from('v_operadores').select('*').eq('status', 'ATIVO')).order('nome')),
    ler(filtrarEmpresa(db.from('v_funcoes').select('*').eq('ativo', true)).order('produto').order('processo')),
  ]);
  const celulas = cad.celulas.filter(c => c.empresa_id === ctx.foco && c.ativo);
  memo.data = memo.data || hojeISO();

  el.innerHTML = `
    <div class="cab"><div><h1>Lançar produção</h1><p>A meta vem da função escolhida. Faltas e saídas antecipadas vão em <a href="#/intercorrencias">Intercorrências</a>.</p></div></div>
    <form class="card grade" id="f">
      <div class="grade g3">
        <label class="campo">Data<input type="date" name="data" value="${memo.data}" max="${hojeISO()}" required></label>
        <label class="campo">Célula<select name="celula">${opcoes(celulas, memo.celula, 'nome', 'id', 'Todas as células')}</select></label>
        <label class="campo">Operador<select name="operador" required></select></label>
      </div>
      <label class="campo">Função (produto | tamanho | processo)<select name="funcao" required></select></label>
      <div class="grade g4">
        <label class="campo">Realizado<input type="number" name="realizado" min="0" step="any" inputmode="decimal" required></label>
        <label class="campo">Unidade<select name="unidade"><option value="PC">Peças</option><option value="KG">Kg</option></select></label>
        <label class="campo">Cliente<select name="cliente">${opcoes(cad.clientes.filter(c => c.ativo), '', 'nome', 'id', '—')}</select></label>
        <label class="campo">Ordem de produção<input name="op" maxlength="40"></label>
      </div>
      <label class="campo">Observação<input name="obs" maxlength="300"></label>
      <div class="acoes"><span id="meta" class="muted"></span><span style="flex:1"></span>
        <button class="btn pri" type="submit">Gravar lançamento</button></div>
    </form>
    <div class="cab" style="margin-top:6px"><h2 id="tit-dia"></h2></div>
    <div id="lista"></div>`;

  const f = el.querySelector('#f');
  const selOp = f.operador, selFn = f.funcao;

  function preencher() {
    const cel = f.celula.value ? Number(f.celula.value) : null;
    const listaOps = cel ? ops.filter(o => o.celula_id === cel) : ops;
    selOp.innerHTML = opcoes(listaOps.map(o => ({ ...o, rot: o.celula || cel ? o.nome : `${o.nome} (sem célula)` })), memo.operador, 'rot');
    if (cel && !listaOps.length) selOp.innerHTML = '<option value="">Nenhum operador nesta célula (defina em Cadastros)</option>';
    const listaFn = cel ? funcs.filter(x => x.celula_id === cel || x.celula_id == null) : funcs;
    selFn.innerHTML = opcoes(listaFn.map(x => ({ ...x, rot: x.rotulo + (x.meta_diaria ? ` — meta ${num(x.meta_diaria)}` : '') + (cel || !x.celula ? '' : ` [${x.celula}]`) })), selFn.value, 'rot');
    mostrarMeta();
  }
  function mostrarMeta() {
    const fn = funcs.find(x => String(x.id) === selFn.value);
    el.querySelector('#meta').innerHTML = fn ? (fn.meta_diaria ? `Meta do dia: <b>${num(fn.meta_diaria)}</b>` : 'Função sem meta cadastrada') : '';
  }
  f.celula.onchange = () => { memo.celula = f.celula.value; memo.operador = ''; preencher(); };
  selOp.onchange = () => { memo.operador = selOp.value; };
  selFn.onchange = mostrarMeta;
  f.data.onchange = () => { memo.data = f.data.value; listar(); };
  preencher();

  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const bt = f.querySelector('[type=submit]'); bt.disabled = true;
    try {
      const { error } = await db.rpc('lancar_producao', {
        p_data: f.data.value, p_operador_id: Number(selOp.value), p_funcao_id: Number(selFn.value),
        p_realizado: Number(f.realizado.value), p_cliente_id: f.cliente.value ? Number(f.cliente.value) : null,
        p_unidade_medida: f.unidade.value, p_observacao: f.obs.value, p_ordem_producao: f.op.value,
      });
      if (error) return toast(msgErro(error), 'erro');
      toast('Lançamento gravado.', 'ok');
      memo.operador = selOp.value;
      f.realizado.value = ''; f.obs.value = ''; f.op.value = '';
      f.realizado.focus();
      listar();
    } finally { bt.disabled = false; }
  };

  async function listar() {
    const dia = f.data.value;
    el.querySelector('#tit-dia').textContent = `Lançamentos de ${fmtData(dia)}`;
    const box = el.querySelector('#lista');
    const linhas = await ler(filtrarEmpresa(db.from('v_apontamentos').select('*').eq('data', dia)).order('criado_em', { ascending: false }));
    if (!linhas.length) { box.innerHTML = '<div class="card vazio">Nenhum lançamento neste dia.</div>'; return; }
    const podeExcluir = tem('gestao');
    box.innerHTML = `<div class="tabela-wrap"><table><thead><tr><th>Operador</th><th>Célula</th><th>Função</th><th>Cliente</th>
      <th class="dir">Meta</th><th class="dir">Realizado</th><th class="dir">Efic.</th><th>Obs.</th><th></th></tr></thead><tbody>
      ${linhas.map(a => `<tr><td class="forte">${h(a.operador)}</td><td>${h(a.celula || '')}</td>
        <td>${h(a.produto)} ${a.tamanho ? chip(a.tamanho) : ''} · ${h(a.processo)}</td><td>${h(a.cliente || '')}</td>
        <td class="dir">${a.meta != null ? num(a.meta) : '—'}</td><td class="dir forte">${num(a.realizado)} ${a.unidade_medida === 'KG' ? 'kg' : ''}</td>
        <td class="dir">${a.eficiencia != null ? chip(num(a.eficiencia * 100, 1) + '%', a.eficiencia >= 1 ? 'ok' : a.eficiencia >= 0.8 ? 'alerta' : 'erro') : '—'}</td>
        <td class="peq">${h(a.observacao || '')}</td>
        <td>${podeExcluir && a.origem === 'APP' ? `<button class="btn peq perigo" data-exc="${a.id}">Excluir</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>`;
    box.querySelectorAll('[data-exc]').forEach(b => b.onclick = async () => {
      if (!await confirmar('Excluir lançamento', 'Excluir este lançamento?', 'Excluir', 'perigo')) return;
      const { error } = await db.from('apontamentos').delete().eq('id', b.dataset.exc);
      if (error) return toast(msgErro(error), 'erro');
      toast('Lançamento excluído.', 'ok'); listar();
    });
  }
  listar();
}
