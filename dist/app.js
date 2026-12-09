const roads = new Map();
for (const segment of malha) {
  if (!roads.has(segment.road)) roads.set(segment.road, []);
  roads.get(segment.road).push(segment);
}
const road = document.querySelector('#road');
const km = document.querySelector('#km');
const status = document.querySelector('#status');
const results = document.querySelector('#results');
const saved = document.querySelector('#saved');
const mapPanel = document.querySelector('.map-panel');
const mapTitle = document.querySelector('#map-title');
const mapHint = document.querySelector('#map-hint');
const coverage = document.querySelector('#coverage');
const points = new Map();
let nextPoint = 1;
let activeRoad;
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
const street = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom:19, attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
}).addTo(map);
const satellite = L.tileLayer('https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
  maxZoom:19, attribution:'Imagery &copy; <a href="https://doc.arcgis.com/en/data-appliance/2025/maps/world-imagery.htm">Esri</a>, Maxar, Earthstar Geographics and GIS User Community'
});
for (const [button, layer, otherButton, otherLayer] of [
  [document.querySelector('#street'), street, document.querySelector('#satellite'), satellite],
  [document.querySelector('#satellite'), satellite, document.querySelector('#street'), street]
]) {
  button.addEventListener('click', () => {
    if (map.hasLayer(layer)) return;
    map.removeLayer(otherLayer);
    layer.addTo(map);
    button.setAttribute('aria-pressed', 'true');
    otherButton.setAttribute('aria-pressed', 'false');
  });
}
const coordinates = lines => lines.map(line => line.map(([lon,lat]) => [lat,lon]));
const network = L.polyline(malha.flatMap(segment => coordinates(segment.lines)), {
  color:'#237a57', weight:2, opacity:.7, interactive:false
}).addTo(map);
map.fitBounds(network.getBounds(), {padding:[20,20]});
const roadLayer = L.featureGroup().addTo(map);
const kmLayer = L.layerGroup().addTo(map);
const markers = L.featureGroup().addTo(map);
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
function revealMap() {
  if (window.matchMedia('(max-width: 750px)').matches) mapPanel.scrollIntoView({block:'start'});
}
function focusPoint(point) {
  map.setView(point, 15);
  revealMap();
}
document.querySelector('#show-all').addEventListener('click', () => {
  if (points.size) map.fitBounds(markers.getBounds(), {padding:[38,38], maxZoom:15});
  revealMap();
});
function containsKm(segment, value) {
  return value >= Math.min(segment.start,segment.finish) && value <= Math.max(segment.start,segment.finish);
}
function renderKmMarkers() {
  kmLayer.clearLayers();
  if (!activeRoad) return;
  const zoom = map.getZoom();
  const step = zoom >= 14 ? 1 : zoom >= 12 ? 2 : zoom >= 10 ? 5 : 10;
  const bounds = map.getBounds().pad(.1);
  const shown = [];
  for (const segment of roads.get(activeRoad)) {
    const min = Math.min(segment.start,segment.finish);
    const max = Math.max(segment.start,segment.finish);
    for (let value = Math.ceil(min / step) * step; value <= max; value += step) {
      const point = locate(segment,value);
      if (!bounds.contains(point)) continue;
      const pixel = map.latLngToContainerPoint(point);
      if (shown.some(previous => Math.abs(previous.x-pixel.x)<57 && Math.abs(previous.y-pixel.y)<25)) continue;
      shown.push(pixel);
      const label = 'km ' + value;
      const marker = L.marker(point, {
        icon:L.divIcon({className:'km-marker',html:label,iconSize:[52,22],iconAnchor:[26,11]}),
        title:activeRoad + ' · ' + label,
        alt:activeRoad + ' · ' + label,
        zIndexOffset:-100
      }).addTo(kmLayer);
      marker.on('click', () => {
        km.value = String(value);
        addPoints(activeRoad,value);
      });
    }
  }
}
map.on('moveend', renderKmMarkers);
function updateRoad(name) {
  if (name === activeRoad) return;
  activeRoad = name;
  roadLayer.clearLayers();
  kmLayer.clearLayers();
  coverage.replaceChildren();
  mapTitle.textContent = name || 'Malha CGR.02';
  mapHint.textContent = name ? 'Toque em um marco de km para adicionar um ponto.' : 'Selecione uma rodovia para ver os quilômetros.';
  network.setStyle({opacity:name ? .22 : .7});
  if (!name) return;
  const segments = roads.get(name);
  const intervals = segments.map(s => [Math.min(s.start,s.finish),Math.max(s.start,s.finish)]).sort((a,b)=>a[0]-b[0]);
  const ranges = [];
  for (const [start,end] of intervals) {
    const previous = ranges.at(-1);
    if (previous && start <= previous[1]) previous[1] = Math.max(end,previous[1]);
    else ranges.push([start,end]);
  }
  const details = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = 'Km cadastrados · ' + ranges.length + (ranges.length === 1 ? ' intervalo' : ' intervalos');
  details.append(summary);
  const list = document.createElement('ul');
  for (const [start,end] of ranges) {
    const item = document.createElement('li');
    item.textContent = 'km ' + number.format(start) + ' a ' + number.format(end);
    list.append(item);
  }
  details.append(list);
  details.open = ranges.length <= 3;
  coverage.append(details);
  const lines = segments.flatMap(segment => coordinates(segment.lines));
  L.polyline(lines, {color:'#fff',weight:8,opacity:.9,interactive:false}).addTo(roadLayer);
  L.polyline(lines, {color:'#18915e',weight:5,interactive:false}).addTo(roadLayer);
  map.fitBounds(roadLayer.getBounds(), {padding:[24,24],maxZoom:15});
  renderKmMarkers();
}
road.addEventListener('input', () => {
  status.textContent = '';
  updateRoad(resolveRoad(road.value));
});
km.addEventListener('input', () => { status.textContent = ''; });
document.querySelector('form').addEventListener('submit', event => {
  event.preventDefault();
  status.textContent = '';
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
  updateRoad(name);
  addPoints(name,target);
});
function addPoints(name,target) {
  const matches = roads.get(name).filter(segment => containsKm(segment,target));
  if (!matches.length) {
    status.textContent = 'Esse km não consta nos trechos cadastrados desta rodovia na CGR.02.';
    return;
  }
  const distinct = [];
  for (const segment of matches) {
    const point = locate(segment,target);
    if (!distinct.some(entry => map.distance(entry.point,point) < 10)) distinct.push({segment,point});
  }
  let added = 0;
  for (const {segment,point} of distinct) {
    const key = name + '/' + target + '/' + point.join(',');
    if (points.has(key)) continue;
    added++;
    const index = nextPoint++;
    const marker = L.marker(point, {
      icon:L.divIcon({className:'saved-marker',html:String(index),iconSize:[30,30],iconAnchor:[15,15]}),
      title:'Ponto ' + index + ' · ' + name + ' · km ' + number.format(target),
      zIndexOffset:500
    }).addTo(markers);
    marker.bindTooltip(name + ' · km ' + number.format(target));
    points.set(key,marker);
    const card = document.createElement('article');
    card.className = 'result';
    const title = document.createElement('h2');
    title.textContent = segment.road + ' · km ' + number.format(target);
    const badge = document.createElement('span');
    badge.className = 'point-badge';
    badge.textContent = index;
    badge.setAttribute('aria-label','Ponto ' + index);
    title.prepend(badge);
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
    const actions = document.createElement('div');
    actions.className = 'point-actions';
    const show = document.createElement('button');
    show.type = 'button';
    show.textContent = 'Ver no mapa';
    show.addEventListener('click', () => focusPoint(point));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remover';
    remove.setAttribute('aria-label','Remover ponto ' + index);
    remove.addEventListener('click', () => {
      markers.removeLayer(marker);
      points.delete(key);
      card.remove();
      saved.hidden = !points.size;
      status.textContent = 'Ponto removido.';
    });
    actions.append(show,remove);
    card.append(title,town,position,link,pdf,actions);
    results.prepend(card);
    marker.on('click', () => card.scrollIntoView({block:'nearest'}));
  }
  saved.hidden = !points.size;
  status.textContent = added
    ? (distinct.length > 1 ? 'Há mais de um local nesse km. Confira o município de cada ponto.' : 'Ponto adicionado.')
    : 'Esse ponto já está no mapa.';
  if (distinct.length > 1) {
    map.fitBounds(L.latLngBounds(distinct.map(entry => entry.point)), {padding:[38,38],maxZoom:15});
    revealMap();
  } else {
    focusPoint(distinct[0].point);
  }
}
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
