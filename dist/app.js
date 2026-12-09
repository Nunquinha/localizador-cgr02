const roads = new Map();
for (const segment of malha) {
  if (!roads.has(segment.road)) roads.set(segment.road, []);
  roads.get(segment.road).push(segment);
}
const road = document.querySelector('#road');
const km = document.querySelector('#km');
const status = document.querySelector('#status');
const results = document.querySelector('#results');
const number = new Intl.NumberFormat('pt-BR', {minimumFractionDigits:3, maximumFractionDigits:3});
for (const name of [...roads.keys()].sort(new Intl.Collator('pt-BR', {numeric:true}).compare)) {
  const option = document.createElement('option');
  option.value = name;
  document.querySelector('#road-list').append(option);
}
function resolveRoad(value) {
  const key = value.toUpperCase().replace(/[\s-]/g,'');
  if (/^\d{1,3}$/.test(key)) return 'SP ' + key.padStart(3,'0');
  const stateRoad = /^SP(\d{1,3})$/.exec(key);
  if (stateRoad) return 'SP ' + stateRoad[1].padStart(3,'0');
  return [...roads.keys()].find(name => name.replace(/\s/g,'') === key);
}
const map = L.map('map', {preferCanvas:true});
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom:19, attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
}).addTo(map);
const coordinates = lines => lines.map(line => line.map(([lon,lat]) => [lat,lon]));
const network = L.polyline(malha.flatMap(segment => coordinates(segment.lines)), {
  color:'#237a57', weight:2, opacity:.7, interactive:false
}).addTo(map);
map.fitBounds(network.getBounds(), {padding:[20,20]});
const selection = L.layerGroup().addTo(map);
function locate(segment, target) {
  const lines = coordinates(segment.lines);
  const edges = lines.flatMap(line => line.slice(1).map((point,index) => {
    const previous = line[index];
    return {previous, point, meters:map.distance(previous, point)};
  })).filter(edge => edge.meters > 0);
  if (!edges.length) return lines[0][0];
  const total = edges.reduce((sum, edge) => sum + edge.meters, 0);
  let remaining = total * (segment.start === segment.finish ? 0 : (target-segment.start)/(segment.finish-segment.start));
  for (const {previous, point, meters} of edges) {
    if (remaining <= meters) {
      return previous.map((value,index) => value + (point[index]-value) * remaining / meters);
    }
    remaining -= meters;
  }
  return edges.at(-1).point;
}
function display(segment, point) {
  selection.clearLayers();
  L.polyline(coordinates(segment.lines), {color:'#16503b', weight:5}).addTo(selection);
  L.circleMarker(point, {radius:9, fillColor:'#f2ad40', fillOpacity:1, color:'#fff', weight:3}).addTo(selection);
  map.setView(point, 15);
}
function reset() {
  status.textContent = '';
  results.replaceChildren();
  selection.clearLayers();
}
road.addEventListener('input', () => {
  reset();
  const segments = roads.get(resolveRoad(road.value)) || [];
  const limits = segments.flatMap(segment => [segment.start,segment.finish]);
  document.querySelector('#coverage').textContent = limits.length
    ? 'Cobertura cadastrada entre km ' + number.format(Math.min(...limits)) + ' e ' + number.format(Math.max(...limits)) + '. Pode haver intervalos.'
    : '';
});
km.addEventListener('input', reset);
document.querySelector('form').addEventListener('submit', event => {
  event.preventDefault();
  reset();
  const input = km.value.trim();
  if (!/^\d+(?:[.,]\d{1,3})?$/.test(input)) {
    status.textContent = 'Informe um km válido, como 12 ou 12,500.';
    km.focus();
    return;
  }
  const name = resolveRoad(road.value);
  if (!roads.has(name)) {
    status.textContent = 'Rodovia não encontrada na CGR.02. Confira o código.';
    road.focus();
    return;
  }
  road.value = name;
  const target = Number(input.replace(',','.'));
  const matches = roads.get(name).filter(segment =>
    target >= Math.min(segment.start,segment.finish) && target <= Math.max(segment.start,segment.finish)
  );
  if (!matches.length) {
    status.textContent = 'Esse km não consta nos trechos cadastrados desta rodovia na CGR.02.';
    return;
  }
  const distinct = [];
  for (const segment of matches) {
    const point = locate(segment,target);
    if (!distinct.some(entry => map.distance(entry.point,point) < 10)) distinct.push({segment,point});
  }
  for (const {segment,point} of distinct) {
    const card = document.createElement('article');
    card.className = 'result';
    const title = document.createElement('h2');
    title.textContent = segment.road + ' · km ' + number.format(target);
    const town = document.createElement('p');
    town.textContent = [segment.town,segment.admin].filter(Boolean).join(' · ');
    const position = document.createElement('p');
    const coords = point.map(value => value.toFixed(6)).join(',');
    position.textContent = 'Localização estimada · ' + coords.replace(',', ', ');
    const link = document.createElement('a');
    link.className = 'maps';
    link.textContent = 'Abrir no Google Maps';
    link.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(coords);
    link.target = '_blank';
    link.rel = 'noopener';
    const pdf = document.createElement('button');
    pdf.type = 'button';
    pdf.className = 'pdf';
    pdf.textContent = 'Baixar PDF';
    pdf.addEventListener('click', async () => {
      pdf.disabled = true;
      try {
        const response = await fetch('./logo-der.jpg');
        if (!response.ok) throw new Error('Logo indisponível');
        const logo = new Uint8Array(await response.arrayBuffer());
        const report = criarPdfDoPonto({
          road:segment.road, km:number.format(target), town:segment.town,
          admin:segment.admin, coords:coords.replace(',', ', '), url:link.href
        }, logo);
        report.save('CGR02-' + segment.road.replace(/[^a-z0-9]+/gi,'-') + '-km-' + number.format(target) + '.pdf');
      } catch {
        status.textContent = 'Não foi possível gerar o PDF. Tente novamente.';
      } finally {
        pdf.disabled = false;
      }
    });
    card.append(title,town,position,link,pdf);
    if (distinct.length > 1) {
      const show = document.createElement('button');
      show.type = 'button';
      show.textContent = 'Mostrar este ponto no mapa';
      show.addEventListener('click', () => display(segment,point));
      card.append(show);
    }
    results.append(card);
  }
  display(distinct[0].segment, distinct[0].point);
  if (distinct.length > 1) status.textContent = 'Há mais de um ponto para esse km. Confira o município antes de abrir o Maps.';
});
let installPrompt;
const install = document.querySelector('#install');
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  install.hidden = false;
});
install.addEventListener('click', async () => {
  if (!installPrompt) return;
  await installPrompt.prompt();
  installPrompt = undefined;
  install.hidden = true;
});
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(error => console.warn(error));
}
