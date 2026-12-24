# Host a game and connect the TV

**Start** signed in on [the boards page](boards.md). Identify the board and whether the user wants a fresh game or an existing game code.

## Open the correct session

1. For a fresh game, choose **Present / Præsenter** on the board. The board needs at least one playable question. Presenting from the editor also saves changes. On [Game night setup](setup.md), check warnings and select **Present / Præsenter** or **Present anyway / Præsenter alligevel** to create the live room.
2. To continue, choose **Resume / Fortsæt** with the matching six-digit code on that board instead. Finished sessions leave the resume list. If the code is missing, verify the account and board before creating anything.
3. Check `/host/<code>`, the board title and the lobby or current game state. Keep this screen private. It can show unrevealed answers.

## Connect the TV

For physical devices on a trusted private network, enable **Share over Wi-Fi / Del via wi-fi** in the Mac host toolbar or [setup](setup.md). Wait for the checkmark before copying links. Host and TV invitations update automatically. Switching sharing off disconnects all guest devices, including the TV. Do this after the game.

1. Choose **Live board / Storskærm** to open a new tab or **Copy TV link / Kopiér TV-link** to open it on another device. Preserve the entire link including the fragment after `#`. The game code alone cannot open the TV.
2. Check that the TV title and game state match the host. The TV has **Fullscreen / Fuld skærm** and no scoring controls. Interact with the TV before audio playback. If prompted, use **Enable sound / Slå lyd til** or **Enable playback / Aktivér afspilning**.
3. For a failed TV connection, reopen the exact link from this session. During **Reconnecting… / Genopretter forbindelse…** wait for state to return before issuing more commands.

## Invite and start

1. On the host, select **Invite / Inviter**. Verify that both screens show **Scan to join / Scan for at deltage**, a QR code and the same game code.
2. For physical phones, verify the displayed address is reachable from their network. A localhost link points back to the phone. See [Wi-Fi setup](../../README.md#play-over-wi-fi) if needed.
3. Set **Limit / Maks.** to 1–100, at least the current player count. Click **Apply / Anvend** and check the displayed count and limit. Use **Copy link / Kopiér link** for [players](player.md). The TV link serves a different role.
4. Check the names in the footer. **Online** indicates at least one open player socket. **Offline** retains the name and score until the player reconnects or is removed. A sleeping phone can take time to appear offline. For a requested removal, choose **Remove player / Fjern spiller** in the matching player's row, check the name in the confirmation and verify the row disappears. This removes their score.
5. Choose **Start game / Start spil** when ready. Invitations close and available tiles become selectable on the host. Continue to [run a round](round.md).

For late arrivals, reopen **Invite**. This suspends buzzing and pauses playing media. After the new name appears, choose **Close invitations / Luk invitationer**. Verify the previous screen returns and resume playback if needed.
