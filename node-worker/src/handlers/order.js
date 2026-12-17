const { Variables } = require('camunda-external-task-client-js');

// Kartendienst (OpenStreetMap): Einsatzort prüfen und Entfernung zum Depot berechnen
// Topic im BPMN: kartendienst-pruefen

const NOMINATIM_URL = process.env.NOMINATIM_URL || 'https://nominatim.openstreetmap.org';
const OSRM_URL = process.env.OSRM_URL || 'https://router.project-osrm.org';
const USER_AGENT = process.env.OSM_USER_AGENT || 'DwarfOffice-Workflowprojekt-HTW-Gruppe8';
const DEPOT_LAT = process.env.DEPOT_LAT || '52.5219';
const DEPOT_LON = process.env.DEPOT_LON || '13.4132';

async function holeJson(url) {
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!response.ok) {
    throw new Error(`Kartendienst antwortet mit Status ${response.status}`);
  }
  return response.json();
}

async function kartendienstPruefen({ task }) {
  const einsatzort = task.variables.get('einsatzort');

  // 1. Adresse suchen (Nominatim)
  const suchUrl = `${NOMINATIM_URL}/search?format=json&addressdetails=1&limit=1&countrycodes=de&q=`
      + encodeURIComponent(einsatzort);
  const treffer = await holeJson(suchUrl);

  let inBerlin = false;
  let distanzKm = 0;

  if (treffer.length > 0) {
    const ort = treffer[0];
    const a = ort.address || {};
    inBerlin = a['ISO3166-2-lvl4'] === 'DE-BE' || a.state === 'Berlin' || a.city === 'Berlin';

    // 2. Fahrstrecke vom Depot berechnen (OSRM), nur wenn der Ort in Berlin liegt
    if (inBerlin) {
      const routeUrl = `${OSRM_URL}/route/v1/driving/${DEPOT_LON},${DEPOT_LAT};${ort.lon},${ort.lat}?overview=false`;
      const route = await holeJson(routeUrl);
      distanzKm = Math.round(route.routes[0].distance / 1000);
    }
  }

  console.log(`[kartendienstPruefen] "${einsatzort}": inBerlin=${inBerlin}, distanzKm=${distanzKm}`);

  const vars = new Variables();
  vars.set('inBerlin', inBerlin);
  vars.setTyped('distanzKm', { type: 'Integer', value: distanzKm, valueInfo: {} });
  return vars;
}

// Hinweis: "belegungsplan-eintragen" wird hier bewusst NICHT abonniert.
// Diesen Schritt übernimmt später der RPA-Bot, bis dahin per curl abschließen.

module.exports = { 'kartendienst-pruefen': kartendienstPruefen };