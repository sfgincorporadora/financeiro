/* =========================================================
   Copiar de outro lançamento: escolhe um lançamento existente e abre o
   "Novo lançamento" já preenchido com os dados dele, para conferir e salvar.
   ========================================================= */
function escolherCopia(aoEscolher) {
  const base = S.list.filter(t => t.item).slice().sort((a, b) => (b.criado || 0) - (a.criado || 0) || (b.venc || '').localeCompare(a.venc || ''));
  const entradas = agrupar(base, 'venc');
  const f = folha('Copiar de outro lançamento', `<p class="muted small">Escolha o lançamento que serve de modelo. O formulário abre com descrição, fornecedor, destino, quadras, lotes, valor, CNPJ e observação dele; a data e a NF ficam para você preencher.</p>
    <input type="search" id="cpq" placeholder="Buscar descrição, fornecedor, destino, quadra ou valor…" style="width:100%;margin-bottom:8px">
    <div class="vinc-lista" id="cpl"></div>`, { largo: true });
  const txt = its => { const t = its[0]; return normTxt([t.item, t.forn, t.destino, t.quadra, ...its.map(i => i.lote), fNum2.format(Math.abs(sum(its, i => i.valor)))].join(' ')); };
  let vis = [];
  const pinta = () => {
    const q = normTxt($('#cpq', f.el).value); const ws = q.split(' ').filter(Boolean);
    vis = entradas.map(e => e.t ? [e.t] : e.itens).filter(its => !ws.length || ws.every(w => txt(its).includes(w))).slice(0, 150);
    $('#cpl', f.el).innerHTML = vis.map((its, i) => { const t = its[0]; const ls = its.map(x => x.lote).filter(l => l && l !== '-'); const v = sum(its, x => x.valor);
      return `<button type="button" class="vinc cp-item" data-i="${i}"><span>${dBR(t.venc)}</span><span class="wrap">${esc(its.length > 1 ? baseItem(t) : t.item)}<br><small class="muted">${[t.forn, t.destino, t.ambito === 'empresa' ? 'Empresa' : t.quadra && t.quadra !== '-' ? 'Quadra ' + t.quadra + (ls.length ? ' · ' + (ls.length > 4 ? ls.length + ' lotes' : 'lote ' + ls.join(', ')) : '') : ''].filter(Boolean).map(esc).join(' · ')}</small></span><b class="${cls(v)}">${brl2(v)}</b></button>`; }).join('') || '<p class="muted">Nenhum lançamento encontrado.</p>';
  };
  $('#cpq', f.el).oninput = pinta; pinta(); setTimeout(() => $('#cpq', f.el).focus(), 50);
  $('#cpl', f.el).onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; const its = vis[+b.dataset.i]; f.fechar(); aoEscolher(its); };
}
function defDeCopia(its, atual = {}) {
  const t = its[0]; const quadras = [...new Set(its.map(x => x.quadra).filter(q => q && q !== '-'))];
  let item = its.length > 1 || (t.lote && t.lote !== '-') ? baseItem(t) : t.item;
  item = item.replace(/\s*\(\d+\/\d+\)\s*/, ' ').trim();
  if (quadras.length === 1 && (!t.lote || t.lote === '-')) item = item.replace(new RegExp('\\s*[-–]\\s*' + reEsc(quadras[0]) + '\\s*$'), '');
  const qtd = sum(its, x => x.qtd || 0);
  const d = {
    tipo: t.valor < 0 ? 'saida' : 'entrada', item, forn: t.forn || '', destino: t.destino, aporteTipo: t.aporteTipo, etapaObra: t.etapaObra,
    ambito: t.ambito, emp: t.emp, valor: Math.abs(sum(its, x => x.valor)), quadra: quadras[0] || '-', quadras,
    lotes: its.filter(x => x.lote && x.lote !== '-' && x.quadra && x.quadra !== '-').map(x => x.quadra + '|' + x.lote),
    obs: t.obs || '', nf: t.nf ? 1 : 0, qtd: qtd > 0 ? Math.round(qtd * 1000) / 1000 : '', unid: t.unid || '', conta: t.conta || '',
    copiaDe: (its.length > 1 ? baseItem(t) : t.item) + ' · ' + dBR(t.venc)
  };
  // vindo da conciliação (ou de outro atalho): mantém valor, datas, conta e vínculo com a linha do banco
  if (atual.conc) { for (const k of ['conc', 'valor', 'venc', 'pag', 'conta', 'realizado', 'tipo']) if (atual[k] !== undefined) d[k] = atual[k]; }
  else if (atual.realizado) { d.realizado = true; d.pag = atual.pag; }
  return d;
}
