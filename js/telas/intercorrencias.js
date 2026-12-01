import { db, ctx, tem, filtrarEmpresa } from '../estado.js';
import { h, num, chip, ler, toast, msgErro, opcoes, hojeISO, cadastros, confirmar, data as fmtData, competenciaDe } from '../util.js';

// Intercorrências: faltas, meio período, saída antecipada, atraso (com motivo: atestado, banco de horas...).
// Não entram como produção; ficam ligadas ao operador e à célula do dia.
export async function render(el) {
  const cad = await cadastros(db);
  const comp = competenciaDe(hojeISO());
  const [a, m] = comp.split('-').map(Number);
  const iniPadrao = new Date(Date.UTC(a, m - 2, 26)).toISOString().slice(0, 10);
  const podeLancar = tem('producao') && ctx.foco;
  const ops = ctx.foco ? await ler(filtrarEmpresa(db.from('v_operadores').select('*').eq('status', 'ATIVO')).order('nome')) : [];

  el.innerHTML = `
    <div class="cab"><div><h1>Intercorrências</h1><p>Faltas e ausências do operador. Não contam como produção.</p></div></div>
    ${podeLancar ? `<form class="card grade" id="f">
      <div class="grade g3">
        <label class="campo">Data<input type="date" name="data" value="${hojeISO()}" max="${hojeISO()}" required></label>
        <label class="campo">Operador<select name="operador" required>${opcoes(ops, '', 'nome')}</select></label>
        <label class="campo">Tipo<select name="tipo" required>${opcoes(cad.tiposInterc.filter(t => t.ativo), '', 'nome')}</select></label>
      </div>
      <div class="grade g3">
        <label class="campo">Motivo<select name="motivo">${opcoes(cad.motivos, '', 'nome', 'id', '—')}</select></label>
        <label class="campo" id="lb-horas">Horas ausente<input type="number" name="horas" min="0" max="24" step="0.25"></label>
        <label class="campo">Observação<input name="obs" maxlength="300"></label>
      </div>
      <div class="acoes"><span style="flex:1"></span><button class="btn pri" type="submit">Gravar intercorrência</button></div>
    </form>` : (!ctx.foco ? '<div class="card aviso-box">Escolha a empresa no menu lateral para lançar intercorrências.</div>' : '')}
    <div class="filtros">
      <label class="campo">De<input type="date" id="de" value="${iniPadrao}"></label>
      <label class="campo">Até<input type="date" id="ate" value="${hojeISO()}"></label>
    </div>
    <div id="lista"></div>`;

  const f = el.querySelector('#f');
  if (f) {
    const ajustaHoras = () => {
      const t = cad.tiposInterc.find(x => String(x.id) === f.tipo.value);
      el.querySelector('#lb-horas').style.display = t?.dia_inteiro ? 'none' : '';
    };
    f.tipo.onchange = ajustaHoras; ajustaHoras();
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const op = ops.find(o => String(o.id) === f.operador.value);
      const t = cad.tiposInterc.find(x => String(x.id) === f.tipo.value);
      const { error } = await db.from('intercorrencias').insert({
        data: f.data.value, operador_id: op.id, celula_id: op.celula_id, tipo_id: t.id,
        motivo_id: f.motivo.value ? Number(f.motivo.value) : null,
        horas: t.dia_inteiro || !f.horas.value ? null : Number(f.horas.value),
        observacao: f.obs.value.trim() || null, empresa_id: op.empresa_id,
      });
      if (error) return toast(msgErro(error), 'erro');
      toast('Intercorrência gravada.', 'ok');
      f.obs.value = ''; f.horas.value = '';
      listar();
    };
  }
  el.querySelector('#de').onchange = listar;
  el.querySelector('#ate').onchange = listar;

  async function listar() {
    const box = el.querySelector('#lista');
    const linhas = await ler(filtrarEmpresa(db.from('v_intercorrencias').select('*')
      .gte('data', el.querySelector('#de').value).lte('data', el.querySelector('#ate').value))
      .order('data', { ascending: false }).order('operador'));
    if (!linhas.length) { box.innerHTML = '<div class="card vazio">Nenhuma intercorrência no período.</div>'; return; }
    const podeExcluir = tem('gestao');
    box.innerHTML = `<div class="tabela-wrap"><table><thead><tr>${ctx.foco ? '' : '<th>Empresa</th>'}<th>Data</th><th>Operador</th><th>Célula</th><th>Tipo</th><th>Motivo</th><th class="dir">Horas</th><th>Obs.</th><th></th></tr></thead><tbody>
      ${linhas.map(i => `<tr>${ctx.foco ? '' : `<td>${h(i.empresa)}</td>`}<td>${fmtData(i.data)}</td><td class="forte">${h(i.operador)}</td><td>${h(i.celula || '')}</td>
        <td>${chip(i.tipo, i.dia_inteiro ? 'erro' : 'alerta')}</td><td>${h(i.motivo || '')}</td>
        <td class="dir">${i.horas != null ? num(i.horas, 2) : ''}</td><td class="peq">${h(i.observacao || '')}</td>
        <td>${podeExcluir && i.origem === 'APP' ? `<button class="btn peq perigo" data-exc="${i.id}">Excluir</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>`;
    box.querySelectorAll('[data-exc]').forEach(b => b.onclick = async () => {
      if (!await confirmar('Excluir intercorrência', 'Excluir este registro?', 'Excluir', 'perigo')) return;
      const { error } = await db.from('intercorrencias').delete().eq('id', b.dataset.exc);
      if (error) return toast(msgErro(error), 'erro');
      toast('Excluída.', 'ok'); listar();
    });
  }
  listar();
}
