// Das vorhandene Auftrags-BPMN hat das Topic "belegungsplan-eintragen".
// Ohne eine konkrete RPA-/Belegungsplan-Schnittstelle wird hier NICHT erfolgreich abgeschlossen.
async function writeOccupancyPlan() {
  throw new Error('Topic belegungsplan-eintragen ist erkannt, aber noch nicht integriert. Bitte RPA-/Belegungsplan-API anbinden, bevor diese Aufgabe produktiv verwendet wird.');
}
module.exports = { 'belegungsplan-eintragen': writeOccupancyPlan };
