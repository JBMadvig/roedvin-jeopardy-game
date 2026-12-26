# Host a game and connect the TV

**Start** signed in on [the boards page](boards.md). Identify the board and whether the user wants a fresh game or an existing game code.

## Open the correct session

1. For a fresh game, choose **Present / Præsenter** on the board. The board needs at least one playable question. Presenting from the editor also saves changes. On [Game night setup](setup.md), check warnings and select **Present / Præsenter** or **Present anyway / Præsenter alligevel** to create the live room.
2. To continue, expand **Resume (N) / Fortsæt (N)** on the board, then choose **Resume / Fortsæt** with the matching six-digit code. Finished and deleted sessions leave the list. [Undoing the final score](round.md#finish) on the host results screen restores the session to this list. If the code is missing, verify the account and board before creating anything.
3. Check `/host/<code>`, the board title and the lobby or current game state. Keep this screen private. It can show unrevealed answers.

## Connect the TV

1. For a Smart TV on trusted private Wi-Fi enable **Share over Wi-Fi / Del via wi-fi** on the host or in [setup](setup.md). Wait for the checkmark. Public hosts use the site domain. For a second screen connected to the host computer, skip sharing.
2. Select **Connect TV / Tilslut TV** on the host. If screens are already open, select **TV connected / TV tilsluttet**.
   - **Smart TV** — Open the displayed address ending in `/tv` in the TV browser. In **4-digit TV code / 4-cifret TV-kode** on the host, enter all four digits shown on the TV, including any leading zero. Select **Connect / Tilslut**. The code changes every two minutes. For an invalid or expired code, check the current digits. After six attempts within a minute, wait a minute.
   - **HDMI / AirPlay** — Select **Open live board / Åbn storskærm**. Move the new tab to the second screen. Keep the host tab private.
3. Verify the green **TV connected / TV tilsluttet** button and matching game title on the TV. Select **Fullscreen / Fuld skærm** there. Interact with the TV before audio playback. If prompted, use **Enable sound / Slå lyd til** or **Enable playback / Aktivér afspilning**.
4. During **Reconnecting… / Genopretter forbindelse…** wait for the state to return. Refreshing the same TV tab keeps the pairing if session storage is allowed. If the TV shows four digits again, pair again. After an address change, open the current address and pair again. **New TV code / Ny TV-kode** on the TV leaves that game and prepares that tab for another. Check that the version suffix (for example `?v=3`) stays in the address after either side disconnects.
5. On the host, choose **TV connected / TV tilsluttet → Disconnect / Afbryd** (or **Disconnect all / Afbryd alle** for multiple displays). Verify **Connect TV / Tilslut TV** returns and connected TVs show new codes. Previous display links stop working. This leaves players connected. Turn off Wi-Fi sharing after play.

If **Connecting… / Opretter forbindelse…** stays on screen, leave the tab open. If the WebSocket fails or gives no first message within four seconds, the TV tries HTTP automatically. The same four-digit pairing and host playback controls apply. If the connection keeps retrying, verify the host still shows Wi-Fi sharing on and open the current TV address.

Check the tab title **Rødvin Quiz · TV**. If only the old background appears, open the same address ending in `/tv?v=3` to bypass cached HTML. **Starting TV / Starter TV-visning** is part of the page itself. If startup stalls for eight seconds, **TV view hasn’t started / TV-visningen starter ikke** shows the Tizen and Chromium versions when the browser provides them. Note those version numbers. To play immediately, use **Open live board / Åbn storskærm** on the computer with HDMI or AirPlay. Share only the live board tab.

## Invite and start

1. On the host, select **Invite / Inviter**. Verify that both screens show **Scan to join / Scan for at deltage**, a QR code and the same game code.
2. For physical phones, verify the displayed address is reachable from their network. A localhost link points back to the phone. See [Wi-Fi setup](../../README.md#play-over-wi-fi) if needed.
3. Set **Limit / Maks.** to 1–100, at least the current player count. Click **Apply / Anvend** and check the displayed count and limit. Use **Copy link / Kopiér link** for [players](player.md). The four-digit TV code cannot join a player.
4. Check the names in the footer. **Online** indicates at least one open player socket. **Offline** retains the name and score until the player reconnects or is removed. A sleeping phone can take time to appear offline. For a requested removal, choose **Remove player / Fjern spiller** in the matching player's row, check the name in the confirmation and verify the row disappears. This removes their score.
5. Choose **Start game / Start spil** when ready. Invitations close and available tiles become selectable on the host. Continue to [run a round](round.md).

For late arrivals, reopen **Invite**. This suspends buzzing and pauses playing media. After the new name appears, choose **Close invitations / Luk invitationer**. Verify the previous screen returns and resume playback if needed.
