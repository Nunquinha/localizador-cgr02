'use strict';
globalThis.criarPdfDoPonto = function ({road, km, town, admin, coords, url, confirmed}, logo, date = new Date()) {
  const {jsPDF} = globalThis.jspdf;
  const pdf = new jsPDF({unit:'mm', format:'a4'});
  const dark = '#253d32', muted = '#51675d';
  const margin=15, right=195;
  pdf.setProperties({title:'Localização rodoviária - '+road+' km '+km, subject:'CGR.02 - Regional de Itapetininga'});
  pdf.addImage(logo,'JPEG',margin,13,21,16,undefined,'FAST');
  pdf.setTextColor(muted).setFont('helvetica','bold').setFontSize(9);
  pdf.text('DER · CGR.02 | REGIONAL DE ITAPETININGA',42,16);
  pdf.setTextColor(dark).setFontSize(18);
  pdf.text('Localização rodoviária',42,25);
  pdf.setDrawColor('#e7cf00').setLineWidth(1);
  pdf.line(margin,34,right,34);
  const issued = new Intl.DateTimeFormat('pt-BR',{
    dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'
  }).format(date);
  pdf.setTextColor(muted).setFont('helvetica','normal').setFontSize(9);
  pdf.text('Emitido em '+issued+' · Horário de Brasília',margin,42);
  pdf.setFillColor('#eff3ef').roundedRect(margin,49,180,20,2,2,'F');
  pdf.setTextColor(dark).setFont('helvetica','bold').setFontSize(16);
  pdf.text(road+' · km '+km,margin+4,61);
  let y=77;
  for (const [label,value] of [['Município',town],['Administração',admin],[confirmed ? 'Coordenadas cadastradas' : 'Coordenadas estimadas',coords]]) {
    pdf.setFillColor(y===87?'#ffffff':'#f4f7f4').rect(margin,y,180,10,'F');
    pdf.setFont('helvetica','bold').setFontSize(9).text(label,margin+4,y+6.3);
    pdf.setFont('helvetica','normal').text(value || 'Sem indicação na base',margin+58,y+6.3);
    y+=10;
  }
  pdf.setTextColor(muted).setFontSize(9);
  pdf.text(confirmed ? 'Coordenada do cadastro Malha Detalhada da CGR.02.' : 'Ponto estimado ao longo do traçado entre os quilômetros cadastrados pelo DER-SP.',margin,y+10);
  pdf.setTextColor('#1c6a49').setFont('helvetica','bold').textWithLink('Abrir localização no Google Maps',margin,y+19,{url});
  pdf.setDrawColor('#d7e1da').setLineWidth(.25).line(margin,282,right,282);
  pdf.setTextColor(muted).setFont('helvetica','normal').setFontSize(8);
  pdf.text('Fonte: DER-SP · Sistema Rodoviário Estadual · Desenvolvido por Vinicius Vaz Vieira',margin,287);
  pdf.text('1 / 1',right,287,{align:'right'});
  return pdf;
};
