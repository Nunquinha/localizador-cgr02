const caboclos = [
  [-24.40058,-48.64534], [-24.39891,-48.63861], [-24.39285,-48.63187], [-24.39085,-48.62987],
  [-24.39921,-48.62121], [-24.39814,-48.61497], [-24.39896,-48.60818], [-24.40101,-48.60081],
  [-24.40387,-48.59420], [-24.40732,-48.58807], [-24.40719,-48.58176], [-24.40917,-48.57589],
  [-24.40977,-48.57285], [-24.41696,-48.57114], [-24.42346,-48.57677], [-24.43065,-48.58255],
  [-24.43731,-48.58936], [-24.44300,-48.59517], [-24.44174,-48.60124], [-24.44188,-48.60840]
];
const cadastrado = (road, km) => road === 'SPA 294/250' ? caboclos[km] : undefined;
const traçadoPendente = segment => segment.localizacaoPendente || segment.id === '250SPA8009';

const derSegments = malha.filter(segment => segment.admin === 'DER');
const roads = new Map();
for (const segment of derSegments) {
  if (!roads.has(segment.road)) roads.set(segment.road, []);
  roads.get(segment.road).push(segment);
}
const road = document.querySelector('#road');
const km = document.querySelector('#km');
const kmEnd = document.querySelector('#km-end');
const form = document.querySelector('#search');
const stretchResult = document.querySelector('#stretch-result');
let rangeMode = false;
let nextRangeField = km;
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
const network = L.polyline(derSegments.filter(segment => !traçadoPendente(segment)).flatMap(segment => coordinates(segment.lines)), {
  color:'#237a57', weight:2, opacity:.7, interactive:false
}).addTo(map);
map.fitBounds(network.getBounds(), {padding:[20,20]});
const roadLayer = L.featureGroup().addTo(map);
const kmLayer = L.layerGroup().addTo(map);
const rangeLayer = L.featureGroup().addTo(map);
const markers = L.featureGroup().addTo(map);
function geometry(segment) {
  const lines = coordinates(segment.lines);
  let meters = 0;
  const edges = lines.flatMap((line, part) => line.slice(1).map((point,index) => {
    const previous = line[index];
    const length = map.distance(previous,point);
    const edge = {previous, point, length, part, start:meters};
    meters += length;
    return edge;
  })).filter(edge => edge.length > 0);
  return {lines, edges, meters};
}
function along(segment, target, meters) {
  return segment.start === segment.finish ? 0 : meters * (target-segment.start)/(segment.finish-segment.start);
}
function interpolate(edge, distance) {
  const fraction = (distance-edge.start)/edge.length;
  return edge.previous.map((value,index) => value+(edge.point[index]-value)*fraction);
}
function locate(segment, target) {
  const known = cadastrado(segment.road,target);
  if (known) return known;
  if (traçadoPendente(segment)) return null;
  const {lines, edges, meters} = geometry(segment);
  if (!edges.length) return lines[0][0];
  const distance = along(segment,target,meters);
  const edge = edges.find(entry => distance <= entry.start+entry.length);
  return edge ? interpolate(edge,distance) : edges.at(-1).point;
}
function clip(segment, from, to) {
  const {edges, meters} = geometry(segment);
  const distances = [along(segment,from,meters),along(segment,to,meters)];
  const min = Math.min(...distances);
  const max = Math.max(...distances);
  const parts = new Map();
  for (const edge of edges) {
    const start = Math.max(min,edge.start);
    const end = Math.min(max,edge.start+edge.length);
    if (end <= start) continue;
    if (!parts.has(edge.part)) parts.set(edge.part,[interpolate(edge,start)]);
    parts.get(edge.part).push(interpolate(edge,end));
  }
  return [...parts.values()];
}
function revealMap() {
  if (window.matchMedia('(max-width: 750px)').matches) mapPanel.scrollIntoView({block:'start'});
}
function focusPoint(point) {
  map.setView(point, 15);
  revealMap();
}
document.querySelector('#show-all').addEventListener('click', () => {
  const bounds = markers.getBounds();
  if (rangeLayer.getLayers().length) bounds.extend(rangeLayer.getBounds());
  if (bounds.isValid()) map.fitBounds(bounds, {padding:[38,38], maxZoom:15});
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
      if (!point || !bounds.contains(point)) continue;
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
        if (rangeMode) {
          if (!km.value.trim()) nextRangeField = km;
          nextRangeField.value = String(value);
          if (nextRangeField === km) {
            nextRangeField = kmEnd;
            mapHint.textContent = 'Toque em outro marco para definir o km final.';
          } else {
            nextRangeField = km;
            form.requestSubmit();
          }
          return;
        }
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
  updateMapHint();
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
  const lines = segments.filter(segment => !traçadoPendente(segment)).flatMap(segment => coordinates(segment.lines));
  L.polyline(lines, {color:'#fff',weight:8,opacity:.9,interactive:false}).addTo(roadLayer);
  L.polyline(lines, {color:'#18915e',weight:5,interactive:false}).addTo(roadLayer);
  if (roadLayer.getBounds().isValid()) map.fitBounds(roadLayer.getBounds(), {padding:[24,24],maxZoom:15});
  renderKmMarkers();
}
road.addEventListener('input', () => {
  status.textContent = '';
  updateRoad(resolveRoad(road.value));
});
function updateMapHint() {
  mapHint.textContent = activeRoad
    ? (rangeMode ? 'Toque nos marcos inicial e final.' : 'Toque em um marco para adicionar um ponto.')
    : 'Selecione uma rodovia para ver os quilômetros.';
}
for (const [button, isRange] of [
  [document.querySelector('#mode-point'),false],
  [document.querySelector('#mode-range'),true]
]) {
  button.addEventListener('click', () => {
    rangeMode = isRange;
    nextRangeField = km;
    document.querySelector('#mode-point').setAttribute('aria-pressed', String(!isRange));
    document.querySelector('#mode-range').setAttribute('aria-pressed', String(isRange));
    document.querySelector('#end-field').hidden = !isRange;
    kmEnd.required = isRange;
    document.querySelector('#km-label').textContent = isRange ? 'Km inicial' : 'Quilômetro';
    document.querySelector('#submit-search').textContent = isRange ? 'Traçar trecho no mapa' : 'Adicionar ponto';
    status.textContent = '';
    updateMapHint();
  });
}
document.querySelector('#clear-stretch').addEventListener('click', () => {
  rangeLayer.clearLayers();
  stretchResult.hidden = true;
  status.textContent = 'Trecho removido.';
});
for (const field of [km,kmEnd]) field.addEventListener('input', () => { status.textContent = ''; });
function showRange(name, first, last) {
  if (first >= last) {
    status.textContent = 'O km final precisa ser maior que o inicial.';
    kmEnd.focus();
    return;
  }
  const hits = roads.get(name).map(segment => ({
    segment,
    start:Math.max(first,Math.min(segment.start,segment.finish)),
    end:Math.min(last,Math.max(segment.start,segment.finish))
  })).filter(hit => hit.end > hit.start && !traçadoPendente(hit.segment)).sort((a,b)=>a.start-b.start);
  const lines = hits.flatMap(hit => clip(hit.segment,hit.start,hit.end));
  if (!lines.length) {
    status.textContent = 'Esse intervalo não tem traçado disponível para localizar no mapa.';
    return;
  }
  let coveredEnd = first;
  let missing = false;
  for (const hit of hits) {
    missing ||= hit.start > coveredEnd + .000001;
    coveredEnd = Math.max(coveredEnd,hit.end);
  }
  missing ||= coveredEnd < last - .000001;
  rangeLayer.clearLayers();
  L.polyline(lines,{color:'#482c12',weight:11,opacity:.9,interactive:false}).addTo(rangeLayer);
  L.polyline(lines,{color:'#ffca57',weight:7,interactive:false}).addTo(rangeLayer);
  for (const [value,label] of [[first,'Início'],[last,'Fim']]) {
    const match = roads.get(name).find(segment => containsKm(segment,value));
    const point = match && locate(match,value);
    if (!point) continue;
    L.marker(point,{
      icon:L.divIcon({className:'range-marker',html:label,iconSize:[44,24],iconAnchor:[22,12]}),
      title:label+' · km '+number.format(value), zIndexOffset:400
    }).addTo(rangeLayer);
  }
  document.querySelector('#stretch-title').textContent = name + ' · km ' + number.format(first) + ' a ' + number.format(last);
  document.querySelector('#stretch-detail').textContent = missing ? 'Cobertura parcial na base oficial' : 'Trecho destacado no mapa';
  stretchResult.hidden = false;
  status.textContent = missing ? 'Há partes desse intervalo sem traçado cadastrado. O mapa destaca apenas os trechos disponíveis.' : 'Trecho destacado.';
  map.fitBounds(rangeLayer.getBounds(), {padding:[32,32],maxZoom:16});
  revealMap();
}
form.addEventListener('submit', event => {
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
    status.textContent = 'Rodovia sem trecho do DER cadastrado na CGR.02.';
    road.focus();
    return;
  }
  road.value = name;
  const target = Number(input.replace(',','.'));
  updateRoad(name);
  if (rangeMode) {
    const end = kmEnd.value.trim();
    if (!/^\d+(?:[.,]\d{1,3})?$/.test(end)) {
      status.textContent = 'Informe um km final válido.';
      kmEnd.focus();
      return;
    }
    showRange(name,target,Number(end.replace(',','.')));
    updateMapHint();
    return;
  }
  addPoints(name,target);
});
function addPoints(name,target) {
  const matches = roads.get(name).filter(segment => containsKm(segment,target));
  if (!matches.length) {
    status.textContent = 'Esse km não consta nos trechos do DER cadastrados na CGR.02.';
    return;
  }
  const distinct = [];
  for (const segment of matches) {
    const point = locate(segment,target);
    if (point && !distinct.some(entry => map.distance(entry.point,point) < 10)) distinct.push({segment,point});
  }
  if (!distinct.length) {
    status.textContent = 'Este km consta na malha, mas a coordenada precisa de confirmação. Nenhum ponto foi colocado no mapa.';
    return;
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
    const confirmed = Boolean(cadastrado(segment.road,target));
    position.textContent = (confirmed ? 'Coordenada do cadastro CGR.02 · ' : 'Localização estimada · ') + coords.replace(',', ', ');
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
          admin:segment.admin, coords:coords.replace(',', ', '), url:link.href, confirmed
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
const panelMenu = document.querySelector('#panel-menu');
const panelContent = document.querySelector('#panel-content');
const panelToggle = document.querySelector('#toggle-panel');
const panelSummary = panelMenu.querySelector('summary');
const layout = document.querySelector('main');
const backToSearch = document.querySelector('#back-to-search');

function setPanelHidden(hidden) {
  panelContent.hidden = hidden;
  layout.classList.toggle('panel-recolhido',hidden);
  panelToggle.textContent = hidden ? 'Mostrar painel' : 'Ocultar painel';
  panelToggle.setAttribute('aria-expanded',String(!hidden));
  backToSearch.textContent = hidden ? 'Mostrar busca' : 'Voltar à busca';
  requestAnimationFrame(() => map.invalidateSize({pan:false}));
}
panelToggle.addEventListener('click', () => {
  setPanelHidden(!panelContent.hidden);
  panelMenu.open = false;
  panelSummary.focus({preventScroll:true});
});
backToSearch.addEventListener('click', event => {
  event.preventDefault();
  if (panelContent.hidden) setPanelHidden(false);
  km.focus({preventScroll:true});
  km.scrollIntoView({block:'center'});
});
document.addEventListener('click', event => {
  if (panelMenu.open && !panelMenu.contains(event.target)) panelMenu.open = false;
});
panelMenu.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !panelMenu.open) return;
  panelMenu.open = false;
  panelSummary.focus();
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
