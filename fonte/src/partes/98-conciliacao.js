/* =========================================================
   Conciliação: recusar sugestão, escolher o lançamento à mão
   e limpar o extrato importado para recomeçar.
   ========================================================= */
const botoesConcExtra = l => ` <button class="btn sm" data-act="cEsc" data-id="${l.id}">Escolher outro</button> <button class="btn sm link" data-act="cRej" data-id="${l.id}">Não é este</button> <button class="btn sm link" data-act="cIgn" data-id="${l.id}">Ignorar</button>`;
function gravarLinhaConc(id, fn) {
  const ex = S.extratos && S.extratos[contaId(concConta)]; if (!ex || !ex.linhas[id]) return;
  const l = JSON.parse(ex.linhas[id]); fn(l); ex.linhas[id] = JSON.stringify(l);
  gravar(doc(db, 'extratos', contaId(concConta)), { linhas: { [id]: ex.linhas[id] } }, { merge: true }).catch(onErroEscrita); refreshView();
}
/* "Não é este": a sugestão some e o app procura outro lançamento (ou deixa sem lançamento). */
ACOES.cRej = d => { const l = linhaConc(d.id); if (!l) return; gravarLinhaConc(d.id, x => { x.rej = [...new Set([...(x.rej || []), ...l.ts.map(t => t.id)])]; }); toast('Sugestão descartada'); };
/* Escolher à mão o lançamento que corresponde à linha do banco. */
ACOES.cEsc = d => {
  const l = linhaConc(d.id); if (!l) return;
  const usados = new Set(S.list.filter(t => t.conc).map(t => t.id));
  const cand = S.list.filter(t => !usados.has(t.id) && Math.sign(t.valor) === Math.sign(l.v) && Math.abs(new Date(dataRef(t) || t.venc) - new Date(l.d)) <= 120 * 864e5);
  const f = folha('Escolher lançamento', `<p class="muted small">No banco: ${dBR(l.d)} · ${esc(l.desc)} · <b class="${cls(l.v)}">${brl2(l.v)}</b>. Marque um ou mais lançamentos (por exemplo as partes de um pagamento dividido entre lotes). Os que estiverem em aberto recebem a baixa na data do banco.</p>
    <input type="search" id="eq" placeholder="Buscar descrição, fornecedor, valor…" style="width:100%;margin-bottom:8px">
    <div class="vinc-lista" id="el"></div><p class="small" id="esum"></p>
    <div class="acts"><button class="btn" data-close>Cancelar</button><button class="btn primary" id="eOk">Conciliar</button></div>`, { largo: true });
  const ord = cand.sort((a, b) => Math.abs(a.valor - l.v) - Math.abs(b.valor - l.v) || Math.abs(new Date(dataRef(a)) - new Date(l.d)) - Math.abs(new Date(dataRef(b)) - new Date(l.d)));
  const pinta = () => { const q = normTxt($('#eq', f.el).value); const xs = ord.filter(t => !q || normTxt(t.item + ' ' + (t.forn || '') + ' ' + fNum2.format(Math.abs(t.valor))).includes(q)).slice(0, 200);
    $('#el', f.el).innerHTML = xs.map(t => `<label class="vinc"><input type="checkbox" value="${esc(t.id)}"><span>${dBR(dataRef(t))}</span><span class="wrap">${esc(t.item)}<br><small class="muted">${pago(t) ? 'pago · ' + esc(t.conta || '') : 'em aberto'}${t.forn ? ' · ' + esc(t.forn) : ''}</small></span><b class="${cls(t.valor)}">${brl2(t.valor)}</b></label>`).join('') || '<p class="muted">Nenhum lançamento parecido.</p>'; soma(); };
  const soma = () => { const ids = $$('#el input:checked', f.el).map(x => x.value); const s = sum(ids.map(id => S.byId.get(id)).filter(Boolean), t => t.valor + (pago(t) ? (t.juros || 0) : 0)); $('#esum', f.el).innerHTML = ids.length ? `Selecionado ${brl2(s)} · diferença ${brl2(l.v - s)}` : ''; };
  $('#eq', f.el).oninput = pinta; $('#el', f.el).onchange = soma; pinta();
  $('#eOk', f.el).onclick = () => { const ts = $$('#el input:checked', f.el).map(x => S.byId.get(x.value)).filter(Boolean); if (!ts.length) { toast('Marque pelo menos um lançamento.', 'err'); return; }
    salvarTitulos(ts.map(t => pago(t) ? { ...t, conc: l.id } : { ...t, status: 'pago', pag: l.d, conta: concConta, conc: l.id })); f.fechar(); toast('Conciliado'); };
};
/* De qual conta é o extrato: pelo número da conta no OFX; se não estiver cadastrado,
   pergunta (sugerindo pelo código do banco) e guarda o número para as próximas vezes. */
const BANCOS_OFX = { '1': ['Banco do Brasil', 'brasil'], '33': ['Santander', 'santander'], '77': ['Inter', 'inter'], '104': ['Caixa Econômica Federal', 'caixa'], '208': ['BTG Pactual', 'btg'], '212': ['Banco Original', 'original'], '237': ['Bradesco', 'bradesco'], '260': ['Nubank', 'nu'], '290': ['PagBank', 'pag'], '336': ['C6 Bank', 'c6'], '341': ['Itaú', 'itau'], '422': ['Safra', 'safra'], '748': ['Sicredi', 'sicredi'], '756': ['Sicoob', 'sicoob'] };
function contaDoExtrato(r) {
  const cs = E().contas; const dig = soDig(r.acct || '');
  const porNum = dig && cs.find(c => c.num && (soDig(c.num).endsWith(dig.slice(-5)) || dig.endsWith(soDig(c.num).slice(-5))));
  if (porNum) { if (porNum.nome !== concConta) toast(`Extrato da conta ${porNum.nome} (nº ${r.acct})`); return Promise.resolve(porNum.nome); }
  const cod = String(+soDig(r.banco || '') || ''); const bk = BANCOS_OFX[cod];
  const palavra = new RegExp('\\b' + (bk ? bk[1] : '#') + '\\b');
  const palpite = bk && cs.find(c => (c.banco && soDig(c.banco).includes(cod) && cod.length >= 3) || palavra.test(normTxt((c.banco || '') + ' ' + c.nome)));
  return new Promise(res => {
    let ok = false;
    const f = folha('De qual conta é este extrato?', `<form class="form" id="fx">
      <p>${bk || r.acct ? `No arquivo: ${bk ? '<b>' + esc(bk[0]) + '</b>' : 'banco não informado'}${r.acct ? ` · conta <b>${esc(r.acct)}</b>` : ''}. ${cs.some(c => c.num) ? 'Esse número não está cadastrado em nenhuma conta.' : 'As contas ainda não têm número cadastrado.'}` : 'O arquivo não informa o banco nem a conta.'} Escolha a conta onde as linhas vão entrar.</p>
      <label>Conta<select name="c">${opts(cs.map(c => c.nome), (palpite || {}).nome || concConta)}</select></label>
      ${r.acct ? `<label class="chk"><input type="checkbox" name="g" checked> <span>Guardar o número ${esc(r.acct)} nesta conta<br><span class="muted small">Nas próximas importações o app reconhece a conta sozinho.</span></span></label>` : ''}
      <div class="acts"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Importar</button></div></form>`, { aoFechar: () => { if (!ok) res(null); } });
    const F = f.el.querySelector('#fx');
    F.onsubmit = e => { e.preventDefault(); ok = true; const nome = F.c.value;
      if (r.acct && F.g && F.g.checked) { const n = clone(E()); const c = n.contas.find(x => x.nome === nome); if (c) { c.num = r.acct; if (!c.banco && bk) c.banco = `${bk[0]} (${cod.padStart(3, '0')})`; salvarEstrutura(n); } }
      f.fechar(); res(nome); };
  });
}
/* Mover o extrato importado (e as baixas feitas a partir dele) para outra conta. */
ACOES.cMover = () => {
  const a = concCache; if (!a) return; const origem = concConta; const outras = E().contas.map(c => c.nome).filter(n => n !== origem);
  const ids = new Set(a.linhas.map(l => l.id)); const ts = S.list.filter(t => t.conc && ids.has(t.conc) && t.conta === origem);
  const f = folha('Mover extrato · ' + origem, `<form class="form" id="fx"><p>Leva as <b>${a.linhas.length}</b> linha(s) deste extrato para outra conta.${ts.length ? ` Os <b>${ts.length}</b> lançamento(s) já conciliados com ele passam a ser da conta escolhida.` : ''}</p>
    <label>Para a conta<select name="c">${opts(outras, contaPrincipal() !== origem ? contaPrincipal() : outras[0])}</select></label>
    <div class="acts"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Mover</button></div></form>`);
  f.el.querySelector('#fx').onsubmit = e => { e.preventDefault(); const dest = e.target.c.value;
    const ex = S.extratos[contaId(origem)] || { linhas: {} }; const cur = S.extratos[contaId(dest)] || { linhas: {} };
    const novo = { ...cur, conta: dest, linhas: { ...(cur.linhas || {}), ...(ex.linhas || {}) }, importado: Date.now() }; if (ex.saldo != null) { novo.saldo = ex.saldo; novo.saldoData = ex.saldoData; }
    S.extratos[contaId(dest)] = novo; gravar(doc(db, 'extratos', contaId(dest)), novo).catch(onErroEscrita);
    const vazio = { conta: origem, linhas: {}, importado: Date.now() }; S.extratos[contaId(origem)] = vazio; gravar(doc(db, 'extratos', contaId(origem)), vazio).catch(onErroEscrita);
    if (ts.length) salvarTitulos(ts.map(t => ({ ...t, conta: dest })));
    concConta = dest; f.fechar(); toast(`Extrato movido para ${dest}${ts.length ? ` · ${ts.length} lançamento(s) trocados de conta` : ''}`); refreshView(); };
};
/* Limpar o extrato importado da conta. */
ACOES.cLimpar = () => {
  const a = concCache; if (!a) return; const ls = a.linhas; const ok = ls.filter(l => l.st === 'ok'); const pend = ls.length - ok.length;
  const f = folha('Limpar extrato · ' + concConta, `<p>Este extrato tem <b>${ls.length}</b> linha(s): ${ok.length} conciliada(s) e ${pend} pendente(s) (sugestões, sem lançamento ou ignoradas).</p>
    <div class="opcoes-limpar">
      <label class="chk"><input type="radio" name="m" value="pend" checked> <span><b>Apagar só as pendentes</b><br><span class="muted small">As conciliadas continuam. Depois importe o extrato novo: as linhas voltam limpas, sem sugestões recusadas.</span></span></label>
      <label class="chk"><input type="radio" name="m" value="tudo"> <span><b>Recomeçar do zero</b><br><span class="muted small">Apaga todas as linhas importadas desta conta e desfaz as conciliações (os lançamentos e as baixas continuam; só perdem o vínculo com o extrato).</span></span></label>
    </div>
    <div class="acts"><button class="btn" data-close>Cancelar</button><button class="btn danger" id="lOk">Limpar</button></div>`);
  $('#lOk', f.el).onclick = () => {
    const m = f.el.querySelector('[name=m]:checked').value; const ex = S.extratos[contaId(concConta)] || { linhas: {} };
    const manter = {}; if (m === 'pend') for (const l of ok) if (ex.linhas[l.id]) manter[l.id] = ex.linhas[l.id];
    if (m === 'tudo') { const ids = new Set(ls.map(l => l.id)); const des = S.list.filter(t => t.conc && ids.has(t.conc)).map(t => { const n = { ...t }; delete n.conc; return n; }); if (des.length) salvarTitulos(des, { sistema: true }); }
    const novo = { conta: concConta, linhas: manter, importado: Date.now() }; if (m === 'pend' && ex.saldo != null) { novo.saldo = ex.saldo; novo.saldoData = ex.saldoData; }
    S.extratos[contaId(concConta)] = novo; gravar(doc(db, 'extratos', contaId(concConta)), novo).catch(onErroEscrita);
    f.fechar(); toast(m === 'tudo' ? 'Extrato apagado. Importe o arquivo novo.' : `${pend} linha(s) pendente(s) apagada(s)`); refreshView();
  };
};
