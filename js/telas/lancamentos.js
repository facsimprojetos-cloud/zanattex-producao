import { db, ctx, tem, filtrarEmpresa } from '../estado.js';
import { h, num, chip, toast, msgErro, opcoes, hojeISO, cadastros, confirmar, modal, lerTudo, baixarCsv, data as fmtData, competenciaDe } from '../util.js';

// Consulta de lançamentos por período, com totais, exportação e correção (perfil gestão).
export async function render(el) {
  const cad = await cadastros(db);
  const comp = competenciaDe(hojeISO());
  const [a, m] = comp.split('-').map(Number);
  const iniPadrao = new Date(Date.UTC(a, m - 2, 26)).toISOString().slice(0, 10);
  const celulas = cad.celulas.filter(c => !ctx.foco || c.empresa_id === ctx.foco);

  el.innerHTML = `
    <div class="cab"><div><h1>Lançamentos</h1><p>Período padrão: competência atual (dia 26 ao dia 25).</p></div>
      <button class="btn" id="csv">Exportar CSV</button></div>
    <div class="filtros">
      <label class="campo">De<input type="date" id="de" value="${iniPadrao}"></label>
      <label class="campo">Até<input type="date" id="ate" value="${hojeISO()}"></label>
      <label class="campo">Célula<select id="cel">${opcoes(celulas, '', 'nome', 'id', 'Todas')}</select></label>
      <label class="campo">Buscar<input id="busca" placeholder="operador, produto ou processo"></label>
    </div>
    <div id="resumo" class="grade g4" style="margin-bottom:12px"></div>
    <div id="lista"></div>`;

  let linhas = [];
  const filtrar = () => {
    const t = el.querySelector('#busca').value.trim().toLowerCase();
    return t ? linhas.filter(x => `${x.operador} ${x.produto} ${x.processo}`.toLowerCase().includes(t)) : linhas;
  };

  async function carregar() {
    el.querySelector('#lista').innerHTML = '<div class="vazio"><div class="spinner" style="margin:auto"></div></div>';
    const cel = el.querySelector('#cel').value;
    linhas = await lerTudo(() => {
      let q = filtrarEmpresa(db.from('v_apontamentos').select('*')
        .gte('data', el.querySelector('#de').value).lte('data', el.querySelector('#ate').value));
      if (cel) q = q.eq('celula_id', Number(cel));
      return q.order('data', { ascending: false }).order('operador').order('id');
    });
    mostrar();
  }

  function mostrar() {
    const l = filtrar();
    const tot = l.reduce((s, x) => s + Number(x.realizado || 0), 0);
    const ops = new Set(l.map(x => x.operador_id)).size;
    const dias = new Set(l.map(x => x.data)).size;
    el.querySelector('#resumo').innerHTML = `
      <div class="kpi"><div class="rot">Lançamentos</div><div class="val">${num(l.length)}</div></div>
      <div class="kpi"><div class="rot">Realizado</div><div class="val">${num(tot)}</div></div>
      <div class="kpi"><div class="rot">Operadores</div><div class="val">${num(ops)}</div></div>
      <div class="kpi"><div class="rot">Dias</div><div class="val">${num(dias)}</div></div>`;
    const box = el.querySelector('#lista');
    if (!l.length) { box.innerHTML = '<div class="card vazio">Nenhum lançamento no filtro.</div>'; return; }
    const pode = tem('gestao');
    const max = 1500;
    box.innerHTML = `<div class="tabela-wrap"><table><thead><tr>${ctx.foco ? '' : '<th>Empresa</th>'}<th>Data</th><th>Operador</th><th>Célula</th><th>Produto</th><th>Tam.</th><th>Processo</th><th>Cliente</th>
      <th class="dir">Meta</th><th class="dir">Realizado</th><th class="dir">Efic.</th><th>Obs.</th><th></th></tr></thead><tbody>
      ${l.slice(0, max).map(x => `<tr>${ctx.foco ? '' : `<td>${h(x.empresa)}</td>`}<td>${fmtData(x.data)}</td><td class="forte">${h(x.operador)}</td><td>${h(x.celula || '')}</td>
        <td>${h(x.produto || '')}</td><td>${h(x.tamanho || '')}</td><td>${h(x.processo || '')}</td><td>${h(x.cliente || '')}</td>
        <td class="dir">${x.meta != null ? num(x.meta) : '—'}</td><td class="dir forte">${num(x.realizado)}${x.unidade_medida === 'KG' ? ' kg' : ''}</td>
        <td class="dir">${x.eficiencia != null ? num(x.eficiencia * 100, 1) + '%' : '—'}</td><td class="peq">${h(x.observacao || '')}</td>
        <td style="white-space:nowrap">${x.origem === 'LEGADO' ? chip('histórico') : pode ? `<button class="btn peq" data-ed="${x.id}">Corrigir</button>
          <button class="btn peq perigo" data-exc="${x.id}">Excluir</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>${l.length > max ? `<p class="muted peq">Mostrando ${num(max)} de ${num(l.length)}. Use o CSV para ver tudo.</p>` : ''}`;
    box.querySelectorAll('[data-exc]').forEach(b => b.onclick = async () => {
      if (!await confirmar('Excluir lançamento', 'Excluir este lançamento?', 'Excluir', 'perigo')) return;
      const { error } = await db.from('apontamentos').delete().eq('id', b.dataset.exc);
      if (error) return toast(msgErro(error), 'erro');
      toast('Excluído.', 'ok'); carregar();
    });
    box.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => corrigir(linhas.find(x => x.id === b.dataset.ed)));
  }

  function corrigir(x) {
    modal({
      titulo: `Corrigir · ${x.operador} · ${fmtData(x.data)}`,
      corpo: `<form id="fc" class="grade">
        <div class="muted">${h(x.produto)} ${h(x.tamanho || '')} · ${h(x.processo)}</div>
        <label class="campo">Data<input type="date" name="data" value="${x.data}" max="${hojeISO()}" required></label>
        <label class="campo">Realizado<input type="number" name="realizado" value="${x.realizado}" min="0" step="any" required></label>
        <label class="campo">Meta<input type="number" name="meta" value="${x.meta ?? ''}" min="0" step="any"></label>
        <label class="campo">Observação<input name="obs" value="${h(x.observacao || '')}" maxlength="300"></label>
      </form>`,
      botoes: [{ texto: 'Cancelar' }, { texto: 'Salvar', classe: 'pri', acao: async (mm) => {
        const f = mm.querySelector('#fc'); if (!f.reportValidity()) return false;
        const { error } = await db.from('apontamentos').update({
          data: f.data.value, realizado: Number(f.realizado.value), meta: f.meta.value === '' ? null : Number(f.meta.value),
          observacao: f.obs.value.trim() || null, atualizado_em: new Date().toISOString(),
        }).eq('id', x.id);
        if (error) { toast(msgErro(error), 'erro'); return false; }
        toast('Lançamento corrigido.', 'ok'); carregar();
      } }]
    });
  }

  el.querySelector('#csv').onclick = () => {
    const l = filtrar();
    baixarCsv(`lancamentos_${el.querySelector('#de').value}_${el.querySelector('#ate').value}.csv`,
      ['Empresa', 'Data', 'Operador', 'Célula', 'Produto', 'Tamanho', 'Processo', 'Cliente', 'Meta', 'Realizado', 'Unidade', 'Eficiência', 'Observação', 'Origem'],
      l.map(x => [x.empresa, fmtData(x.data), x.operador, x.celula, x.produto, x.tamanho, x.processo, x.cliente,
        x.meta ?? '', String(x.realizado).replace('.', ','), x.unidade_medida, x.eficiencia != null ? (x.eficiencia * 100).toFixed(1).replace('.', ',') + '%' : '', x.observacao, x.origem]));
  };
  ['#de', '#ate', '#cel'].forEach(s => el.querySelector(s).onchange = carregar);
  el.querySelector('#busca').oninput = mostrar;
  carregar();
}
