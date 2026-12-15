const { Variables } = require('camunda-external-task-client-js');

function getSlackBotToken() {
    const token = process.env.SLACK_BOT_TOKEN;
    if (!token) {
        throw new Error('SLACK_BOT_TOKEN fehlt in der .env-Datei!');
    }
    return token;
}

// 1. Wetter / Transportfähigkeit prüfen
async function weatherWarningCheck({ task }) {
    const einsatzort = task.variables.get('einsatzort') || 'Berlin';
    const liefertermin = task.variables.get('liefertermin') || '';

    console.log(
        `[weatherWarningCheck] Prüfe Transportfähigkeit für Ort="${einsatzort}", Termin="${liefertermin}"`
    );

    // Platzhalter: Bei Bedarf echte Wetter-API per fetch() anbinden
    const unwetterWarnung = false;

    const vars = new Variables();
    vars.set('unwetterWarnung', unwetterWarnung);
    return vars;
}

// 2. Slack: Verfügbarkeit der Techniker prüfen
async function slackCheckTechnicians() {
    const slackBotToken = getSlackBotToken();

    const response = await fetch('https://slack.com/api/users.list', {
        method: 'GET',
        headers: {
            Authorization: `Bearer ${slackBotToken}`
        }
    });

    if (!response.ok) {
        throw new Error(`HTTP-Fehler bei Slack users.list: ${response.status}`);
    }

    const data = await response.json();
    if (!data.ok) {
        throw new Error(`Slack API Fehler (users.list): ${data.error}`);
    }

    const verfuegbareTechniker = (data.members || [])
        .filter((member) => !member.deleted && !member.is_bot && member.id !== 'USLACKBOT')
        .filter((member) => {
            const statusText = (member.profile?.status_text || '').toLowerCase();
            return (
                !statusText.includes('urlaub') &&
                !statusText.includes('krank') &&
                !statusText.includes('abwesend')
            );
        })
        .map((member) => ({
            slackUserId: member.id,
            name: member.profile?.display_name || member.real_name || member.name,
            statusText: member.profile?.status_text || ''
        }));

    console.log(
        `[slackCheckTechnicians] ${verfuegbareTechniker.length} verfügbare Nutzer gefunden:`,
        verfuegbareTechniker
    );

    const vars = new Variables();
    vars.set('verfuegbareTechniker', JSON.stringify(verfuegbareTechniker));
    vars.set('technikerVerfuegbar', verfuegbareTechniker.length > 0);
    vars.set(
        'technikerName',
        verfuegbareTechniker.length > 0 ? verfuegbareTechniker[0].name : ''
    );
    if (verfuegbareTechniker.length > 0) {
        vars.set('technikerSlackId', verfuegbareTechniker[0].slackUserId);
    }
    return vars;
}

// 3. Slack: Techniker benachrichtigen
async function slackNotifyTechnician({ task }) {
    const slackBotToken = getSlackBotToken();

    let technikerSlackId =
        task.variables.get('technikerSlackId') ||
        task.variables.get('technikerId') ||
        task.variables.get('slackUserId');

    const ausgewaehlterTechnikerRaw = task.variables.get('ausgewaehlterTechniker');
    if (!technikerSlackId && ausgewaehlterTechnikerRaw) {
        const parsed =
            typeof ausgewaehlterTechnikerRaw === 'string'
                ? JSON.parse(ausgewaehlterTechnikerRaw)
                : ausgewaehlterTechnikerRaw;
        technikerSlackId = parsed?.slackUserId || parsed?.id || parsed?.user_id;
    }

    const einsatzort = task.variables.get('einsatzort') || 'Nicht angegeben';
    const stoerung = task.variables.get('stoerung') || 'Technischer Defekt';

    if (!technikerSlackId) {
        throw new Error(
            'Keine Slack-User-ID gefunden (erwartet wird "technikerSlackId" oder "ausgewaehlterTechniker.slackUserId").'
        );
    }

    const text = [
        '🛠️ *Neuer Vor-Ort-Technikereinsatz*',
        `*Einsatzort:* ${einsatzort}`,
        `*Störung:* ${stoerung}`,
        'Bitte den Einsatz übernehmen.'
    ].join('\n');

    const response = await fetch('https://slack.com/api/chat.postMessage', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${slackBotToken}`,
            'Content-Type': 'application/json; charset=utf-8'
        },
        body: JSON.stringify({
            channel: technikerSlackId,
            text
        })
    });

    if (!response.ok) {
        throw new Error(`HTTP-Fehler bei Slack chat.postMessage: ${response.status}`);
    }

    const data = await response.json();
    if (!data.ok) {
        throw new Error(`Slack API Fehler (chat.postMessage): ${data.error}`);
    }

    console.log(`[slackNotifyTechnician] Nachricht an ${technikerSlackId} gesendet.`);

    const vars = new Variables();
    vars.set('slackBenachrichtigt', true);
    return vars;
}

module.exports = {
    weatherWarningCheck,
    slackCheckTechnicians,
    slackNotifyTechnician,
    'weather-warning-check': weatherWarningCheck,
    'slack-check-technicians': slackCheckTechnicians,
    'slack-notify-technician': slackNotifyTechnician
};