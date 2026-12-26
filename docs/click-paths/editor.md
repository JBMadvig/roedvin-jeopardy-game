# Edit a board

**Start** as the owner in [the board editor](boards.md) at `/edit/<id>`. Identify the category and row for each card. Point values can repeat.

## Grid and rules

1. Use **＋** or **−** beside **columns / kolonner** or **rows / rækker**. Each dimension supports 1–12. Shrinking drops the last column or row after a browser confirmation. Check its cards first.
2. Fill **Category / Kategori** and **Row points / Rækkepoint** by their one-based labels, such as **Category 2**. Row values are whole numbers from 1 to 100,000.
3. Drag a category by its **⠿** handle to move it with its cards. Drag a card onto another to swap the two. Wait for the preview to disappear and check both destinations.
4. Open **Settings / Indstillinger** to set penalties, repeat attempts, manual buzzer opening, typeface and size. The defaults are no penalty, no retry and automatic opening. Choose **Done / Færdig**.

Use [Import categories, AI category or AI question](transfer.md) to work from a file or prompt. Verify the destination before applying changes.

## Write a two-sided card

1. Select the tile at the requested row and column. For automation, the editor's `.matrix button.tile` elements are row-major. The zero-based index is `(row - 1) * columnCount + column - 1`. Recalculate after resizing or moving cards.
2. Check the category in the open dialog. On **Question / Spørgsmål**, fill **Text / Tekst** and optionally attach one media item. A question with neither text nor media is unavailable during play.
3. Switch to **Answer / Svar**. Enter the answer and its own optional media. Set **Points (0 = row default) / Point (0 = rækkens point)** for the whole card. Use 0 to inherit the row value.
4. Optionally enter **Host notes / Værtsnoter** for hints or accepted alternatives. Both tabs use the same notes. Other authorized hosts can see them and exports include them.
5. Use **Preview / Vis** on each side and **Edit / Rediger** to return to its fields. Check the question and answer separately.
6. Choose **Apply card / Anvend kort**. Check the tile in the grid. Closing with **×** discards the card draft. If Apply is disabled, wait for uploads and check links and clip times on both sides.

## Attach media on the selected side

- **Missing media / Mangler medie** shows an unresolved filename. Choose or upload a replacement on that side. Check existing clip times or select **Remove / Fjern** to clear the placeholder.
- **Upload media / Upload medie** opens the file picker. Wait for the selected filename under **Board media / Spillets medier**. Uploading stores the file immediately, even if the draft is later discarded. Reuse an existing file from that list when possible.
- After uploading or choosing an existing file, check the thumbnail or use the small video or audio player directly under **Board media / Spillets medier**. The player starts paused. If the file is incorrect, choose another or use **No media / Intet medie** to clear it. Switching sides or closing the dialog stops playback.
- For a link, choose **Media source / Mediekilde**, select the image, audio, video or YouTube option, then fill **URL**. For a portrait with a name, put the name on **Answer / Svar**, select **Image URL / Billed-URL** and paste the direct HTTPS address from the source site. A Google Images search page will not display as a picture. Check **Preview / Vis** and use **Upload media / Upload medie** if embedding fails. Changing the source resets the previous media and clip times.
- For timed media, enter **Start (s)** and **End (0 = full) / Slut (0 = hele)** in seconds. Use 0 for the end of the file or a value greater than the start. Check the clip in the inline player for uploads or use **Preview / Vis** for the full side.

## Persist changes

**Apply card** and **Done** only update the editor draft. Choose **Save / Gem** at the top and wait for **Saved / Gemt**. Reopen the tile to check both sides. If saving fails, keep the page open and read the alert. **Present / Præsenter** saves and opens [Game night setup](setup.md). Only confirming presentation there creates a live game. Existing games keep their earlier board snapshot.
