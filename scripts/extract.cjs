const fs = require('node:fs');
const proj4 = require(process.argv[4]);
const input = process.argv[2];
const output = process.argv[3];
const file = fs.readdirSync(input,{recursive:true}).find(name => name.toLowerCase().endsWith('.dbf'));
if (!file) throw new Error('O arquivo DBF do DER-SP não foi encontrado.');
const path = require('node:path').join(input,file.slice(0,-4));
const dbf = fs.readFileSync(path+'.dbf');
const shp = fs.readFileSync(path+'.shp');
const conservacao = require('./conservacao.json');
const artesp = JSON.parse(fs.readFileSync(process.argv[5], 'utf8'));
if (!artesp.success || !artesp.result.total || artesp.result.records.length !== artesp.result.total) {
  throw new Error('A consulta à malha da ARTESP retornou uma lista incompleta.');
}

const codigo = road => road.replace(/[^a-z0-9]/gi, '').toUpperCase();
const bloqueios = new Map();
for (const row of artesp.result.records) {
  if (!row.RODOVIA || !row.KM_INICIAL?.trim() || !row.KM_FINAL?.trim()) continue;
  const foraDaConservacao = ['ARTESP', 'ANTT', 'PREFEITURA'].includes(row.ADMINISTRACAO)
    || row.CONCESSIONARIA === 'PREFEITURA';
  if (!foraDaConservacao) continue;
  const road = codigo(row.RODOVIA);
  const limits = [Number(row.KM_INICIAL), Number(row.KM_FINAL)];
  const start = Math.min(...limits);
  let end = Math.max(...limits);
  // O Decreto 69.510/2025 limita a concessão da Via Raposo neste acesso ao km 2,100.
  if (road === 'SPA204270' && row.CONCESSIONARIA === 'VIA RAPOSO') end = Math.min(end, 2.1);
  if (!(end > start)) continue;
  if (!bloqueios.has(road)) bloqueios.set(road, []);
  bloqueios.get(road).push([start, end]);
}
for (const ranges of bloqueios.values()) ranges.sort((a, b) => a[0] - b[0]);

function recortePermitido(road, start, end) {
  const blocked = bloqueios.get(road) ?? [];
  const ranges = [];
  for (const [low, high] of conservacao[road] ?? []) {
    let cursor = Math.max(low, start);
    const limit = Math.min(high, end);
    for (const [from, to] of blocked) {
      if (to <= cursor) continue;
      if (from >= limit) break;
      if (from > cursor) ranges.push([cursor, from]);
      cursor = Math.max(cursor, to);
    }
    if (cursor < limit) ranges.push([cursor, limit]);
  }
  return ranges;
}

function recortarTraçado(lines, start, end, from, to) {
  if (from === start && to === end) return lines;
  if (from === end && to === start) return lines.map(line => [...line].reverse()).reverse();
  const rad = Math.PI / 180;
  let distance = 0;
  const parts = lines.map(line => line.slice(1).map((point, index) => {
    const previous = line[index];
    const [lon1, lat1] = previous.map(value => value * rad);
    const [lon2, lat2] = point.map(value => value * rad);
    const h = Math.sin((lat2 - lat1) / 2) ** 2 +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin((lon2 - lon1) / 2) ** 2;
    const length = 2 * Math.asin(Math.sqrt(Math.min(1, h)));
    const edge = {previous, point, start: distance, length};
    distance += length;
    return edge;
  }));
  const limits = [from, to].map(km => distance * (km - start) / (end - start));
  const low = Math.min(...limits);
  const high = Math.max(...limits);
  const clipped = parts.map(edges => {
    const part = [];
    for (const edge of edges) {
      const first = Math.max(low, edge.start);
      const last = Math.min(high, edge.start + edge.length);
      if (!(last > first)) continue;
      const pointAt = position => edge.previous.map((value, index) =>
        +(value + (edge.point[index] - value) * (position - edge.start) / edge.length).toFixed(6));
      if (!part.length) part.push(pointAt(first));
      part.push(pointAt(last));
    }
    return part;
  }).filter(line => line.length > 1);
  return start > end ? clipped.map(line => line.reverse()).reverse() : clipped;
}

const records = [];
const projection = proj4('+proj=poly +lat_0=0 +lon_0=-54 +x_0=5000000 +y_0=10000000 +ellps=GRS80 +units=m','WGS84');
let row = dbf.readUInt16LE(8);
for(let pos=100; pos<shp.length; row+=dbf.readUInt16LE(10)){
  const end=pos+8+shp.readInt32BE(pos+4)*2;
  const p=pos+8; pos=end;
  const field=(offset,len)=>dbf.toString('utf8',row+offset,row+offset+len).trim();
  const admin = field(1004,15);
  // Conservado identifica a residência responsável, inclusive nas divisas entre regionais.
  const conservacao = field(1019,50);
  if (admin !== 'DER' || !/^02\.\d{2}$/.test(conservacao) || field(2929,3) !== 'Sim' || shp.readInt32LE(p) !== 13) continue;
  const count=shp.readInt32LE(p+36), points=shp.readInt32LE(p+40);
  const lines=[];
  for(let j=0;j<count;j++){
    const first=shp.readInt32LE(p+44+j*4);
    const last=j+1<count?shp.readInt32LE(p+48+j*4):points;
    const line=[];
    for(let k=first;k<last;k++){
      const at=p+44+count*4+k*16;
      const point=projection.forward([shp.readDoubleLE(at),shp.readDoubleLE(at+8)]);
      line.push(point.map(n=>+n.toFixed(6)));
    }
    if(line.length>1) lines.push(line);
  }
  const start=Number(field(446,10)),finish=Number(field(456,10));
  if(!field(446,10)||!field(456,10)||!Number.isFinite(start)||!Number.isFinite(finish)||!lines.length) continue;
  const road = field(1,30);
  for (const [from,to] of recortePermitido(codigo(road), Math.min(start,finish), Math.max(start,finish))) {
    const clipped = recortarTraçado(lines,start,finish,from,to);
    if (clipped.length) records.push({road,town:field(131,100),start:from,finish:to,admin,id:field(2635,254),lines:clipped});
  }
}
if (!records.length) throw new Error('A fonte não contém trechos ativos da CGR.02 administrados pelo DER-SP.');
fs.writeFileSync(output,'globalThis.malha = '+JSON.stringify(records)+';\n');
