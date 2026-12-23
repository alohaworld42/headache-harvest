import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useApp } from '@/store/app-store';

export type LegalKind = 'privacy' | 'terms' | 'imprint';

const operator = {
  name: import.meta.env.VITE_LEGAL_NAME ?? '[Betreiber:in eintragen]',
  address: import.meta.env.VITE_LEGAL_ADDRESS ?? '[Anschrift eintragen]',
  email: import.meta.env.VITE_LEGAL_EMAIL ?? '[E-Mail eintragen]',
  vatId: import.meta.env.VITE_LEGAL_VAT_ID ?? '',
};

/**
 * A German imprint with placeholder operator details is not merely incomplete,
 * it is a legal risk — and the placeholders are quiet enough to ship unnoticed.
 * Better to say so on the page than to find out by post.
 */
const operatorMissing = !(
  import.meta.env.VITE_LEGAL_NAME &&
  import.meta.env.VITE_LEGAL_ADDRESS &&
  import.meta.env.VITE_LEGAL_EMAIL
);

interface Block {
  heading: string;
  paragraphs: string[];
}

const CONTENT: Record<LegalKind, Record<'de' | 'en', { title: string; blocks: Block[] }>> = {
  privacy: {
    de: {
      title: 'Datenschutzerklärung',
      blocks: [
        {
          heading: 'Kurzfassung',
          paragraphs: [
            'Deine Schmerz-Einträge werden ausschließlich lokal im Speicher deines Browsers (localStorage) abgelegt. Sie werden nicht an einen Server übertragen, nicht ausgewertet und nicht weitergegeben. Es gibt kein Nutzerkonto.',
          ],
        },
        {
          heading: 'Verantwortliche Stelle',
          paragraphs: [`${operator.name}, ${operator.address}, ${operator.email}`],
        },
        {
          heading: 'Gesundheitsdaten',
          paragraphs: [
            'Angaben zu Schmerzen, Medikamenten und Symptomen sind Gesundheitsdaten im Sinne von Art. 9 DSGVO. Da sie das Endgerät nicht verlassen, findet keine Verarbeitung durch uns statt. Beim Löschen der Browserdaten oder beim Wechsel des Geräts gehen die Einträge verloren – nutze dafür die Backup-Funktion.',
          ],
        },
        {
          heading: 'Hosting und Server-Logs',
          paragraphs: [
            'Die Anwendung wird über Vercel Inc. ausgeliefert. Beim Abruf der Seite verarbeitet der Hoster technisch notwendige Verbindungsdaten (IP-Adresse, Zeitpunkt, angeforderte Ressource, User-Agent) auf Grundlage von Art. 6 Abs. 1 lit. f DSGVO zur sicheren Bereitstellung des Dienstes.',
          ],
        },
        {
          heading: 'Spenden',
          paragraphs: [
            'Die App ist vollständig kostenlos. Wer die Entwicklung unterstützen möchte, kann freiwillig über Ko-fi spenden. Der Spenden-Button verlinkt lediglich auf die externe Seite von Ko-fi Inc.; wir verarbeiten dabei keine Daten, da die App selbst keine Zahlungs- oder Spenderdaten erhält oder weitergibt. Es gilt die Datenschutzerklärung von Ko-fi.',
          ],
        },
        {
          heading: 'Cookies und Tracking',
          paragraphs: [
            'Die App setzt keine Marketing- oder Analyse-Cookies und bindet keine Tracker ein. Der lokale Speicher wird ausschließlich für deine Einträge und Einstellungen genutzt.',
          ],
        },
        {
          heading: 'Deine Rechte',
          paragraphs: [
            'Dir stehen die Rechte auf Auskunft, Berichtigung, Löschung, Einschränkung, Datenübertragbarkeit und Widerspruch zu, ebenso das Recht auf Beschwerde bei einer Aufsichtsbehörde. Da wir keine personenbezogenen Einträge speichern, kannst du Löschung und Export jederzeit selbst in den Einstellungen ausführen.',
          ],
        },
      ],
    },
    en: {
      title: 'Privacy policy',
      blocks: [
        {
          heading: 'In short',
          paragraphs: [
            'Your pain entries are stored exclusively in your browser’s local storage. They are never uploaded, analysed or shared. There is no user account.',
          ],
        },
        {
          heading: 'Controller',
          paragraphs: [`${operator.name}, ${operator.address}, ${operator.email}`],
        },
        {
          heading: 'Health data',
          paragraphs: [
            'Information about pain, medication and symptoms is health data under Art. 9 GDPR. Because it never leaves your device, we do not process it. Clearing browser data or switching devices will remove your entries – use the backup function for that.',
          ],
        },
        {
          heading: 'Hosting and server logs',
          paragraphs: [
            'The app is delivered via Vercel Inc. When you load the page, the host processes technically necessary connection data (IP address, timestamp, requested resource, user agent) under Art. 6(1)(f) GDPR to provide the service securely.',
          ],
        },
        {
          heading: 'Donations',
          paragraphs: [
            'The app is entirely free. Anyone who wants to support its development can donate voluntarily via Ko-fi. The donate button only links to Ko-fi Inc.\u2019s external site; we process no data in doing so, since the app itself never receives or forwards any payment or donor data. Ko-fi\u2019s own privacy policy applies there.',
          ],
        },
        {
          heading: 'Cookies and tracking',
          paragraphs: [
            'The app sets no marketing or analytics cookies and embeds no trackers. Local storage is used solely for your entries and settings.',
          ],
        },
        {
          heading: 'Your rights',
          paragraphs: [
            'You have the right to access, rectification, erasure, restriction, data portability and objection, as well as the right to lodge a complaint with a supervisory authority. Since we store no personal entries, you can export or delete everything yourself in the settings.',
          ],
        },
      ],
    },
  },
  terms: {
    de: {
      title: 'Nutzungsbedingungen',
      blocks: [
        {
          heading: '1. Leistungsumfang',
          paragraphs: [
            'Die App stellt ein digitales Schmerz-Tagebuch bereit – Kalender, Auswertungen, Arztbericht und Exportfunktionen eingeschlossen. Die Nutzung ist vollständig kostenlos. Es wird kein Kaufvertrag geschlossen, es gibt keine Preise, keine Lizenzschlüssel und kein Nutzerkonto.',
          ],
        },
        {
          heading: '2. Spenden',
          paragraphs: [
            'Die App finanziert sich ausschließlich über freiwillige Spenden via Ko-fi. Eine Spende ist keine Gegenleistung für eine Funktion der App und begründet keinen Vertrag mit uns; sie läuft vollständig über Ko-fi als eigenständigen Anbieter, dessen eigene Bedingungen gelten.',
          ],
        },
        {
          heading: '3. Keine medizinische Beratung',
          paragraphs: [
            'Die App dient der Selbstdokumentation. Sie stellt keine Diagnose, gibt keine Therapieempfehlung und ersetzt keine ärztliche Behandlung. Hinweise wie die Warnung vor Medikamenten-Übergebrauch sind allgemeine Informationen und kein medizinischer Rat.',
          ],
        },
        {
          heading: '4. Verfügbarkeit und Haftung',
          paragraphs: [
            'Die App wird mit Sorgfalt bereitgestellt, eine ununterbrochene Verfügbarkeit wird nicht geschuldet. Die Haftung ist auf Vorsatz und grobe Fahrlässigkeit beschränkt; bei Verletzung wesentlicher Pflichten haften wir auch bei einfacher Fahrlässigkeit, begrenzt auf den vertragstypischen, vorhersehbaren Schaden. Für den Verlust lokal gespeicherter Daten wird nicht gehaftet – erstelle regelmäßig Backups.',
          ],
        },
        {
          heading: '5. Schlussbestimmungen',
          paragraphs: [
            'Es gilt österreichisches Recht. Ist eine Bestimmung unwirksam, bleiben die übrigen Bestimmungen wirksam.',
          ],
        },
      ],
    },
    en: {
      title: 'Terms of use',
      blocks: [
        {
          heading: '1. Scope of service',
          paragraphs: [
            'The app provides a digital pain diary – calendar, analysis, doctor report and export included. It is entirely free to use. No purchase contract is concluded, there are no prices, no licence keys and no user account.',
          ],
        },
        {
          heading: '2. Donations',
          paragraphs: [
            'The app is funded solely by voluntary donations via Ko-fi. A donation is not consideration for any feature of the app and creates no contract with us; it runs entirely through Ko-fi as an independent provider, whose own terms apply.',
          ],
        },
        {
          heading: '3. No medical advice',
          paragraphs: [
            'The app is a self-documentation tool. It does not provide a diagnosis or therapy recommendation and does not replace medical treatment. Hints such as the medication-overuse warning are general information, not medical advice.',
          ],
        },
        {
          heading: '4. Availability and liability',
          paragraphs: [
            'The app is provided with care, but uninterrupted availability is not owed. Liability is limited to intent and gross negligence; for breaches of essential duties we are also liable for simple negligence, limited to foreseeable damage typical for this type of use. We are not liable for the loss of locally stored data – please create backups regularly.',
          ],
        },
        {
          heading: '5. Final provisions',
          paragraphs: ['Austrian law applies. If a provision is invalid, the remaining provisions stay effective.'],
        },
      ],
    },
  },
  imprint: {
    de: {
      title: 'Impressum',
      blocks: [
        {
          heading: 'Angaben gemäß § 5 ECG und § 25 MedienG',
          paragraphs: [operator.name, operator.address, `E-Mail: ${operator.email}`],
        },
        {
          heading: 'Verantwortlich für den Inhalt',
          paragraphs: [`${operator.name}, Anschrift wie oben`],
        },
        ...(operator.vatId
          ? [{ heading: 'Umsatzsteuer-Identifikationsnummer', paragraphs: [operator.vatId] }]
          : []),
        {
          heading: 'Haftung für Inhalte',
          paragraphs: [
            'Als Diensteanbieter sind wir für eigene Inhalte auf diesen Seiten nach den allgemeinen Gesetzen verantwortlich. Wir sind jedoch nicht verpflichtet, übermittelte oder gespeicherte fremde Informationen zu überwachen.',
          ],
        },
      ],
    },
    en: {
      title: 'Imprint',
      blocks: [
        {
          heading: 'Information according to § 5 ECG and § 25 MedienG (Austria)',
          paragraphs: [operator.name, operator.address, `E-mail: ${operator.email}`],
        },
        {
          heading: 'Responsible for content',
          paragraphs: [`${operator.name}, address as above`],
        },
        ...(operator.vatId ? [{ heading: 'VAT identification number', paragraphs: [operator.vatId] }] : []),
        {
          heading: 'Liability for content',
          paragraphs: [
            'As a service provider we are responsible for our own content on these pages under general law. We are, however, not obliged to monitor transmitted or stored third-party information.',
          ],
        },
      ],
    },
  },
};

export default function Legal({ kind }: { kind: LegalKind }) {
  const { t, lang } = useApp();
  const content = CONTENT[kind][lang];

  return (
    <div className="mx-auto max-w-2xl space-y-6 py-4">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        {t('legal.backHome')}
      </Link>

      <h1 className="text-2xl font-semibold tracking-tight">{content.title}</h1>

      {operatorMissing && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm">
          <p className="font-medium">{t('legal.draftTitle')}</p>
          <p className="mt-1 text-muted-foreground">{t('legal.draftBody')}</p>
        </div>
      )}

      <div className="space-y-6">
        {content.blocks.map((block) => (
          <section key={block.heading} className="space-y-2">
            <h2 className="text-sm font-semibold">{block.heading}</h2>
            {block.paragraphs.map((paragraph) => (
              <p key={paragraph} className="text-sm leading-relaxed text-muted-foreground">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
