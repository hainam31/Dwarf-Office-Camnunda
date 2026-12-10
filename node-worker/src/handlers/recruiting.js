
const fs = require('node:fs');
const path = require('node:path');
const { sendMail } = require('../mail');

const val = (task, name) => task.variables.get(name);

const str = (value) =>
    value === null || value === undefined ? '' : String(value);

const applicantName = (task) =>
    `${str(val(task, 'vorname'))} ${str(val(task, 'nachname'))}`.trim();

const applicantEmail = (task) =>
    val(task, 'emailBewerber') || val(task, 'email');

function isMockMode() {
  return String(process.env.MAIL_MODE || 'smtp').trim().toLowerCase() === 'mock';
}

// Zentraler E-Mail-Versand: Simulation oder echter SMTP-Versand
async function deliverMail({ to, subject, text, attachments = [] }) {
  if (isMockMode()) {
    const id = `mock-${Date.now()}`;

    console.log('\n========== MOCK EMAIL ==========');
    console.log(`An: ${to || '(kein Empfänger konfiguriert)'}`);
    console.log(`Betreff: ${subject}`);
    console.log('\nNachricht:\n');
    console.log(text);

    if (attachments.length > 0) {
      console.log('\nAnhänge (nur Simulation):');

      for (const attachment of attachments) {
        const exists = attachment.path && fs.existsSync(attachment.path);

        console.log(
            `- ${attachment.filename}: ${
                exists ? 'Datei vorhanden, nicht versendet' : 'Datei nicht vorhanden'
            }`
        );
      }
    }

    console.log('========== MOCK ENDE ===========\n');

    return id;
  }

  return sendMail({ to, subject, text, attachments });
}

function getNumber(value, variableName) {
  const number = Number(value);

  if (value === null || value === undefined || value === '') {
    throw new Error(`Prozessvariable "${variableName}" fehlt.`);
  }

  if (!Number.isInteger(number) || number < 0) {
    throw new Error(
        `Prozessvariable "${variableName}" muss eine nicht-negative ganze Zahl sein.`
    );
  }

  return number;
}

async function sendAgencyRequest({ task }) {
  const to = process.env.PARTNERAGENTUR_EMAIL;
  const subject = 'Personalbedarf – Dwarf Office GmbH';

  const body = [
    'Guten Tag,',
    '',
    'wir melden folgenden Personalbedarf:',
    `Abteilung: ${str(val(task, 'abteilung'))}`,
    `Stellenbezeichnung: ${str(val(task, 'stellenbezeichnung'))}`,
    `Art des Personalbedarfs: ${str(val(task, 'artDesPersonalbedarfs'))}`,
    `Anzahl: ${str(val(task, 'anzahlDerBenotigtenMitarbeiter'))}`,
    `Einsatzbeginn: ${str(val(task, 'gewunschterEinsatzbeginn'))}`,
    `Einsatzende: ${str(val(task, 'gewunschtesEinsatzende'))}`,
    `Arbeitszeitmodell: ${str(val(task, 'arbeitszeitmodell'))}`,
    `Ansprechpartner: ${str(val(task, 'ansprechpartner'))}`,
    `Kontakt: ${str(val(task, 'email'))} / ${str(val(task, 'telefonnummer'))}`,
    '',
    'Mit freundlichen Grüßen',
    'Dwarf Office GmbH'
  ].join('\n');

  const id = await deliverMail({ to, subject, text: body });

  return {
    personalbedarfMailMessageId: id
  };
}

async function sendInterviewInvitation({ task }) {
  const name = applicantName(task);
  const email = applicantEmail(task);
  const date = val(task, 'gespraechstermin');

  if (!email || String(email).trim() === '') {
    throw new Error('E-Mail-Adresse des Bewerbers fehlt.');
  }

  if (!date || String(date).trim() === '') {
    throw new Error(
        'Prozessvariable "gespraechstermin" fehlt. Vor dem Senden muss ein Gesprächstermin gesetzt werden.'
    );
  }

  const text = [
    `Hallo ${name || 'Bewerberin/Bewerber'},`,
    '',
    'wir möchten Sie gerne zu einem Bewerbungsgespräch einladen.',
    `Vorgeschlagener Gesprächstermin: ${str(date)}`,
    '',
    'Bitte bestätigen Sie den Termin.',
    '',
    'Mit freundlichen Grüßen',
    'Recruiting-Team',
    'Dwarf Office GmbH'
  ].join('\n');

  const id = await deliverMail({
    to: email,
    subject: 'Einladung zum Bewerbungsgespräch',
    text
  });

  return {
    invitationMailMessageId: id
  };
}

async function sendRejection({ task }) {
  const email = applicantEmail(task);

  if (!email || String(email).trim() === '') {
    throw new Error('E-Mail-Adresse des Bewerbers fehlt.');
  }

  const text = [
    `Hallo ${applicantName(task) || 'Bewerberin/Bewerber'},`,
    '',
    'vielen Dank für Ihr Interesse an der Dwarf Office GmbH und die Zeit, die Sie in Ihre Bewerbung investiert haben.',
    'Leider können wir Ihnen diesmal keine positive Rückmeldung geben.',
    '',
    'Wir wünschen Ihnen für Ihre berufliche Zukunft alles Gute.',
    '',
    'Mit freundlichen Grüßen',
    'Ihr Recruiting-Team',
    'Dwarf Office GmbH'
  ].join('\n');

  const id = await deliverMail({
    to: email,
    subject: 'Rückmeldung zu Ihrer Bewerbung',
    text
  });

  return {
    rejectionMailMessageId: id
  };
}

async function sendContract({ task }) {
  const pdfPath = process.env.CONTRACT_PDF_PATH;
  const email = applicantEmail(task);

  if (!email || String(email).trim() === '') {
    throw new Error(
        'Vertrag nicht versendet: E-Mail-Adresse des Bewerbers fehlt.'
    );
  }

  // Im SMTP-Modus ist eine echte Vertrags-PDF erforderlich.
  // Im Mock-Modus wird der Vertragsversand nur simuliert.
  if (!isMockMode() && (!pdfPath || !fs.existsSync(pdfPath))) {
    throw new Error(
        'Vertrag nicht versendet: CONTRACT_PDF_PATH fehlt oder die PDF-Datei existiert nicht.'
    );
  }

  const benoetigteMitarbeiter = getNumber(
      val(task, 'anzahlDerBenotigtenMitarbeiter'),
      'anzahlDerBenotigtenMitarbeiter'
  );

  if (benoetigteMitarbeiter < 1) {
    throw new Error(
        'Die benötigte Mitarbeiterzahl muss mindestens 1 betragen.'
    );
  }

  const bisherEingestelltRaw = val(
      task,
      'anzahlEingestellterMitarbeiter'
  );

  const bisherEingestellt =
      bisherEingestelltRaw === null || bisherEingestelltRaw === undefined
          ? 0
          : getNumber(
              bisherEingestelltRaw,
              'anzahlEingestellterMitarbeiter'
          );

  const text = [
    `Hallo ${applicantName(task) || 'Bewerberin/Bewerber'},`,
    '',
    'anbei erhalten Sie die Vertragsunterlagen der Dwarf Office GmbH.',
    'Bitte prüfen Sie die Unterlagen und melden Sie sich bei Rückfragen.',
    '',
    'Mit freundlichen Grüßen',
    'Personalabteilung',
    'Dwarf Office GmbH'
  ].join('\n');

  const attachments =
      pdfPath && fs.existsSync(pdfPath)
          ? [{
            filename: path.basename(pdfPath),
            path: pdfPath
          }]
          : [];

  const id = await deliverMail({
    to: email,
    subject: 'Ihr Arbeitsvertrag – Dwarf Office GmbH',
    text,
    attachments
  });

  // Mitarbeiterzähler nach erfolgreicher Zustellung bzw. Simulation erhöhen.
  const neueAnzahlEingestellt = bisherEingestellt + 1;

  console.log(
      `[RECRUITING] Mitarbeiter eingestellt: ${neueAnzahlEingestellt}/${benoetigteMitarbeiter}`
  );

  return {
    contractMailMessageId: id,
    anzahlEingestellterMitarbeiter: neueAnzahlEingestellt
  };
}

async function sendApproval({ task }) {
  const to = process.env.HR_EMAIL;

  const text = [
    'Eine Personalbestätigung ist im Recruiting-Prozess eingegangen.',
    '',
    `Name: ${applicantName(task)}`,
    `Stelle: ${str(val(task, 'stellenbezeichnung'))}`,
    `Startdatum: ${str(
        val(task, 'startdatum') || val(task, 'gewunschterEinsatzbeginn')
    )}`,
    '',
    'Dwarf Office Recruiting Worker'
  ].join('\n');

  const id = await deliverMail({
    to,
    subject: 'Personalbestätigung – Recruiting',
    text
  });

  return {
    approvalMailMessageId: id
  };
}

async function prepareApplicantData({ task }) {
  const required = ['vorname', 'nachname'];

  const missing = required.filter((name) => {
    const value = val(task, name);

    return (
        value === null ||
        value === undefined ||
        String(value).trim() === ''
    );
  });

  if (missing.length) {
    throw new Error(
        `Bewerbungsdaten unvollständig. Fehlend: ${missing.join(', ')}`
    );
  }

  const normalized = {
    bewerberName: applicantName(task),
    bewerberEmail: str(applicantEmail(task)).trim().toLowerCase(),
    bewerbungAufStelleNormalisiert: str(
        val(task, 'bewerbungAufStelle')
    ).trim(),
    bewerbungsdatenGeprueft: true
  };

  return normalized;
}

module.exports = {
  sendForm: sendAgencyRequest,
  sendInvitation: sendInterviewInvitation,
  sendEmail: sendRejection,
  sendContract,
  sendApproval,
  bewerbungenAuslesen: prepareApplicantData
};
