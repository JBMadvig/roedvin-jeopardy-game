# Import, export, duplicate and rate boards

**Start** signed in on [My boards / Mine spil](boards.md). Check the intended account, destination and source files. For generated content use the [portable format](../api/import-export.md). Keep private links and credentials out of prompts.

## Generate a prompt

1. Select **Generate with AI / Generér med AI**. Fill **Topic / Emne**, **Language / Sprog**, **Difficulty / Sværhedsgrad**, **Categories / Kategorier** and **Questions per category / Spørgsmål pr. kategori**. Add extra instructions or exact filenames as needed.
2. Check that **Prompt** asks for names from the selected language’s release or dub and the original in parentheses when different. Choose **Copy prompt / Kopiér prompt**. If clipboard access fails, copy the selected text manually. The app makes no AI calls. Use the user's chosen AI only with permission to send that text.
3. For optional answer images, open **Optional · Find answer images / Valgfrit · Find billeder til svar** and choose **Copy image prompt / Kopiér billedprompt**. Send this follow-up in the same AI chat after the quiz JSON. It asks for verified direct image URLs in `answerMedia` and preserves existing media. If the AI cannot verify a match, keep the original answer or [attach an image manually](editor.md#attach-media-on-the-selected-side).
4. Choose **Paste result / Indsæt resultat**, paste the returned JSON and use the review steps below. Check factual answers before hosting.

## Import a file or paste JSON

1. Select **Import / Importér**. The JSON, CSV and JSON Schema links download examples or the schema. Choose or drop one JSON, CSV or ZIP file, optionally with media. For pasted JSON choose **Preview import / Vis import**.
2. In **Review import / Gennemse import**, expand the categories. Check title, dimensions, scores, answers, missing files and external links. Use **Attach media / Tilføj medier** to match exact filenames. Only accept trusted links. Use **Back / Tilbage** to correct errors or close to cancel without saving.
3. Default to **Create private board / Opret privat spil**. When specifically asked to append, choose the owned board under **Destination** and click **Append categories / Tilføj kategorier**. This immediately saves in the library. Appending to a public board makes the new content available to other hosts.
4. Verify the destination title and tiles in the editor. For **Missing media / Mangler medie**, open the relevant side and [attach the file](editor.md#attach-media-on-the-selected-side). On an error check the alert and any saved assets before retrying.

From an open editor, **Import categories / Importér kategorier** adds columns to the draft. **AI category / AI-kategori** requests one new category. In a card, **AI question / AI-spørgsmål** requests one card. **Use question / Brug spørgsmål** replaces both draft sides and the points. Review, choose **Apply card / Anvend kort**, then **Save / Gem**. Existing-board uploads persist separately.

## Duplicate or export

1. In **Mine**, **Community / Fællesskab** or **Trending templates / Populære skabeloner**, locate the exact article. **Play only / Kun til spil** means the owner has disabled copies and exports.
2. Choose **Duplicate / Kopiér** to open an independent private copy. Check its new ID, title and media. Avoid repeating a click if the network is slow.
3. Select **Export / Eksportér**. Verify the title in the dialog and choose **JSON**, **CSV** or **ZIP**. The dialog closes when the download starts. On failure it stays open with an error. Verify the download. All formats include host notes. Only ZIP bundles uploaded files. Links still need internet access.

## Rate a shared board

In **Community / Fællesskab** or **Trending templates / Populære skabeloner**, find the selected board. Only rate when the user has specified a score. Choose the corresponding star in **Your rating / Din bedømmelse**. Check filled stars and aggregate vote count. Changing the score updates the same vote. Authors cannot rate their own boards.
