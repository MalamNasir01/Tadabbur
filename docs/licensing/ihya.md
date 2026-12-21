# Ihya' 'Ulum al-Din (al-Ghazali): licence record

Two editions are loaded by `python -m tadabbur_jobs ingest_ihya` (DECISIONS #83).

## 1. Arabic original: public domain

- **Work:** Abu Hamid al-Ghazali (d. 505 AH / 1111 CE), *Ihya' 'Ulum al-Din*. The author died over 900 years ago, so the work is in the public domain.
- **Digital text:** Arabic Wikisource (`ar.wikisource.org/wiki/إحياء_علوم_الدين`). Contributors' edits are under **CC BY-SA 4.0**, which allows use in a paid app with credit. The credit is stored in `sources.attribution_text` and shown with every citation.
- **Not used:** the OpenITI corpus copy, because its licence (CC BY-NC-SA 4.0) forbids commercial use, and subscriptions are planned (M6).
- **Coverage:** Wikisource has 28 of the 40 books (OPEN_ITEMS #81).
- **Hadith gradings:** this text has no takhrij (al-'Iraqi's gradings are not included). Every passage is stored with grading `unknown`, and nothing is ever invented.

## 2. English translation, Vol. I: used with permission

- **Work:** *Imam Ghazzali's Ihya Ulum-id-Din (The Revival of Religious Learnings)*, translated by **Fazl-ul-Karim**, Vol. I (Darul-Ishaat, Karachi). The book carries a "rights reserved" notice.
- **Permission:** the product owner reports written permission from the publisher (ishaat@digicom.net.pk), received 2026-12-21. **Keep that email.** Its exact wording (which volumes, whether it covers a paid app, any credit line they ask for) decides what we may do. If it is narrower than "use in the Tadabbur app with credit", set `licence_status = 'pending'` on this source and the loader will refuse it.
- **Status in the database:** `licensed`.
- **Handling:** the scanned PDF has no text layer; its pages were read with Apple's on-device text recognition (nothing was uploaded to a third party). The PDF, the OCR text and the CSV live only in `data/sources/darul-ishaat/` (git-ignored) and are never committed or redistributed. Only short passages linked to the ayahs they cite go into `passages`, with the credit line on every citation.
- **Gradings:** the translator's preface warns the book contains many weak narrations. Passages are stored with grading `unknown`.
