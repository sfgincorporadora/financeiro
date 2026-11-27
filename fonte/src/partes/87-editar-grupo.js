/* =========================================================
   Editar todos: muda de uma vez os lançamentos de um pagamento
   conjunto (mesma compra dividida entre lotes). Só os campos
   alterados são gravados; o valor total é redividido entre as partes.
   ========================================================= */
function editarGrupo(ids) {
  const ts = ids.map(id => S.byId.get(id)).filter(Boolean); if (!ts.length) return;
  const t0 = ts[0]; const ehPago = ts.every(pago); const sinal = t0.valor < 0 ? -1 : 1;
  const igual = k => ts.every(t => (t[k] || '') === (t0[k] || '')) ? (t0[k] || '') : null;
  const base = baseItem(t0).replace(/\s*\(\d+\/\d+\)\s*$/, '');
  const tot = Math.abs(sum(ts, t => t.valor)), jur = Math.abs(sum(ts, t => t.juros || 0));
  const misto = v => v === null ? ' placeholder="(valores diferentes — deixe em branco para manter)"' : '';
  const f = folha('Editar todos · ' + ts.length + ' lançamentos', `<form class="form" id="fx">
    <p class="muted small">Altere só o que precisa: o resto fica como está em cada lançamento. Para mudar as quadras e os lotes, use "Alterar quadras e lotes".</p>
    <label>Descrição<input name="item" value="${esc(base)}" required></label>
    <div class="g2"><label>Fornecedor / cliente<input name="forn" list="dlFornG" value="${esc(igual('forn') || '')}"${misto(igual('forn'))}></label>
      <label>Destino<select name="destino">${igual('destino') === null ? '<option value="">(vários — manter)</option>' : ''}${optsDestino(igual('destino') || '')}</select></label></div>
    ${sinal < 0 ? `<label>Etapa da obra<select name="etapaObra">${opts(etapasOrc(), igual('etapaObra') || '', 'Sem etapa')}</select></label>` : ''}
    <div class="g2"><label>Valor total (R$) <span class="muted">dividido entre os ${ts.length}</span><input name="valor" inputmode="decimal" value="${fNum2.format(tot)}"></label>
      <label>Vencimento<input type="date" name="venc" value="${esc(igual('venc') || '')}"></label></div>
    ${ehPago ? `<div class="g3"><label>Data do pagamento<input type="date" name="pag" value="${esc(igual('pag') || '')}"></label><label>Conta<select name="conta">${igual('conta') === null ? '<option value="">(várias — manter)</option>' : ''}${opts(E().contas.map(c => c.nome), igual('conta') || '')}</select></label><label>Juros / multa total (R$)<input name="juros" inputmode="decimal" value="${jur ? fNum2.format(jur) : ''}" placeholder="0,00"></label></div>` : ''}
    ${variasEmpresas() ? `<label>CNPJ<select name="emp">${igual('emp') === null ? '<option value="">(vários — manter)</option>' : ''}${opts(empOpts(), igual('emp') || '')}</select></label>` : ''}
    <div class="g2"><label class="chk"><input type="checkbox" name="nf" ${ts.every(t => t.nf) ? 'checked' : ''}> Tem nota fiscal</label><label>Número da NF<input name="nfNum" inputmode="numeric" value="${esc(igual('nfNum') || '')}"${misto(igual('nfNum'))}></label></div>
    <label>Observação<textarea name="obs" rows="2"${misto(igual('obs'))}>${esc(igual('obs') || '')}</textarea></label>
    <div class="acts"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Salvar os ${ts.length}</button></div>
    <datalist id="dlFornG">${[...new Set(S.list.map(t => t.forn).filter(Boolean))].map(x => `<option value="${esc(x)}">`).join('')}</datalist></form>`);
  const F = f.el.querySelector('#fx'); const ini = Object.fromEntries([...new FormData(F)].map(([k, v]) => [k, v])); ini.nf = F.nf.checked;
  const mudou = k => F[k] && (k === 'nf' ? F.nf.checked !== ini.nf : F[k].value !== ini[k]);
  // divide um total em centavos entre as partes, proporcional ao valor atual de cada uma
  const dividir = (total, pesos) => { const c = Math.round(total * 100), S0 = sum(pesos, x => x); let acum = 0;
    return pesos.map((p, i) => { if (i === pesos.length - 1) return (c - acum) / 100; const v = Math.round(c * (S0 ? p / S0 : 1 / pesos.length)); acum += v; return v / 100; }); };
  F.onsubmit = e => { e.preventDefault();
    const nova = F.item.value.trim(); const pesos = ts.map(t => Math.abs(t.valor));
    const vals = mudou('valor') ? dividir(parseBR(F.valor.value) || 0, pesos) : null;
    const jrs = F.juros && mudou('juros') ? dividir(parseBR(F.juros.value) || 0, pesos) : null;
    if (vals && !(parseBR(F.valor.value) > 0)) { toast('Informe um valor maior que zero.', 'err'); return; }
    const out = ts.map((t, i) => { const n = { ...t, alterado: Date.now() };
      if (nova !== base && t.item.startsWith(base)) n.item = nova + t.item.slice(base.length);
      else if (nova !== base) n.item = nova + t.item.slice(baseItem(t).length);
      if (mudou('forn')) n.forn = F.forn.value.trim();
      if (mudou('destino') && F.destino.value) n.destino = F.destino.value;
      if (F.etapaObra && mudou('etapaObra')) { if (F.etapaObra.value) n.etapaObra = F.etapaObra.value; else delete n.etapaObra; }
      if (vals) n.valor = sinal * vals[i];
      if (mudou('venc') && F.venc.value) n.venc = F.venc.value;
      if (F.pag && mudou('pag') && F.pag.value) n.pag = F.pag.value;
      if (F.conta && mudou('conta') && F.conta.value) n.conta = F.conta.value;
      if (jrs) n.juros = jrs[i] ? sinal * jrs[i] : 0;
      if (F.emp && mudou('emp') && F.emp.value) n.emp = F.emp.value;
      if (mudou('nf')) n.nf = F.nf.checked ? 1 : 0;
      if (mudou('nfNum')) { n.nfNum = F.nfNum.value.trim(); if (n.nfNum) n.nf = 1; }
      if (mudou('obs')) n.obs = F.obs.value.trim();
      return n; });
    salvarTitulos(out); f.fechar(); toast(`${out.length} lançamentos atualizados`); };
}
