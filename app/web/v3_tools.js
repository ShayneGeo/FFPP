'use strict';

const V3 = {
  settings: JSON.parse(localStorage.getItem('ffp-v3-settings') || '{}'),
  customVariables: [],
  mapState: 'All',
  lastHourly: []
};

function downloadText(name, text, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function setStatus(text, kind = '') {
  const n = $('status');
  n.textContent = text;
  n.classList.toggle('error', kind === 'error');
}

function addStation(station) {
  if (!station || chosen.some(x => x.id === station.id)) return;
  if (chosen.length >= 10) { setStatus('A working set can contain up to 10 stations.', 'error'); return; }
  chosen.push({ ...station, weight: 1 });
  selection();
  changed();
}

function workingSetView() {
  const c = $('content');
  c.innerHTML = panel('Four-step workflow', `
    <div class="workflow">
      <div><strong>Select stations</strong><span>Use the map or catalog search. Combine up to ten RAWS in a weighted SIG.</span></div>
      <div><strong>Choose the period</strong><span>Set reference years and seasonal start/end dates.</span></div>
      <div><strong>Choose NFDRS model</strong><span>Select V, W, X, Y, or Z for FEMS-calculated NFDRS2016 indices.</span></div>
      <div><strong>Load and analyze</strong><span>Weather loads now. Fire occurrence loads after an association area is selected.</span></div>
    </div>`) + panel('Current selection', chosen.length ? table(['Station', 'ID', 'State', 'Agency', 'Weight'], chosen.map(s => [s.name, s.id, s.state, s.agency, fmt(Number.isFinite(+s.weight) ? +s.weight : 1, 2)])) : notice('No stations selected. Open Station map or use catalog search.'));
}

function stationMap() {
  const c = $('content');
  const states = ['All', ...new Set(catalog.map(s => s.state).filter(Boolean))];
  c.innerHTML = panel('Select RAWS on the map', `
    <div class="controls">
      <label>State or territory<select id="mapstate">${opt(states, V3.mapState)}</select></label>
      <label>Find station<input id="mapsearch" placeholder="Name or ID"></label>
      <button id="mapfind">Find</button>
      <button id="mapclear" class="danger">Clear selected</button>
    </div>
    <div id="stationmap" class="map"></div>
    <div id="mapmessage" class="muted">Click a point to add or remove a station. Orange points are selected.</div>
  `) + panel('Selected stations', '<div id="mapchosen"></div>');

  function draw() {
    V3.mapState = val('mapstate');
    const q = val('mapsearch').trim().toLowerCase();
    let visible = catalog.filter(s => V3.mapState === 'All' || s.state === V3.mapState);
    if (q) visible = visible.filter(s => `${s.name} ${s.id} ${s.state}`.toLowerCase().includes(q));
    const ids = new Set(chosen.map(s => s.id));
    const base = visible.filter(s => !ids.has(s.id));
    const selected = catalog.filter(s => ids.has(s.id));
    Plotly.newPlot('stationmap', [
      { type: 'scattergeo', mode: 'markers', lon: base.map(s => s.lon), lat: base.map(s => s.lat), text: base.map(s => `${s.name} (${s.id}) · ${s.state}`), customdata: base.map(s => s.id), hovertemplate: '%{text}<extra></extra>', marker: { size: 6, color: '#70d4ca', opacity: .72, line: { width: 0 } }, name: 'Catalog' },
      { type: 'scattergeo', mode: 'markers', lon: selected.map(s => s.lon), lat: selected.map(s => s.lat), text: selected.map(s => `${s.name} (${s.id}) · ${s.state}`), customdata: selected.map(s => s.id), hovertemplate: '%{text}<extra></extra>', marker: { size: 10, color: '#fb9055', line: { color: '#fff3e9', width: 1 } }, name: 'Selected' }
    ], {
      paper_bgcolor: 'transparent', plot_bgcolor: 'transparent', font: { color: '#d5e2ee' }, margin: { l: 0, r: 0, t: 10, b: 0 },
      geo: { scope: 'usa', projection: { type: 'albers usa' }, bgcolor: 'transparent', showland: true, landcolor: '#1b3041', showlakes: true, lakecolor: '#0d1621', subunitcolor: '#577084', countrycolor: '#577084' },
      legend: { orientation: 'h' }, dragmode: 'pan'
    }, { responsive: true, displaylogo: false, scrollZoom: true }).then(() => {
      const map = $('stationmap');
      map.on('plotly_click', e => {
        const id = String(e.points?.[0]?.customdata || '');
        if (!id) return;
        if (chosen.some(s => s.id === id)) chosen = chosen.filter(s => s.id !== id);
        else addStation(catalog.find(s => s.id === id));
        selection(); changed(); draw();
      });
    }).catch(e => $('mapmessage').textContent = `Map could not render: ${e.message}`);
    $('mapchosen').innerHTML = chosen.length ? table(['Station', 'ID', 'State', 'Weight'], chosen.map(s => [s.name, s.id, s.state, fmt(Number.isFinite(+s.weight) ? +s.weight : 1, 2)])) : notice('No stations selected.');
  }
  $('mapstate').onchange = draw;
  $('mapfind').onclick = draw;
  $('mapsearch').onkeydown = e => { if (e.key === 'Enter') draw(); };
  $('mapclear').onclick = () => { chosen = []; selection(); changed(); draw(); };
  draw();
}

function sigEditor() {
  const c = $('content');
  if (!chosen.length) { c.innerHTML = notice('Select at least one station first.'); return; }
  c.innerHTML = panel('Stations and weighted SIG', `
    <p class="muted">Weights are relative. A 2:1 pair gives the first station twice the influence of the second. Only dates with complete records for every station are used.</p>
    <div class="sig-grid">${chosen.map(s => `<label>${safe(s.name)} <span>${safe(s.id)}</span><input type="number" min="0.01" step="0.01" value="${Number.isFinite(+s.weight) ? +s.weight : 1}" data-weight="${safe(s.id)}"></label>`).join('')}</div>
    <div class="controls"><button id="normalize">Normalize to 100%</button><button id="applyweights" class="primary-inline">Apply weights</button></div>
    <div id="weightstatus"></div>
  `) + panel('Catalog metadata', table(['Name', 'ID', 'State', 'Agency', 'Latitude', 'Longitude', 'Catalog start'], chosen.map(s => [s.name, s.id, s.state, s.agency, s.lat, s.lon, s.periodStart])));
  const read = () => [...c.querySelectorAll('[data-weight]')].map(n => ({ id: n.dataset.weight, input: n, value: +n.value }));
  $('normalize').onclick = () => { const a = read(), total = a.reduce((s, x) => s + (x.value > 0 ? x.value : 0), 0); if (!total) return; a.forEach(x => x.input.value = (100 * x.value / total).toFixed(2)); };
  $('applyweights').onclick = () => { const a = read(); if (a.some(x => !Number.isFinite(x.value) || x.value <= 0)) { $('weightstatus').innerHTML = notice('Every weight must be greater than zero.'); return; } for (const x of a) chosen.find(s => s.id === x.id).weight = x.value; selection(); changed(); $('weightstatus').innerHTML = notice('Weights applied. Reload the working set to recalculate the SIG.'); };
}

function dataQuality() {
  const dates = daily.map(d => d.date), gaps = [];
  for (let i = 1; i < dates.length; i++) { const days = Math.round((utcD(dates[i]) - utcD(dates[i - 1])) / 86400000); if (days > 1) gaps.push([dates[i - 1], dates[i], days - 1]); }
  const coverage = variables.map(k => { const count = daily.filter(d => Number.isFinite(d[k])).length; return [k, LABELS[k] || k, count, fmt(100 * count / Math.max(1, daily.length), 1) + '%', daily.length - count]; });
  const years = [...new Set(dates.map(d => d.slice(0, 4)))];
  $('content').innerHTML = panel('Completeness summary', `<div class="cards">${[
    ['Common dates', daily.length], ['Years represented', years.length], ['Detected gaps', gaps.length], ['Largest gap', gaps.length ? Math.max(...gaps.map(g => g[2])) + ' days' : '0 days']
  ].map(([l, v]) => `<div class="stat"><span class="muted">${l}</span><strong>${v}</strong></div>`).join('')}</div>` + notice('The working set retains dates shared by every selected station. A gap is not treated as a zero.')) + panel('Variable coverage', table(['Variable', 'Description', 'Present', 'Coverage', 'Missing'], coverage)) + panel('Largest date gaps', gaps.length ? table(['Previous date', 'Next date', 'Missing days'], gaps.sort((a, b) => b[2] - a[2]).slice(0, 100)) : notice('No gaps were detected between the first and last returned dates.'));
}

function userVariables() {
  const c = $('content');
  const choices = variables.slice();
  c.innerHTML = panel('Create a derived analysis variable', `
    <div class="controls">
      <label>Variable name<input id="uvname" maxlength="16" placeholder="e.g. DryWind"></label>
      <label>First variable<select id="uva">${metrics()}</select></label>
      <label>Operation<select id="uvop">${opt(['+', '-', '×', '÷', 'min', 'max'])}</select></label>
      <label>Second variable<select id="uvb">${metrics('WindMax')}</select></label>
      <button id="uvadd">Add variable</button>
    </div><div id="uvstatus"></div>
  `) + panel('Current variables', table(['Key', 'Description', 'Source'], choices.map(k => [k, LABELS[k] || k, V3.customVariables.includes(k) ? 'User formula' : 'FEMS / built-in'])));
  $('uvadd').onclick = () => {
    const name = val('uvname').trim().replace(/[^A-Za-z0-9_]/g, '');
    if (!name || variables.includes(name)) { $('uvstatus').innerHTML = notice('Enter a unique letters/numbers/underscore name.'); return; }
    const a = val('uva'), b = val('uvb'), op = val('uvop');
    for (const d of daily) {
      const x = d[a], y = d[b]; let z = null;
      if (Number.isFinite(x) && Number.isFinite(y)) z = op === '+' ? x + y : op === '-' ? x - y : op === '×' ? x * y : op === '÷' ? (y === 0 ? null : x / y) : op === 'min' ? Math.min(x, y) : Math.max(x, y);
      d[name] = z;
    }
    variables.push(name); LABELS[name] = `${a} ${op} ${b}`; V3.customVariables.push(name);
    $('uvstatus').innerHTML = notice(`${name} is now available in analysis-variable menus for this session.`);
  };
}

function consecutiveWindow(list, start, length) {
  if (start + length > list.length) return null;
  const a = list.slice(start, start + length);
  for (let i = 1; i < a.length; i++) if (addDays(a[i - 1].date, 1) !== a[i].date) return null;
  return a;
}

function aggregateWindow(windowRows, key, category) {
  const a = windowRows.map(d => d[key]).filter(Number.isFinite);
  if (a.length !== windowRows.length) return null;
  return category === 'Sum' ? a.reduce((s, x) => s + x, 0) : category === 'Max' ? Math.max(...a) : category === 'Min' ? Math.min(...a) : category === 'Daily' ? a.at(-1) : avg(a);
}

function eventLocatorRows(criteria, length, logic) {
  const source = daily.filter(d => FFPStats.inSeason(d.date, working.begin, working.finish));
  const windows = [];
  for (let i = 0; i < source.length; i++) { const w = consecutiveWindow(source, i, length); if (w) windows.push(w); }
  const distributions = criteria.map(cr => windows.map(w => aggregateWindow(w, cr.key, cr.category)).filter(Number.isFinite));
  return windows.flatMap(w => {
    const results = criteria.map((cr, j) => {
      const value = aggregateWindow(w, cr.key, cr.category);
      const threshold = cr.type === 'Percentile' ? FFPStats.percentile(distributions[j], cr.threshold / 100) : cr.threshold;
      const pass = Number.isFinite(value) && Number.isFinite(threshold) && (cr.op === '>=' ? value >= threshold : cr.op === '<=' ? value <= threshold : cr.op === '>' ? value > threshold : cr.op === '<' ? value < threshold : value === threshold);
      return { value, threshold, pass };
    });
    const matched = logic === 'AND' ? results.every(x => x.pass) : results.some(x => x.pass);
    return matched ? [{ start: w[0].date, end: w.at(-1).date, results }] : [];
  });
}

events = function eventsV3() {
  const c = $('content');
  const row = i => `<div class="criteria-row" data-criterion="${i}"><label><input type="checkbox" class="criterion-on" ${i === 0 ? 'checked' : ''}> Use</label><label>Variable<select class="criterion-key">${metrics(i ? 'Precip' : 'ERC')}</select></label><label>Category<select class="criterion-cat">${opt(['Avg', 'Sum', 'Max', 'Min', 'Daily'], i ? 'Sum' : 'Avg')}</select></label><label>Operator<select class="criterion-op">${opt(['>=', '<=', '>', '<', '='])}</select></label><label>Value type<select class="criterion-type">${opt(['Percentile', 'Value'])}</select></label><label>Threshold<input class="criterion-value" type="number" value="${i ? 0 : 90}"></label></div>`;
  c.innerHTML = panel('Event Locator', `<div class="controls"><label>Period length (days)<input id="eventlength" type="number" min="1" max="30" value="1"></label><label>Combine criteria<select id="eventlogic">${opt(['AND', 'OR'])}</select></label><button id="eventgo">Find events</button><button id="eventexport">Export</button></div>${[0, 1, 2].map(row).join('')}<div id="eventreport"></div>` + notice('Matches consecutive-day windows. Avg, Sum, Max, Min, and Daily (last day) follow the Event Locator job-aid definitions. Percentile thresholds are calculated from comparable windows in the active season.'));
  let matches = [];
  function run() {
    const length = Math.trunc(+val('eventlength'));
    const criteria = [...c.querySelectorAll('.criteria-row')].filter(r => r.querySelector('.criterion-on').checked).map(r => ({ key: r.querySelector('.criterion-key').value, category: r.querySelector('.criterion-cat').value, op: r.querySelector('.criterion-op').value, type: r.querySelector('.criterion-type').value, threshold: +r.querySelector('.criterion-value').value }));
    if (!criteria.length || length < 1 || length > 30 || criteria.some(x => !Number.isFinite(x.threshold) || (x.type === 'Percentile' && (x.threshold < 0 || x.threshold > 100)))) { $('eventreport').innerHTML = notice('Enable at least one valid criterion and use a period length from 1 to 30.'); return; }
    matches = eventLocatorRows(criteria, length, val('eventlogic'));
    $('eventreport').innerHTML = `<p>${matches.length.toLocaleString()} matching periods.</p>` + table(['Start', 'End', ...criteria.map(x => `${x.category} ${x.key}`)], matches.slice(0, 1000).map(m => [m.start, m.end, ...m.results.map(x => `${fmt(x.value)} (${x.pass ? 'match' : 'no'})`)]));
    $('eventexport').onclick = () => download('event_locator.csv', [['start', 'end', ...criteria.map(x => `${x.category}_${x.key}`)], ...matches.map(m => [m.start, m.end, ...m.results.map(x => x.value)])]);
  }
  $('eventgo').onclick = run; run();
};

function hourlyEvents() {
  const c = $('content');
  c.innerHTML = panel('Hourly Event Locator', `<div class="controls"><label>Date near event<input id="hedate" type="date" value="${today}" max="${maxForecastDate}"></label><label>Variable<select id="hevar">${opt(['ERC', 'BI', 'IC', 'SC', 'Temperature', 'RelativeHumidity', 'WindSpeed'])}</select></label><label>Operator<select id="heop">${opt(['>=', '<=', '>', '<'])}</select></label><label>Threshold<input id="hevalue" type="number" value="90"></label><button id="hego">Retrieve and find</button><button id="heexport">Export</button></div><div id="hestatus"></div><div id="hereport"></div>` + notice('FEMS returns a bounded observation window around the selected date. Results are individual station-hour records; forecast records may be included for current dates.'));
  let matches = [];
  $('hego').onclick = async () => {
    $('hestatus').textContent = 'Retrieving hourly NFDRS observations…';
    try {
      const raw = await fetchCsv('hourly', working.ids, working.fuel, val('hedate'));
      const key = val('hevar'), threshold = +val('hevalue'), op = val('heop');
      const aliases = { ERC: ['ERC', 'energyReleaseComponent'], BI: ['BI', 'burningIndex'], IC: ['IC', 'ignitionComponent'], SC: ['SC', 'spreadComponent'], Temperature: ['Temperature(F)', 'Temperature', 'temperature'], RelativeHumidity: ['RelativeHumidity(%)', 'RelativeHumidity', 'relativeHumidity'], WindSpeed: ['WindSpeed(mph)', 'WindSpeed', 'windSpeed'] };
      matches = raw.flatMap(r => { const x = num(fields(r, aliases[key])), pass = Number.isFinite(x) && (op === '>=' ? x >= threshold : op === '<=' ? x <= threshold : op === '>' ? x > threshold : x < threshold); return pass ? [{ ...r, _value: x }] : []; });
      V3.lastHourly = raw;
      const headers = Object.keys(raw[0] || {});
      $('hestatus').textContent = `${matches.length} matches from ${raw.length} source records.`;
      $('hereport').innerHTML = table(['Value', ...headers.slice(0, 8)], matches.slice(0, 500).map(r => [fmt(r._value), ...headers.slice(0, 8).map(k => r[k])]));
      $('heexport').onclick = () => download('hourly_events.csv', [['_matched_value', ...headers], ...matches.map(r => [r._value, ...headers.map(k => r[k])])]);
    } catch (e) { $('hestatus').textContent = e.message; }
  };
}

async function projections() {
  const c = $('content');
  c.innerHTML = panel('Fire danger projections', `<div class="controls"><label>Variable<select id="projmetric">${metrics()}</select></label><button id="projload">Refresh forecast</button></div><div id="projstatus"></div><div id="chart" class="chart"></div><div id="projreport"></div>` + notice('Projection values are FEMS forecast records. V3 does not extrapolate missing forecasts or calculate an independent weather forecast.'));
  async function draw() {
    const status = $('projstatus');
    if (!status) return;
    status.textContent = 'Retrieving current FEMS observation and forecast records…';
    try {
      const ds = working.stations, [n, w] = await Promise.all([fetchCsv('nfdr', working.ids, working.fuel, today), fetchCsv('weather', working.ids, working.fuel, today)]);
      if (!status.isConnected) return;
      const all = joinDaily(aggregate(n, 'nfdr', ds), aggregate(w, 'weather', ds));
      const forecast = all.filter(d => d.date >= today && (d.type === 'F' || d.type === 'Mixed' || d.weatherType === 'F' || d.weatherType === 'Mixed'));
      const key = val('projmetric');
      if (!forecast.length) { status.textContent = 'FEMS returned no forecast-tagged daily records.'; $('chart').innerHTML = ''; $('projreport').innerHTML = ''; return; }
      status.textContent = `${forecast.length} forecast dates through ${forecast.at(-1).date}.`;
      plot('chart', [{ x: forecast.map(d => d.date), y: forecast.map(d => d[key]), mode: 'lines+markers', line: { color: '#fb9055', width: 3 }, name: key }], { xaxis: { title: 'Date' }, yaxis: { title: key } });
      $('projreport').innerHTML = table(['Date', 'Record type', key], forecast.map(d => [d.date, d.type, fmt(d[key])]));
    } catch (e) { if (status.isConnected) status.textContent = e.message; }
  }
  $('projmetric').onchange = draw; $('projload').onclick = draw; draw();
}

function pocketCard() {
  const c = $('content');
  const years = [...new Set(daily.map(d => d.date.slice(0, 4)))].sort().reverse();
  c.innerHTML = panel('PocketCard builder', `<div class="form-grid">
    <label>Fire danger area<input id="pcarea" value="${safe(working.name)}"></label>
    <label>Index/component<select id="pcmetric">${metrics()}</select></label>
    <label>Critical percentile<input id="pcpct" type="number" min="0" max="100" value="90"></label>
    <label>Year to remember 1<select id="pcyear1">${opt(years, years[0])}</select></label>
    <label>Year to remember 2<select id="pcyear2">${opt(['None', ...years], years[1] || 'None')}</select></label>
    <label>Responsible agency<input id="pcagency" placeholder="Agency or unit"></label>
    <label>20-ft wind threshold (mph)<input id="pcwind" type="number" value="20"></label>
    <label>RH threshold (%)<input id="pcrh" type="number" value="15"></label>
    <label>Temperature threshold (°F)<input id="pctemp" type="number" value="90"></label>
    <label class="span2">Past experience and local hazards<textarea id="pcexperience" rows="4" placeholder="Explain notable years, fires, and local wind/fuel patterns."></textarea></label>
    <label class="check span2"><input id="pcstandards" type="checkbox"> Station(s) comply with NWCG weather station standards</label>
    </div><div class="controls"><button id="pcgenerate">Generate card</button><button id="pcprint">Print / save PDF</button></div>` + notice('The builder supplies the original PocketCard content workflow. Local approval, station-standard verification, and qualified fire-danger interpretation remain the responsible agency’s duties.')) + '<div id="pccard"></div>';
  function generate() {
    const k = val('pcmetric'), pct = +val('pcpct'), seasonal = rows(k), threshold = FFPStats.percentile(seasonal.map(d => d[k]), pct / 100);
    const byDay = new Map(); for (const d of seasonal) { const md = d.date.slice(5); if (!byDay.has(md)) byDay.set(md, []); byDay.get(md).push(d[k]); }
    const x = [...byDay.keys()].sort();
    $('pccard').innerHTML = `<article class="pocket-card"><div class="pc-head"><div><div class="eyebrow">FIRE DANGER POCKETCARD</div><h2>${safe(val('pcarea'))}</h2><p>${safe(working.stations.map(s => `${s.name} (${s.id})`).join(' · '))}</p></div><div class="pc-badge">${safe(k)}<small>NFDRS ${safe(working.fuel)}</small></div></div><div id="pcchart" class="chart"></div><div class="pc-facts"><div><strong>${pct}th percentile</strong><span>${fmt(threshold)} ${safe(k)}</span></div><div><strong>Local thresholds</strong><span>Wind ${safe(val('pcwind'))} mph · RH ${safe(val('pcrh'))}% · Temp ${safe(val('pctemp'))}°F</span></div><div><strong>Reference record</strong><span>${working.start}-${working.end} · ${working.begin} to ${working.finish}</span></div></div><h3>Past experience</h3><p>${safe(val('pcexperience') || 'Complete this section before operational distribution.')}</p><footer>${safe(val('pcagency') || 'Responsible agency not entered')} · Developed ${today} · ${$('pcstandards').checked ? 'NWCG station standards affirmed' : 'Station standards not affirmed'}</footer></article>`;
    const traces = [
      { x, y: x.map(d => avg(byDay.get(d))), name: 'Average', line: { color: '#70d4ca', width: 3 } },
      { x, y: x.map(d => Math.max(...byDay.get(d))), name: 'All-time maximum', line: { color: '#fb9055', width: 2 } }
    ];
    for (const y of [val('pcyear1'), val('pcyear2')].filter(y => y !== 'None')) { const a = seasonal.filter(d => d.date.startsWith(y)); traces.push({ x: a.map(d => d.date.slice(5)), y: a.map(d => d[k]), name: y, line: { width: 2 } }); }
    traces.push({ x: [x[0], x.at(-1)], y: [threshold, threshold], name: `${pct}th percentile`, line: { dash: 'dash', color: '#f8c75b' } });
    plot('pcchart', traces, { xaxis: { type: 'category', tickmode: 'array', tickvals: x.filter(d => d.endsWith('-01')) }, yaxis: { title: k } });
  }
  $('pcgenerate').onclick = generate; $('pcprint').onclick = () => print(); generate();
}

function nfdrsCalculator() {
  const c = $('content');
  const inputs = [
    ['wind', '20-ft wind speed (mph)', 5, 0, 99, 1], ['fm1', '1-hour fuel moisture (%)', 2, 1, 65, .1], ['fm10', '10-hour fuel moisture (%)', 2, 1, 65, .1], ['fm100', '100-hour fuel moisture (%)', 20, 1, 65, .1], ['fm1000', '1,000-hour fuel moisture (%)', 25, 1, 65, .1], ['herbFM', 'Herbaceous fuel moisture (%)', 150, 30, 250, 1], ['woodyFM', 'Woody fuel moisture (%)', 100, 50, 200, 1], ['fuelTempF', 'Fuel temperature (°F)', 80, -50, 150, 1], ['gsi', 'GSI', .5, 0, 1, .01], ['maxGSI', 'Maximum GSI', 1, .01, 1, .01], ['greenupThreshold', 'GSI greenup threshold', .5, 0, .99, .01], ['kbdi', 'KBDI', 100, 0, 800, 1], ['scm', 'SC maximum', 30, 1, 1000, 1], ['mxdOverride', 'MXD override (0 = model)', 0, 0, 100, 1]
  ];
  c.innerHTML = panel('NFDRS2016 calculator', `<div class="form-grid"><label>Fuel model<select id="calcmodel">${opt(['V', 'W', 'X', 'Y', 'Z'], working?.fuel || 'Y')}</select></label><label>Slope class<select id="calcslope">${opt([1, 2, 3, 4, 5], 1)}</select></label>${inputs.map(([id, label, value, min, max, step]) => `<label>${label}<input id="calc-${id}" type="number" value="${value}" min="${min}" max="${max}" step="${step}"></label>`).join('')}</div><div class="controls"><button id="calculate" class="primary-inline">Calculate indices</button><button id="modelparams">Show fuel model parameters</button></div><div id="calcresult"></div>` + notice('This calculator ports the public-domain USFS NFDRS4 instantaneous index equations used by the original desktop calculator. It expects fuel moistures as inputs; it does not replace the stateful Nelson/GSI time-series models that derive them from hourly weather.'));
  function run() {
    try {
      const data = { fuelModel: val('calcmodel'), slopeClass: +val('calcslope') };
      for (const [id] of inputs) data[id] = +val(`calc-${id}`);
      data.fuelTempC = (data.fuelTempF - 32) / 1.8;
      const r = NFDRS4Calculator.calculate(data);
      $('calcresult').innerHTML = `<div class="cards calc-cards">${[['SC', r.SC], ['ERC', r.ERC], ['BI', r.BI], ['IC', r.IC]].map(([k, v]) => `<div class="stat"><span class="muted">${k}</span><strong>${fmt(v, 2)}</strong></div>`).join('')}</div><p class="muted">${safe(r.model)} · ${safe(r.description)} · herbaceous cured fraction ${fmt(100 * r.curedFraction, 1)}% · live moisture of extinction ${fmt(r.liveMoistureOfExtinction, 2)}%</p>`;
    } catch (e) { $('calcresult').innerHTML = `<div class="error">${safe(e.message)}</div>`; }
  }
  $('calculate').onclick = run;
  $('modelparams').onclick = () => { const m = NFDRS4Calculator.models[val('calcmodel')]; $('calcresult').innerHTML = table(['Parameter', 'Value'], Object.entries(m).map(([k, v]) => [k, v])); };
  run();
}

function fitWeibull(days) {
  const x = days.filter(d => Number.isFinite(d) && d > 0).slice().sort((a, b) => a - b);
  if (x.length < 3) return null;
  const y = x.map((_, i) => (i + 1) / x.length);
  const score = (a, b) => x.reduce((s, d, i) => { const p = 1 - Math.exp(-Math.pow(b * d, a)); return s + (p - y[i]) ** 2; }, 0);
  let alpha = 5, beta = .01, best = score(alpha, beta);
  for (let la = Math.log(.1); la <= Math.log(50); la += .12) for (let lb = Math.log(.0001); lb <= Math.log(1); lb += .12) { const a = Math.exp(la), b = Math.exp(lb), s = score(a, b); if (s < best) [alpha, beta, best] = [a, b, s]; }
  let stepA = alpha * .25, stepB = beta * .25;
  for (let iter = 0; iter < 80; iter++) { let improved = false; for (const [a, b] of [[alpha + stepA, beta], [Math.max(.001, alpha - stepA), beta], [alpha, beta + stepB], [alpha, Math.max(.00001, beta - stepB)]]) { const s = score(a, b); if (s < best) { [alpha, beta, best] = [a, b, s]; improved = true; } } if (!improved) { stepA *= .55; stepB *= .55; } }
  const mean = y.reduce((s, v) => s + v, 0) / y.length, denom = y.reduce((s, v) => s + (v - mean) ** 2, 0);
  const r2 = Math.max(0, 1 - best / denom);
  const probability = d => 1 - Math.exp(-Math.pow(beta * d, alpha));
  return { alpha, beta, r2, probability, x, y };
}

term = function termV3() {
  const c = $('content');
  c.innerHTML = panel('Term probability analysis', `<div class="controls"><label>Season start<input id="termstart" type="date" value="2000-${working.begin}"></label><label>Variable<select id="termmetric">${metrics('ERC')}</select></label><label>Operator<select id="termop">${opt(['>=', '<='])}</select></label><label>Threshold type<select id="termtype">${opt(['Percentile', 'Value'])}</select></label><label>Threshold<input id="termthreshold" type="number" value="90"></label><label>Consecutive days<input id="termdays" type="number" min="1" max="30" value="1"></label><label>Annual event<select id="termevent">${opt(['First match', 'Last match'])}</select></label><button id="termrun">Fit Weibull curve</button><button id="termexport">Export term file</button></div><div id="termchart" class="chart"></div><div id="termreport"></div>` + notice('V3 identifies candidate dates from explicit event criteria, selects one date per year, and fits the same Weibull CDF form used by the original Term module. Review and document every annual date before operational use.'));
  let result = null, eventsByYear = [];
  function run() {
    const key = val('termmetric'), op = val('termop'), thresholdInput = +val('termthreshold'), n = Math.trunc(+val('termdays'));
    const source = rows(key), threshold = val('termtype') === 'Percentile' ? FFPStats.percentile(source.map(d => d[key]), thresholdInput / 100) : thresholdInput;
    const candidates = [];
    for (let i = 0; i < source.length; i++) { const w = consecutiveWindow(source, i, n); if (w && w.every(d => op === '>=' ? d[key] >= threshold : d[key] <= threshold)) candidates.push(w.at(-1).date); }
    const byYear = new Map(); for (const d of candidates) { const y = d.slice(0, 4); if (!byYear.has(y)) byYear.set(y, []); byYear.get(y).push(d); }
    eventsByYear = [...byYear].map(([y, a]) => [y, val('termevent') === 'First match' ? a[0] : a.at(-1)]).sort();
    const startMD = val('termstart').slice(5), dayOffset = d => { const year = d.slice(0, 4), start = utcD(`${year}-${startMD}`), event = utcD(d); let diff = Math.round((event - start) / 86400000); if (diff < 0) diff += 365; return diff; };
    result = fitWeibull(eventsByYear.map(x => dayOffset(x[1])));
    if (!result) { $('termreport').innerHTML = notice('At least three annual event dates after the chosen start day are required.'); $('termchart').innerHTML = ''; return; }
    const max = Math.min(365, Math.max(...result.x) + 60), curveX = Array.from({ length: max }, (_, i) => i + 1);
    plot('termchart', [{ x: curveX, y: curveX.map(d => 100 * result.probability(d)), name: 'Estimated', line: { color: '#fb9055', width: 3 } }, { x: result.x, y: result.y.map(v => 100 * v), mode: 'markers', name: 'Observed dates', marker: { color: '#70d4ca', size: 9 } }], { xaxis: { title: `Days after ${startMD}` }, yaxis: { title: 'Cumulative probability (%)', range: [0, 100] } });
    const probabilities = [.5, .8, .9, .95, .99].map(p => { let d = 0; while (d < 365 && result.probability(d) < p) d++; return [fmt(100 * p, 0) + '%', d, addDays(`2000-${startMD}`, d).slice(5)]; });
    $('termreport').innerHTML = `<p>Alpha ${fmt(result.alpha, 6)} · Beta ${fmt(result.beta, 6)} · R² ${fmt(result.r2, 4)} · ${eventsByYear.length} annual dates</p>` + table(['Probability', 'Days after start', 'Calendar date'], probabilities) + table(['Year', 'Selected term date'], eventsByYear);
    $('termexport').onclick = () => downloadText('term_file_v3.json', JSON.stringify({ name: working.name, stationIds: working.ids, startDay: startMD, criterion: { key, op, threshold, consecutiveDays: n }, alpha: result.alpha, beta: result.beta, rSquared: result.r2, dates: eventsByYear.map(([year, date]) => ({ year: +year, date, comment: 'Auto-identified; review required' })) }, null, 2), 'application/json');
  }
  $('termrun').onclick = run; run();
};

function exportsView() {
  const c = $('content');
  c.innerHTML = panel('Weather and fire-model exports', `<div class="export-grid">
    <button id="expdaily"><strong>Complete daily CSV</strong><span>All weather and NFDRS variables</span></button>
    <button id="exprerap"><strong>RERAP percentile weather</strong><span>Seasonal percentile table by variable</span></button>
    <button id="expwtr"><strong>FARSITE daily weather (.wtr)</strong><span>Daily precipitation, temperature, and RH</span></button>
    <button id="expwxs"><strong>FlamMap/FARSITE stream (.wxs)</strong><span>Retrieve a selected month of hourly weather</span></button>
  </div><div id="exportoptions" class="controls"><label>Hourly export month<input id="exportmonth" type="month" value="${today.slice(0, 7)}" max="${today.slice(0, 7)}"></label><label>Wind field<select id="exportwind">${opt(['Average', 'Gust'])}</select></label></div><div id="exportstatus"></div>` + notice('Exports use FEMS records for the selected station group. Review simulator documentation, units, elevation requirements, time zones, and missing-value rules before model use.'));
  $('expdaily').onclick = () => download('daily_observations.csv', [['date', 'type', ...variables], ...daily.map(d => [d.date, d.type, ...variables.map(k => d[k])])]);
  $('exprerap').onclick = () => download('rerAP_percentile_weather.csv', [['variable', ...Array.from({ length: 101 }, (_, i) => `p${i}`)], ...variables.map(k => { const a = rows(k).map(d => d[k]); return [k, ...Array.from({ length: 101 }, (_, i) => FFPStats.percentile(a, i / 100))]; })]);
  $('expwtr').onclick = () => { const lines = ['ENGLISH', ...daily.filter(d => FFPStats.inSeason(d.date, working.begin, working.finish)).map(d => { const [, m, day] = d.date.split('-'); return [m, day, Math.round((d.Precip || 0) * 100), 600, 1500, Math.round(d.Tmin ?? -9999), Math.round(d.Tmax ?? -9999), Math.round(d.RHmax ?? -9999), Math.round(d.RHmin ?? -9999), 0].join(' '); })]; downloadText('ffp_v3_weather.wtr', lines.join('\n')); };
  $('expwxs').onclick = async () => {
    $('exportstatus').textContent = 'Retrieving hourly weather for the selected month…';
    try {
      const raw = await fetchCsv('wind', working.ids, working.fuel, val('exportmonth') + '-01');
      const lines = ['RAWS_ELEVATION: 0', `RAWS_WINDS: ${val('exportwind') === 'Gust' ? 'Gust' : 'Ave'}`, 'RAWS_UNITS: English', '', 'Year  Mth  Day   Time    Temp     RH    HrlyPcp   WindSpd  WindDir CloudCov'];
      for (const r of raw) {
        const stamp = String(fields(r, ['Date', 'ObservationTime', 'observationTime']) || ''), d = isoDate(stamp); if (!d) continue;
        const timeMatch = stamp.match(/T?(\d\d):?(\d\d)/), time = timeMatch ? `${timeMatch[1]}${timeMatch[2]}` : '0000';
        const temp = num(fields(r, ['Temperature(F)', 'Temperature'])), rh = num(fields(r, ['RelativeHumidity(%)', 'RelativeHumidity'])), pcp = num(fields(r, ['Precipitation(in)', 'Precipitation']));
        const speed = val('exportwind') === 'Gust' ? num(fields(r, ['GustSpeed(mph)', 'GustSpeed'])) : num(fields(r, ['WindSpeed(mph)', 'WindSpeed']));
        const dir = val('exportwind') === 'Gust' ? num(fields(r, ['GustAzimuth(degrees)', 'GustDirection'])) : num(fields(r, ['WindAzimuth(degrees)', 'WindDirection']));
        const [y, m, day] = d.split('-'); lines.push(`${y}   ${+m}   ${+day}   ${time}    ${Math.round(temp ?? -9999)}   ${Math.round(rh ?? -9999)}   ${(pcp ?? 0).toFixed(2)}   ${Math.round(speed ?? -9999)}   ${Math.round(dir ?? -9999)}   -9999`);
      }
      downloadText('ffp_v3_hourly.wxs', lines.join('\n')); $('exportstatus').textContent = `Exported ${Math.max(0, lines.length - 5)} hourly rows.`;
    } catch (e) { $('exportstatus').textContent = e.message; }
  };
}

function reportOptions() {
  const s = V3.settings;
  $('content').innerHTML = panel('Graph and report options', `<div class="form-grid"><label>Accent color<input id="optaccent" type="color" value="${safe(s.accent || '#fb9055')}"></label><label>Chart height (px)<input id="optheight" type="number" min="250" max="800" value="${s.chartHeight || 350}"></label><label class="check"><input id="opttables" type="checkbox" ${s.compactTables ? 'checked' : ''}> Compact tables</label></div><div class="controls"><button id="optsave">Apply options</button><button id="print">Print current workspace</button></div>` + notice('Plotly toolbars on each graph provide image export, zoom, pan, and autoscale. Browser print can save the current report or PocketCard as PDF.'));
  $('optsave').onclick = () => { V3.settings = { accent: val('optaccent'), chartHeight: +val('optheight'), compactTables: $('opttables').checked }; localStorage.setItem('ffp-v3-settings', JSON.stringify(V3.settings)); applyV3Settings(); };
  $('print').onclick = () => print();
}

function analysisOptions() {
  const s = V3.settings;
  $('content').innerHTML = panel('Analysis defaults', `<div class="form-grid"><label>Large fire threshold (acres)<input id="deflarge" type="number" min="0" value="${s.largeFire ?? 100}"></label><label>Multiple-fire day count<input id="defmultiple" type="number" min="1" value="${s.multipleFires ?? 3}"></label><label>Climatology lower percentile<input id="deflow" type="number" min="0" max="100" value="${s.lowerPercentile ?? 90}"></label><label>Climatology upper percentile<input id="defhigh" type="number" min="0" max="100" value="${s.upperPercentile ?? 97}"></label></div><button id="defsave">Save defaults</button>` + notice('These values are starting defaults, not agency-approved fire-business thresholds. Fire-business thresholds require local fire-occurrence review and documented decisions.'));
  $('defsave').onclick = () => { Object.assign(V3.settings, { largeFire: +val('deflarge'), multipleFires: +val('defmultiple'), lowerPercentile: +val('deflow'), upperPercentile: +val('defhigh') }); localStorage.setItem('ffp-v3-settings', JSON.stringify(V3.settings)); };
}

function savedBatches() {
  const jobs = JSON.parse(localStorage.getItem('ffp-v3-batches') || '[]');
  $('content').innerHTML = panel('Saved browser batches', `<div class="controls"><label>Batch name<input id="batchname" value="${safe(working?.name || 'New batch')}"></label><button id="batchsave" ${working ? '' : 'disabled'}>Save current setup</button><button id="batchexport">Export list</button></div><div id="batchlist">${jobs.length ? table(['Name', 'Stations', 'Years', 'Season', 'Fuel model', 'Saved'], jobs.map(j => [j.name, j.config.ids.join(', '), `${j.config.start}-${j.config.end}`, `${j.config.begin} to ${j.config.finish}`, j.config.fuel, j.saved])) : notice('No batches saved in this browser profile.')}</div>` + notice('Saved batches preserve configurations locally. Load a saved working-set JSON to retrieve fresh FEMS data; V3 does not run unattended scheduled jobs.'));
  $('batchsave').onclick = () => { jobs.push({ name: val('batchname').trim() || working.name, config: { ...working, stations: undefined }, saved: new Date().toISOString() }); localStorage.setItem('ffp-v3-batches', JSON.stringify(jobs)); savedBatches(); };
  $('batchexport').onclick = () => downloadText('ffp_v3_batches.json', JSON.stringify(jobs, null, 2), 'application/json');
}

function applyV3Settings() {
  const s = V3.settings;
  if (s.accent) document.documentElement.style.setProperty('--accent', s.accent);
  if (s.chartHeight) document.documentElement.style.setProperty('--chart-height', `${s.chartHeight}px`);
  document.body.classList.toggle('compact-tables', !!s.compactTables);
}

unsupported = function parityView() {
  $('content').innerHTML = panel('V3 functionality and validation status', table(['FireFamilyPlus function', 'V3 status', 'Scientific note'], [
    ['Station/SIG selection', 'Implemented', 'Map + catalog; weighted complete-day SIG'],
    ['Climatology, breakpoints, daily listings', 'Implemented', 'Source percentile convention; browser reports differ visually'],
    ['Event Locator', 'Implemented', 'Up to 3 criteria, multi-day categories, AND/OR'],
    ['Hourly listings, winds, hourly locator', 'Implemented', 'On-demand bounded FEMS retrieval'],
    ['NFDRS2016 calculator', 'Implemented', 'USFS NFDRS4 instantaneous index equations'],
    ['Fire danger projections', 'Implemented', 'Displays FEMS forecast records only'],
    ['PocketCard', 'Implemented', 'Printable builder; local approval remains required'],
    ['Term files', 'Implemented', 'Event-derived dates + Weibull CDF; annual dates require review'],
    ['Fire associations/summary/analysis', 'Implemented with different source', 'FPA FOD circular buffer, not legacy agency database'],
    ['FARSITE/FlamMap/RERAP exports', 'Implemented', 'Review time zone, elevation, units, and target-model requirements'],
    ['Interactive/saved batches', 'Implemented locally', 'No unattended scheduler'],
    ['User variables', 'Implemented for session formulas', 'No legacy Access persistence'],
    ['SOW/WetFlag, snow flags, custom initialization', 'Not independently editable', 'FEMS-calculated outputs are used'],
    ['Legacy imports and Access database maintenance', 'Intentionally replaced', 'Automatic FEMS/FPA workflow; no manual CSV required']
  ])) + panel('Validation boundary', notice('V3 is materially closer to FireFamilyPlus, but it is not yet a certified drop-in scientific replacement. Live FEMS/FPA connectivity, full desktop numerical equivalence, and every report/export edge case must be validated with controlled shared datasets before operational reliance. The original source, installer, and job aids remain bundled under original/.'));
};

applyV3Settings();
