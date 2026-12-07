/**
 * Help Center content. Each answer describes how the app actually behaves;
 * update it when the behaviour changes.
 */

export const HELP_CATEGORIES = [
  {
    key: 'start',
    label: 'Getting started',
    topics: [
      {
        label: 'Scanning',
        articles: [
          {
            id: 'scan-how',
            q: 'How do I scan a prescription?',
            a: 'Tap the green Scan button in the middle of the tab bar. Hold the phone over the prescription so the whole page is in view, then take the photo. The app reads the text and opens the Results screen for you to check.',
          },
          {
            id: 'scan-photo',
            q: 'Can I use a photo I already took?',
            a: 'Yes. Tap Upload on Home or in All services and pick the photo. It is read and reviewed the same way as a camera scan.',
          },
          {
            id: 'scan-tips',
            q: 'How do I get a clear scan?',
            a: 'Lay the prescription flat in good light, keep the whole page in the frame, and avoid shadows and glare. Before the photo is read you can rotate it or crop it to the page.',
          },
          {
            id: 'scan-offline',
            q: 'Does scanning work without internet?',
            a: 'Yes. When you are offline, scanning stays on this device and no image is uploaded.',
          },
        ],
      },
      {
        label: 'Reviewing',
        articles: [
          {
            id: 'review-why',
            q: 'Why do I need to review every scan?',
            a: 'Reading print and handwriting from a photo can make mistakes. Check every field against the original prescription before you sign off. The app supports your check; it never replaces it.',
          },
          {
            id: 'review-fix',
            q: 'How do I fix a field that was read wrong?',
            a: 'Tap the field on the Results screen, correct it and save. Edited fields are marked so you can see what was changed.',
          },
          {
            id: 'review-pending',
            q: 'What does "To review" mean?',
            a: 'A scan that has been read but not yet signed off. It stays under To review on Home, History and Flow until you sign it off or flag it.',
          },
        ],
      },
      {
        label: 'Signing off',
        articles: [
          {
            id: 'signoff-how',
            q: 'How do I sign off a prescription?',
            a: 'When every field is checked, confirm the prescription on the Results screen. If you have set a sign-off PIN you will be asked for it. The scan then moves to Reviewed.',
          },
          {
            id: 'signoff-flag',
            q: 'When should I flag a scan?',
            a: 'Flag a scan that needs follow-up, for example an unclear dose or a question for the prescriber. Flagged scans are listed under Flagged in History.',
          },
        ],
      },
    ],
  },
  {
    key: 'safety',
    label: 'Safety checks',
    topics: [
      {
        label: 'Alerts',
        articles: [
          {
            id: 'alerts-what',
            q: 'What do the safety alerts check?',
            a: "Each review checks dose limits, interactions with the patient's other medicines, duplicate prescriptions and recorded allergies, using the app's built-in list of reference medicines.",
          },
          {
            id: 'alerts-rely',
            q: 'Can I rely on the alerts alone?',
            a: 'No. Alerts only cover medicines in the built-in list and only what was read from the scan. Always use your own judgement and the original prescription.',
          },
          {
            id: 'alerts-allergy',
            q: "How do I add a patient's allergies?",
            a: 'Open Patients from All services, choose the patient, then tap Add next to Allergies. Future reviews for that patient check against them.',
          },
        ],
      },
      {
        label: 'Box check',
        articles: [
          {
            id: 'box-what',
            q: 'What is Box check?',
            a: 'Box check reads the barcode on a medicine box and compares it with a saved prescription before you hand it over, so a wrong medicine or strength is caught.',
          },
          {
            id: 'box-new',
            q: 'What if a barcode is new?',
            a: 'The first time a barcode is seen it shows as New barcode. You can link it to the medicine so it is recognised next time.',
          },
        ],
      },
      {
        label: 'Refills',
        articles: [
          {
            id: 'refill-how',
            q: 'How are refill dates worked out?',
            a: 'From the quantity dispensed and how often it is taken, counted from sign-off. Only reviewed scans with a readable quantity and frequency are counted.',
          },
          {
            id: 'refill-where',
            q: 'Where can I see refills that are due?',
            a: 'On Home under Refills due, and in step 4 of Flow.',
          },
        ],
      },
    ],
  },
  {
    key: 'security',
    label: 'Security',
    topics: [
      {
        label: 'Sign-off PIN',
        articles: [
          {
            id: 'pin-what',
            q: 'What is the sign-off PIN?',
            a: 'A 4 to 8 digit PIN asked for each time you sign off, so no one else can sign as you. Set it in All services › Security.',
          },
          {
            id: 'pin-change',
            q: 'How do I change or remove my PIN?',
            a: 'Go to All services › Security and tap Change next to Sign-off PIN. Enter your current PIN first. Use Remove PIN to turn it off.',
          },
        ],
      },
      {
        label: 'App lock',
        articles: [
          {
            id: 'lock-what',
            q: 'What does App lock do?',
            a: "It shows an unlock screen when the app opens. Tap the Face ID or fingerprint icon, or choose Other login methods to use your phone's passcode. App lock is on by default; turn it off in All services › Security.",
          },
          {
            id: 'lock-unavailable',
            q: "Why don't I see the unlock screen?",
            a: 'App lock needs the iOS or Android app on a phone that has a passcode set. It is not available in a web browser.',
          },
        ],
      },
      {
        label: 'Your profile',
        articles: [
          {
            id: 'team',
            q: 'Do I need an account?',
            a: 'No. Anyone can use the app. It starts as "Guest"; you can change the name in Settings › Edit profile. Your records stay on this phone.',
          },
        ],
      },
    ],
  },
  {
    key: 'data',
    label: 'Data & privacy',
    topics: [
      {
        label: 'Storage',
        articles: [
          {
            id: 'data-where',
            q: 'Where are my records stored?',
            a: 'On this device only. Records are not synced to any server. In the phone app they are encrypted; in a web browser they are not.',
          },
          {
            id: 'data-delete-app',
            q: 'What happens if I delete the app?',
            a: 'The records on this device are removed with it. Make a backup first if you want to keep them.',
          },
        ],
      },
      {
        label: 'Backup',
        articles: [
          {
            id: 'backup-how',
            q: 'How do I back up my records?',
            a: 'Go to Settings › Data › Backup & restore and tap Back up. The backup is a .json file with your records, patient allergies and photos. It is not encrypted, so keep it somewhere safe.',
          },
          {
            id: 'backup-restore',
            q: 'Will restoring overwrite my records?',
            a: 'No. Restoring only adds records that are missing from this device. Records already here are kept as they are.',
          },
        ],
      },
      {
        label: 'AI reading',
        articles: [
          {
            id: 'ai-upload',
            q: 'Is any image sent off my phone?',
            a: 'Only when AI reading is switched on, and only after you approve that image on the Results screen. Otherwise the photo is read on your phone and never leaves it. The first time, the app downloads its free text reader (a few MB) from the public jsDelivr library; that download carries no prescription data.',
          },
        ],
      },
    ],
  },
];

/** The most asked questions, shown on the FAQ tab. */
export const FAQ_IDS = ['scan-how', 'review-why', 'alerts-what', 'box-what', 'pin-what', 'data-where', 'backup-how'];

export const ALL_ARTICLES = HELP_CATEGORIES.flatMap((category) =>
  category.topics.flatMap((topic) => topic.articles.map((article) => ({ ...article, category: category.key })))
);

export const findArticle = (id) => ALL_ARTICLES.find((article) => article.id === id);
