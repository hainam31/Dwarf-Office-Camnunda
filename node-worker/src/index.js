require('dotenv').config();
const { Client, logger } = require('camunda-external-task-client-js');
const recruiting = require('./handlers/recruiting');
const order = require('./handlers/order');
const service = require('./handlers/service');

const baseUrl = process.env.CAMUNDA_BASE_URL || 'http://localhost:8080/engine-rest';
const lockDuration = Number(process.env.CAMUNDA_LOCK_DURATION_MS || 60000);
const timeout = Number(process.env.CAMUNDA_ASYNC_RESPONSE_TIMEOUT_MS || 20000);
const handlers = { ...recruiting, ...order, ...service };

const client = new Client({
  baseUrl,
  workerId: process.env.CAMUNDA_WORKER_ID || 'dwarf-office-node-worker',
  maxTasks: 10,
  use: logger,
  asyncResponseTimeout: timeout
});

for (const [topic, handler] of Object.entries(handlers)) {
  client.subscribe(topic, { lockDuration }, async ({ task, taskService }) => {
    console.log(`[TASK] topic=${topic} taskId=${task.id} processInstanceId=${task.processInstanceId}`);
    try {
      const outputVariables = await handler({ task });
      await taskService.complete(task, outputVariables || {});
      console.log(`[OK] topic=${topic} taskId=${task.id} abgeschlossen`);
    } catch (error) {
      console.error(`[FEHLER] topic=${topic}:`, error.message);
      const retries = Number(task.retries ?? 3);
      await taskService.handleFailure(task, {
        errorMessage: String(error.message || 'Unbekannter Worker-Fehler').slice(0, 500),
        errorDetails: error.stack || String(error),
        retries: Math.max(0, retries - 1),
        retryTimeout: 60000
      });
    }
  });
  console.log(`[SUBSCRIBE] ${topic}`);
}

console.log(`Dwarf Office Node Worker läuft. Camunda REST: ${baseUrl}`);
console.log(`Abonniert: ${Object.keys(handlers).join(', ')}`);
console.log('Hinweis: SMTP und Vertrag-PDF müssen in .env konfiguriert sein, bevor echte E-Mails versendet werden.');

process.on('SIGINT', () => { console.log('Worker wird beendet…'); process.exit(0); });