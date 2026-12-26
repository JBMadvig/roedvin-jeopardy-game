# Boards and accounts

**Start** at `/` as a creator. Use the existing signed-in session when available. Players can [join without an account](player.md).

## Sign in

1. Select **Host a quiz / Vær quizvært** to reach `/login`. If **My boards / Mine spil** is already available, use it instead.
2. For an existing account, enter **E-mail** and **Password / Adgangskode** and select **Log in / Log ind**. For a requested new account, first choose **New here? Create an account / Ny her? Opret en konto**, fill the fields and select **Sign up / Opret konto**.
3. Check that `/boards` shows **My boards / Mine spil**. If login fails, read the alert and let the user handle missing credentials.

## Create or find a board

1. Check **Mine** for the requested board. For shared boards, use **Community / Fællesskab**. Match the title within a single board article. Use its **Edit / Rediger** link to identify its board ID when titles repeat.
2. To create, select **New board / Nyt spil**, enter **Board title / Spillets titel**, then select **Create / Opret** inside the dialog. Creation immediately stores a private board.
3. To change an existing board, select **Edit / Rediger** on its article. Verify the title on `/edit/<id>` before [editing cards](editor.md). Another creator's shared board supports [presenting](host.md) without edit access.

The preview shows the first five columns and rows at most. **+X more / +X mere** counts extra columns at the upper right and extra rows at the lower left. The size below the title gives the full column and row counts.

For importing, generating, duplicating, exporting or rating, follow [Files and templates](transfer.md).

For a readiness check, rehearsal or new game choose **Present / Præsenter** to open [Game night setup](setup.md). This leaves existing games unchanged.

## Change visibility

1. In the owner's editor, open **Settings / Indstillinger**. Set **Public to other accounts / Offentligt for andre brugere** to the requested state. Sharing allows other signed-in creators to host and rate. Hosts see the active answer. Enable **Allow copies and exports / Tillad kopiering og eksport** only when asked. It lists the board in **Trending templates / Populære skabeloner** and exposes all answers and uploads. Making a board private clears this permission. Existing copies remain independent.
2. Choose **Done / Færdig**, then **Save / Gem** if changed. Wait for **Saved / Gemt**.
3. Return to **My boards / Mine spil**. Verify **Public / Offentligt** or **Private / Privat** on that article. Refresh an already open Community view before checking visibility there.

## Resume or delete sessions

1. Open **Resume (N) / Fortsæt (N)** on the intended card. The count covers your unfinished sessions for that board. The section disappears when none remain.
2. Select **Resume / Fortsæt** beside the six-digit code to open that session.
3. For a requested deletion, choose **Delete / Slet** next to one code or **Delete all sessions / Slet alle sessioner** for the displayed list. Check the board title and codes in the dialog before choosing **Delete / Slet**. **Cancel / Annuller** leaves the sessions untouched.
4. Verify the count decreases. Deleting a session disconnects its devices and removes its scores. It preserves the board, uploads and sessions hosted by others. If the list changed, reload it before retrying.

## Delete a board

For a requested board deletion, check the board ID and title first. In **Mine**, select **Delete / Slet** beside **Export / Eksportér**. In the **Delete board? / Slet spil?** dialog, verify the title before choosing **Delete / Slet**. This removes its uploaded media, including files used by existing sessions. Verify that the matching article disappears.
