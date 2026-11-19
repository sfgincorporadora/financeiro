/* =========================================================
   Exportar a lista filtrada (Extrato, Contas a pagar, Contas a receber)
   em PDF ou Excel — exatamente os lançamentos que estão na tela.
   ========================================================= */
function menuExportarLista(x) {
  if (!x.n) { toast('Nenhum lançamento para exportar com estes filtros'); return; }
  const f = folha('Exportar lista', `<div class="form"><p class="muted">${x.n.toLocaleString('pt-BR')} lançamento(s) com os filtros atuais.${x.F.jur !== 'com' ? ' Valores conforme a opção de juros escolhida.' : ''}</p>
    <ul class="muted" style="margin:0 0 8px 18px;font-size:.88em">${filtrosTexto(x).map(s => `<li>${esc(s)}</li>`).join('')}</ul>
    <div class="acts"><button class="btn" id="exPdf">PDF</button><button class="btn primary" id="exXls">Excel</button></div></div>`);
  f.el.querySelector('#exPdf').onclick = async () => { f.fechar(); await pdfLista(x); };
  f.el.querySelector('#exXls').onclick = async () => { f.fechar(); await xlsLista(x); };
}
const TITULO_LISTA = { pagar: 'Contas a pagar', receber: 'Contas a receber', extrato: 'Extrato' };
function filtrosTexto(x) {
  const F = x.F, o = [];
  const p = x.per.find(a => a[0] === F.per); o.push('Período: ' + (F.per === 'custom' ? `${F.ini ? dBR(F.ini) : 'início'} a ${F.fim ? dBR(F.fim) : 'hoje'}` : p ? p[1] : 'Tudo'));
  if (x.modo !== 'extrato') o.push('Situação: ' + ({ aberto: 'Em aberto', pago: x.modo === 'pagar' ? 'Pagas' : 'Recebidas', todos: 'Todas' })[F.st]);
  if (F.conta) o.push('Conta: ' + F.conta);
  if (F.emp) o.push('Empresa: ' + (F.emp === '__sem' ? 'Sem CNPJ definido' : F.emp === '__div' ? 'CNPJ diferente da obra' : (empPorId(F.emp)?.nome || F.emp)));
  if (F.obra) o.push('Obra: ' + (F.obra === '__emp' ? 'Empresa (fora das obras)' : F.obra));
  if (F.locs.length) o.push('Quadras e lotes: ' + F.locs.map(l => l === 'G:-' ? 'Geral' : l.startsWith('Q:') ? 'Quadra ' + l.slice(2) : l.slice(2).replace('|', ' ')).join(', '));
  if (F.dests.length) o.push('Destinos: ' + F.dests.join(', '));
  if (F.q.trim()) o.push('Busca: "' + F.q.trim() + '"');
  o.push(F.jur === 'sem' ? 'Valores sem juros (só o principal)' : F.jur === 'so' ? 'Só juros e multas' : 'Valores com juros');
  return o;
}
/* Uma linha por item da lista (lotes agrupados viram uma linha, se "Agrupar lotes" estiver ligado). */
function linhasLista(x) {
  const d = t => (x.campo === 'pag' ? (t.pag || t.venc) : t.venc) || '';
  return x.entradas.map(e => {
    const its = e.t ? [e.t] : e.itens, t = its[0];
    const lotes = [...new Set(its.map(i => i.lote).filter(l => l && l !== '-'))];
    const quadra = t.quadra && t.quadra !== '-' ? t.quadra : '';
    return {
      data: d(t), venc: t.venc || '', pag: pago(t) ? (t.pag || t.venc || '') : '',
      item: e.t ? t.item : baseItem(t) + (lotes.length > 1 ? ` (${lotes.length} lotes)` : ''),
      forn: t.forn || '', destino: t.destino || '', obra: obraT(t) || (t.ambito === 'empresa' ? 'Empresa' : ''),
      quadra, lotes: lotes.join(', '), conta: t.conta || '', emp: empPorId(empT(t))?.nome || '',
      nf: t.nfNum || '', status: pago(t) ? (t.valor > 0 ? 'Recebido' : 'Pago') : (t.venc && t.venc < hoje() ? 'Vencido' : 'Em aberto'),
      principal: sum(its, i => i.valor), juros: sum(its, x.jurT), valor: sum(its, x.valT),
      saldo: x.saldoMap && e.t ? x.saldoMap.get(t.id) : undefined, obs: t.obs || ''
    };
  });
}
function nomeArqLista(x, ext) {
  const F = x.F; const p = F.per === 'custom' ? `${F.ini || ''}_${F.fim || ''}` : (x.per.find(a => a[0] === F.per) || [, ''])[1];
  return `SFG ${TITULO_LISTA[x.modo]} ${p} ${new Date().toISOString().slice(0, 10)}.${ext}`.replace(/[\/\\:*?"<>|…]/g, '').replace(/\s+/g, ' ');
}
async function xlsLista(x) {
  await carregarLib('xlsx');
  const L = linhasLista(x); const temSaldo = L.some(r => r.saldo !== undefined);
  const cab = ['Vencimento', 'Pagamento', 'Descrição', 'Fornecedor / cliente', 'Destino', 'Obra', 'Quadra', 'Lote(s)', 'Conta', 'CNPJ', 'NF', 'Situação', 'Principal', 'Juros e multas', 'Valor', ...(temSaldo ? ['Saldo'] : []), 'Observação'];
  const dt = s => s ? new Date(s + 'T12:00:00') : '';
  const body = L.map(r => [dt(r.venc), dt(r.pag), r.item, r.forn, r.destino, r.obra, r.quadra, r.lotes, r.conta, r.emp, r.nf, r.status, r2(r.principal), r2(r.juros), r2(r.valor), ...(temSaldo ? [r.saldo === undefined ? '' : r2(r.saldo)] : []), r.obs]);
  const iV = cab.indexOf('Valor'), iP = cab.indexOf('Principal'), iJ = cab.indexOf('Juros e multas');
  const tot = cab.map((_, i) => i === 0 ? 'Total' : i === iV ? r2(x.tot) : i === iP ? r2(sum(L, r => r.principal)) : i === iJ ? r2(sum(L, r => r.juros)) : '');
  const topo = [[`SFG Incorporadora — ${TITULO_LISTA[x.modo]}`], [`${x.n} lançamento(s) · gerado em ${new Date().toLocaleString('pt-BR')}`], ...filtrosTexto(x).map(s => [s]), []];
  const ws = XLSX.utils.aoa_to_sheet([...topo, cab, ...body, [], tot], { cellDates: true });
  const r0 = topo.length; // linha do cabeçalho (0-based)
  const rng = XLSX.utils.decode_range(ws['!ref']);
  for (let R = r0 + 1; R <= rng.e.r; R++) for (let C = 0; C <= rng.e.c; C++) {
    const c = ws[XLSX.utils.encode_cell({ r: R, c: C })]; if (!c) continue;
    if (c.t === 'd' || c.v instanceof Date) c.z = 'dd/mm/yyyy';
    else if (c.t === 'n') c.z = '#,##0.00;-#,##0.00';
  }
  ws['!cols'] = cab.map(h => ({ wch: h === 'Descrição' ? 40 : h === 'Observação' ? 30 : /Fornecedor|Destino|CNPJ/.test(h) ? 22 : /Data|Venc|Pag/.test(h) ? 12 : 13 }));
  ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: r0, c: 0 }, e: { r: r0 + body.length, c: cab.length - 1 } }) };
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, TITULO_LISTA[x.modo].slice(0, 31));
  baixarArquivo(new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx', cellDates: true })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), nomeArqLista(x, 'xlsx'));
}
async function pdfLista(x) {
  toast('Gerando PDF…'); await carregarLib('pdf');
  const L = linhasLista(x); const temSaldo = L.some(r => r.saldo !== undefined);
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' }); const W = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight();
  const NAVY = [11, 32, 70]; const P = s => String(s ?? '').replace(/−/g, '-').replace(/[  ]/g, ' ');
  try { const lg = await imgParaPNG(LOGO_COMPLETO, 480); pdf.addImage(lg.data, 'PNG', 36, 16, 96, 96 * lg.r); } catch (e) { /* sem logo */ }
  pdf.setTextColor(...NAVY); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(16); pdf.text(TITULO_LISTA[x.modo], W - 36, 36, { align: 'right' });
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8.5); pdf.setTextColor(91, 107, 130);
  pdf.text(P(`${x.n.toLocaleString('pt-BR')} lançamento(s) · gerado em ${new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`), W - 36, 52, { align: 'right' });
  const ft = pdf.splitTextToSize(P(filtrosTexto(x).join(' · ')), W - 220); pdf.text(ft, W - 36, 66, { align: 'right' });
  let y = Math.max(92, 66 + ft.length * 10 + 6);
  pdf.setDrawColor(...NAVY); pdf.setLineWidth(1.2); pdf.line(36, y, W - 36, y); y += 10;
  // resumo
  const res = x.modo === 'extrato' ? [['Entradas', brl2(x.ent)], ['Saídas', brl2(x.sai)], ['Total', brl2(x.tot)]] : [['Total', brl2(x.tot)]];
  if (x.F.jur === 'com' && Math.abs(x.jurTot) > 0.004) res.push(['Principal', brl2(x.tot - x.jurTot)], ['Juros e multas', brl2(x.jurTot)]);
  pdf.setFontSize(9.5); let xx = 36; for (const [k, v] of res) { pdf.setFont('helvetica', 'normal'); pdf.setTextColor(91, 107, 130); pdf.text(P(k), xx, y + 8); const kw = pdf.getTextWidth(P(k)) + 5; pdf.setFont('helvetica', 'bold'); pdf.setTextColor(15, 27, 45); pdf.text(P(v), xx + kw, y + 8); xx += kw + pdf.getTextWidth(P(v)) + 22; }
  y += 18;
  const head = [x.campo === 'pag' ? 'Pagamento' : 'Vencimento', 'Descrição', 'Fornecedor / cliente', 'Destino', 'Quadra / lote', 'Conta', 'Situação', 'Valor', ...(temSaldo ? ['Saldo'] : [])];
  const body = L.map(r => [dBR(r.data), r.item + (r.nf ? ` · NF ${r.nf}` : '') + (x.F.jur === 'com' && Math.abs(r.juros) > 0.004 ? ` (juros ${brl2(r.juros)})` : ''), r.forn, r.destino, [r.quadra, r.lotes.split(', ').length > 4 ? r.lotes.split(', ').length + ' lotes' : r.lotes].filter(Boolean).join(' ') || (r.obra === 'Empresa' ? 'Empresa' : 'Geral'), r.conta, r.status, brl2(r.valor), ...(temSaldo ? [r.saldo === undefined ? '' : brl2(r.saldo)] : [])].map(P));
  body.push(['', 'Total', '', '', '', '', '', P(brl2(x.tot)), ...(temSaldo ? [''] : [])]);
  const iV = head.indexOf('Valor');
  autoTable(pdf, { startY: y, head: [head], body, margin: { left: 36, right: 36, bottom: 34 }, styles: { fontSize: 7.5, cellPadding: 3, textColor: [15, 27, 45], overflow: 'linebreak' },
    headStyles: { fillColor: NAVY, textColor: 255, fontStyle: 'bold' }, alternateRowStyles: { fillColor: [247, 248, 251] },
    columnStyles: { 0: { cellWidth: 58 }, 1: { cellWidth: 200 }, 2: { cellWidth: 110 }, 3: { cellWidth: 80 }, 4: { cellWidth: 70 }, 6: { cellWidth: 52 } },
    didParseCell: d => { if (d.column.index >= iV) d.cell.styles.halign = 'right'; if (d.section === 'body') { if (d.row.index === body.length - 1) { d.cell.styles.fontStyle = 'bold'; d.cell.styles.fillColor = [226, 231, 240]; } else if (d.column.index === iV) { const v = L[d.row.index].valor; d.cell.styles.textColor = v < 0 ? [176, 42, 42] : v > 0 ? [22, 120, 74] : [15, 27, 45]; } } } });
  const np = pdf.getNumberOfPages(); for (let i = 1; i <= np; i++) { pdf.setPage(i); pdf.setFontSize(8); pdf.setTextColor(140); pdf.text(`${i} / ${np}`, W - 36, H - 18, { align: 'right' }); pdf.text('SFG Incorporadora', 36, H - 18); }
  await baixarArquivo(pdf.output('blob'), nomeArqLista(x, 'pdf'));
}
