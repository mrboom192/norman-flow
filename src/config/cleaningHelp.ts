// Wording about the import preview's cleaning choices, shared by the chatbot
// (FAQ and AI context), the app guide and the Glossary.

export const cleaningWhere = "Menu → Update data → Add new data & re-rank, on the preview before you press Import";

/** "What did the import clean?" */
export const cleaningAnswer =
  "On the import preview (Menu → Update data → Add new data & re-rank), “What the import cleaned” lists every change the app makes to a new count or crash file. Summary shows one line per kind with a count, like duplicate crashes removed, parking-lot crashes left out, crashes with no usable location, street names standardized and blank counts flagged. Full details shows every change with its row number in your file, the original value, what the app did and why; long groups open with Show all, you can search them, and Download cleaning report saves them all as a CSV. Nothing changes until you press Import, and your file stays exactly as it is.";

/** "Can I keep a duplicate?" */
export const keepAnswer =
  "Yes. On the import preview each kind of change has Accept or Keep original, and in Full details each row does too; Accept all and Keep all original are at the top. Accept is the default (the team’s rules). Keeping a duplicate counts that crash twice; keeping a parking-lot crash makes the app try to place it on the nearest road; keeping a street name as written means it only matches a road spelled the same. Some changes can’t be undone into something usable, like a crash with no location, which can’t be placed whatever you choose. The preview’s matched rows and rank changes update as you choose. The choices only affect that import: they’re saved with its import report, saved versions and exports, and Finalize data publishes the results they made.";

/** For the AI context (admins only, with the other Update data notes). */
export const cleaningContext = `CLEANING CHOICES (${cleaningWhere}): ${cleaningAnswer} ${keepAnswer}`;
