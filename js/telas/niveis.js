import { db, ctx } from '../estado.js';
import { h, num, chip, toast, msgErro, hojeISO, competenciaDe, nomeCompetencia, baixarCsv, data as fmtData } from '../util.js';

// Níveis do mês (antigo ACUMULADO META): média diária por operador × produto × processo
// comparada com a régua de níveis da empresa. Competência = dia 26 do mês anterior ao dia 25.
const ORDEM = ['V', 'IV', 'III', 'II', 'I', 'Abaixo de I', 'Sem Régua'];
const COR = { V: 'ok', IV: 'ok', III: 'info', II: 'info', I: 'alerta', 'Abaixo de I': 'erro', 'Sem Régua': '' };
let compSel = null;

export async function render(el) {
  const atual = competenciaDe(hojeISO());
  compSel = compSel || atual;
  const comps = [];
  for (let i = 0; i < 13; i++) {
    const [a, m] = atual.split('-').map(Number);
    comps.push(new Date(Date.UTC(a, m - 1 - i, 1)).toISOString().slice(0, 10));
  }
  el.innerHTML = `
    <div class="cab"><div><h1>Níveis do mês</h1><p>Média diária = total realizado ÷ dias em que a pessoa lançou aquele produto e processo. O nível vem da régua da empresa.</p></div>
      <button class="btn" id="csv">Exportar CSV</button></div>
    <div class="filtros">
      <label class="campo">Competência<select id="comp">${comps.map(c => `<option value="${c}" ${c === compSel ? 'selected' : ''}>${h(nomeCompetencia(c))}</option>`).join('')}</select></label>
      <label class="campo">Nível<select id="niv"><option value="">Todos</option>${ORDEM.map(n => `<option>${n}</option>`).join('')}</select></label>
      <label class="campo">Buscar<input id="busca" placeholder="operador, produto ou processo"></label>
    </div>
    <div id="periodo" class="muted" style="margin-bottom:8px"></div>
    <div id="resumo" class="lista-cards" style="grid-template-columns:repeat(auto-fill,minmax(120px,1fr));margin-bottom:12px"></div>
    <div id="lista"></div>`;

  let linhas = [];
  async function carregar() {
    compSel = el.querySelector('#comp').value;
    el.querySelector('#lista').innerHTML = '<div class="vazio"><div class="spinner" style="margin:auto"></div></div>';
    const { data, error } = await db.rpc('nivel_mensal', { p_competencia: compSel, p_empresa_id: ctx.foco });
    if (error) { toast(msgErro(error), 'erro'); el.querySelector('#lista').innerHTML = ''; return; }
    linhas = data || [];
    const [a, m] = compSel.split('-').map(Number);
    const ini = new Date(Date.UTC(a, m - 2, 26)).toISOString().slice(0, 10);
    el.querySelector('#periodo').textContent = `Período: ${fmtData(ini)} a ${fmtData(compSel.slice(0, 8) + '25')}`;
    mostrar();
  }
  const filtrar = () => {
    const n = el.querySelector('#niv').value, t = el.querySelector('#busca').value.trim().toLowerCase();
    return linhas.filter(x => (!n || x.nivel === n) && (!t || `${x.operador} ${x.produto} ${x.processo}`.toLowerCase().includes(t)));
  };
  function mostrar() {
    const cont = {}; linhas.forEach(x => { cont[x.nivel] = (cont[x.nivel] || 0) + 1; });
    el.querySelector('#resumo').innerHTML = ORDEM.filter(n => cont[n]).map(n =>
      `<div class="kpi"><div class="rot">${h(n)}</div><div class="val">${num(cont[n])}</div></div>`).join('');
    const l = filtrar(), box = el.querySelector('#lista');
    if (!l.length) { box.innerHTML = '<div class="card vazio">Nenhum lançamento de produção nesta competência.</div>'; return; }
    box.innerHTML = `<div class="tabela-wrap"><table><thead><tr>${ctx.foco ? '' : '<th>Empresa</th>'}<th>Operador</th><th>Célula</th><th>Produto</th><th>Processo</th>
      <th class="dir">Dias</th><th class="dir">Total</th><th class="dir">Média/dia</th><th>Nível</th><th class="dir">Meta do nível</th></tr></thead><tbody>
      ${l.map(x => `<tr>${ctx.foco ? '' : `<td>${h(x.empresa)}</td>`}<td class="forte">${h(x.operador)}</td><td>${h(x.celula || '')}</td><td>${h(x.produto)}</td><td>${h(x.processo)}</td>
        <td class="dir">${num(x.dias)}</td><td class="dir">${num(x.total)}</td><td class="dir forte">${num(x.media_dia, 1)}</td>
        <td>${chip(x.nivel, COR[x.nivel] ?? '')}</td><td class="dir">${x.meta_nivel != null ? num(x.meta_nivel) : '—'}</td></tr>`).join('')}
      </tbody></table></div>`;
  }
  el.querySelector('#csv').onclick = () => baixarCsv(`niveis_${compSel.slice(0, 7)}.csv`,
    ['Empresa', 'Operador', 'Célula', 'Produto', 'Processo', 'Dias', 'Total', 'Média/dia', 'Nível', 'Meta do nível'],
    filtrar().map(x => [x.empresa, x.operador, x.celula, x.produto, x.processo, x.dias, String(x.total).replace('.', ','),
      String(x.media_dia).replace('.', ','), x.nivel, x.meta_nivel ?? '']));
  el.querySelector('#comp').onchange = carregar;
  el.querySelector('#niv').onchange = mostrar;
  el.querySelector('#busca').oninput = mostrar;
  carregar();
}
