# Hausa UI strings: review sheet

**Send the editor `docs/i18n/Tadabbur-Hausa-review.xlsx`** (rebuild it from the current app texts with `python3 scripts/hausa-review-sheet.py`). It has every app text and the store listing, English beside Hausa, with "Correct?" and "Corrected Hausa" columns. When it comes back, the "Key" column maps each correction into `apps/mobile/src/i18n/ha.json`. The table below is an older snapshot, kept for history.


Every Hausa string in the app is a **draft** written by Claude. Please mark each row OK or write the correction. Source of truth: `apps/mobile/src/i18n/ha.json` (a CI test keeps the keys in sync with English). Placeholders like `{{count}}` must stay as they are.

| Key | English | Hausa draft | OK? / correction |
|---|---|---|---|
| `tabs.today` | Today | Yau | |
| `tabs.quran` | Quran | Alƙur'ani | |
| `tabs.hifz` | Hifz | Haddace | |
| `tabs.journal` | Journal | Kundin Aiki | |
| `tabs.circles` | Circles | Da'irori | |
| `sample` | SAMPLE — NOT SCHOLAR-REVIEWED | SAMFURI — MALAMI BAI DUBA BA TUKUNA | |
| `comingSoon` | Coming in a later milestone. | Yana zuwa a mataki na gaba. | |
| `attribution` | Quran data provided by Quran Foundation | Bayanan Alƙur'ani daga Quran Foundation | |
| `common.continue` | Continue | Ci gaba | |
| `common.skip` | Skip | Tsallake | |
| `common.back` | Back | Koma baya | |
| `common.done` | Done | An gama | |
| `common.retry` | Try again | Sake gwadawa | |
| `common.close` | Close | Rufe | |
| `common.loading` | Loading… | Ana lodawa… | |
| `common.minutes` | {{count}} min | Minti {{count}} | |
| `onboarding.welcomeTitle` | Reflect on the Quran, a few minutes a day | Yi tadabburin Alƙur'ani, 'yan mintuna a kowace rana | |
| `onboarding.welcomeBody` | Understand an ayah, live it, then share it. | Ka fahimci aya, ka yi aiki da ita, sannan ka koyar da ita. | |
| `onboarding.demoTitle` | Try a Tadabbur Card | Gwada Katin Tadabbur | |
| `onboarding.demoBody` | Each card goes one layer deeper. Tap the tabs. | Kowane kati yana zurfafa mataki ɗaya. Taɓa shafukan. | |
| `onboarding.goalTitle` | What would you like to focus on? | Me kake so ka mayar da hankali a kai? | |
| `onboarding.goal.understand` | Understand | Fahimta | |
| `onboarding.goal.memorise` | Memorise | Haddace | |
| `onboarding.goal.both` | Both | Duka biyun | |
| `onboarding.minutesTitle` | How much time each day? | Lokaci nawa kowace rana? | |
| `onboarding.langTitle` | App language | Harshen manhaja | |
| `onboarding.reminderTitle` | When should we remind you? | Yaushe za mu tunatar da kai? | |
| `onboarding.reminder.fajr` | After Fajr | Bayan Asuba | |
| `onboarding.reminder.midday` | Midday | Rana tsaka | |
| `onboarding.reminder.maghrib` | After Maghrib | Bayan Magariba | |
| `onboarding.reminder.night` | Before sleep | Kafin barci | |
| `onboarding.signInTitle` | Save your progress | Adana ci gabanka | |
| `onboarding.signInBody` | You can create an account later to sync across devices. Continue as a guest for now. | Za ka iya buɗe asusu daga baya don daidaita na'urori. Ci gaba a matsayin baƙo yanzu. | |
| `onboarding.guest` | Continue as guest | Ci gaba a matsayin baƙo | |
| `onboarding.signInSoon` | Sign in (coming soon) | Shiga (yana zuwa) | |
| `onboarding.step` | Step {{n}} of {{total}} | Mataki {{n}} cikin {{total}} | |
| `today.greeting` | Assalamu alaikum | Assalamu alaikum | |
| `today.todaysAyah` | Today's ayah | Ayar yau | |
| `today.reflect` | Reflect | Yi tunani | |
| `today.hifzTitle` | Continue Hifz | Ci gaba da haddace | |
| `today.hifzBody` | Memorisation with live feedback arrives in a later update. | Haddace tare da gyara kai tsaye yana zuwa a sabuntawa ta gaba. | |
| `today.actionTitle` | Today's action | Aikin yau | |
| `today.actionEmpty` | Choose an action on a Tadabbur Card and it will appear here. | Zaɓi aiki a Katin Tadabbur kuma zai bayyana a nan. | |
| `today.revision` | Revision due | Bita da ke jira | |
| `today.revisionNone` | Nothing due today | Babu bita yau | |
| `today.offline` | You're offline. Downloaded surahs still work. | Ba ka da intanet. Surorin da ka sauke suna aiki. | |
| `today.apiDown` | Can't reach the Tadabbur server. Showing what's on this phone. | Ba a iya kaiwa sabar Tadabbur ba. Ana nuna abin da ke wayarka. | |
| `today.openSettings` | Profile and settings | Bayananka da saituna | |
| `quran.search` | Search Arabic or translation | Nemo da Larabci ko fassara | |
| `quran.surahs` | Surahs | Surori | |
| `quran.bookmarks` | Bookmarks | Alamomi | |
| `quran.noBookmarks` | Tap the bookmark on any ayah to keep it here. | Taɓa alama a kowace aya don ajiye ta a nan. | |
| `quran.downloaded` | Offline | Ba tare da intanet ba | |
| `quran.notAvailable` | Not in the launch selection yet | Ba ta cikin zaɓin farko tukuna | |
| `quran.noResults` | No matching ayahs in the launch selection. | Babu ayar da ta dace a cikin zaɓin farko. | |
| `quran.partial_one` | {{count}} ayah available | Aya {{count}} tana nan | |
| `quran.partial_other` | {{count}} ayahs available | Ayoyi {{count}} suna nan | |
| `quran.ayahs_one` | {{count}} ayah | Aya {{count}} | |
| `quran.ayahs_other` | {{count}} ayahs | Ayoyi {{count}} | |
| `reader.bookmark` | Bookmark | Sanya alama | |
| `reader.removeBookmark` | Remove bookmark | Cire alama | |
| `reader.openCard` | Open Tadabbur Card | Buɗe Katin Tadabbur | |
| `reader.offlineCopy` | Reading your offline copy | Kana karanta kwafin da ka sauke | |
| `reader.download` | Download for offline | Sauke don amfani ba tare da intanet ba | |
| `reader.downloaded` | Downloaded for offline | An sauke | |
| `reader.removeDownload` | Remove download | Cire abin da aka sauke | |
| `reader.translation` | Translation: {{name}} | Fassara: {{name}} | |
| `reader.hasCard` | Card | Kati | |
| `card.meaning` | Meaning | Ma'ana | |
| `card.context` | Context | Mahallin | |
| `card.lessons` | Lessons | Darussa | |
| `card.liveIt` | Live it | Yi aiki | |
| `card.sources` | Sources | Madogarai | |
| `card.source` | Source {{n}} | Madogara {{n}} | |
| `card.commit` | I'll do this | Zan yi wannan | |
| `card.committed` | Saved. Reminders arrive in the next update. | An adana. Tunatarwa na zuwa a sabuntawa ta gaba. | |
| `card.teach` | Explain it to a child | Bayyana wa yaro | |
| `card.period` | Period | Lokaci | |
| `card.comingSoonTitle` | Card coming soon | Katin yana zuwa | |
| `card.comingSoon` | A reviewed Tadabbur Card for this ayah is being prepared. | Ana shirya Katin Tadabbur da malamai suka duba don wannan aya. | |
| `card.words` | Word by word | Kalma da kalma | |
| `card.notAvailable` | This ayah isn't available yet. | Wannan aya ba ta samu ba tukuna. | |
| `settings.title` | Settings | Saituna | |
| `settings.language` | App language | Harshen manhaja | |
| `settings.theme` | Theme | Jigo | |
| `settings.themes.system` | System | Na waya | |
| `settings.themes.light` | Light | Haske | |
| `settings.themes.dark` | Night | Dare | |
| `settings.themes.highContrast` | High contrast | Bambanci mai ƙarfi | |
| `settings.fontSize` | Quran text size | Girman rubutun Alƙur'ani | |
| `settings.showHausa` | Show Hausa translation | Nuna fassarar Hausa | |
| `settings.lowData` | Low-data mode | Rage amfani da data | |
| `settings.lowDataHint` | Text only. Audio and video only on Wi-Fi. | Rubutu kawai. Sauti da bidiyo sai da Wi-Fi. | |
| `settings.downloads` | Offline downloads | Abubuwan da aka sauke | |
| `settings.noDownloads` | No surahs downloaded yet. | Ba a sauke wata sura ba tukuna. | |
| `settings.attributions` | About and attributions | Game da mu da masu bayarwa | |
| `settings.attributionBody` | Quran text, translations and word-by-word data are provided by Quran Foundation. English translation: Saheeh International. Hausa translation: Abubakar Mahmud Gumi. Quran font: Amiri Quran (SIL Open Font Licence). | Rubutun Alƙur'ani, fassarori da bayanan kalma-da-kalma daga Quran Foundation ne. Fassarar Turanci: Saheeh International. Fassarar Hausa: Abubakar Mahmud Gumi. Rubutun Alƙur'ani: Amiri Quran (SIL Open Font Licence). | |
| `settings.resetOnboarding` | Show onboarding again | Sake nuna gabatarwa | |
| `settings.components` | Component preview (dev) | Duba abubuwan zane (dev) | |
| `settings.serverInfo` | Server | Sabar | |
