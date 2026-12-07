Put test prescriptions here, or in any folder you pass to the script.

    rx01.jpg + rx01.json          one page
    rx02/page1.jpg, page2.jpg     several pages
    rx02/expected.json

expected.json lists the correct value of each field you want scored:

    {
      "patientName": "Juan Dela Cruz",
      "drugName": "Amoxicillin",
      "strength": "500 mg",
      "dosageForm": "Capsule",
      "frequency": "1 cap TID x 7 days",
      "quantity": "21",
      "prescriber": "Dr. Maria Santos",
      "date": "2026-11-28"
    }

Use photos you are allowed to use for testing (blank forms filled in with made-up
patients are ideal). Don't commit real patient prescriptions.
