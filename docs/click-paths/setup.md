# Game night setup and rehearsal

**Start** signed in on the [boards page](boards.md) or in the [editor](editor.md). Select **Present / Præsenter** on the intended board. The editor saves first. Check the title on **Game night setup / Klargør spilaften** at `/setup/<id>`. No game has started yet.

## Review a board

1. Check **Playable / Spilbare**, **Answers / Svar** and **Skipped / Springes over**. A slot without question text or playable media is skipped. At least one playable question is required.
2. Check missing answers, unmatched filenames, unreachable uploads and internet dependencies under **Review issues / Gennemse problemer**. Each issue identifies a side, category and score. Counts for missing filenames and unavailable uploads are deduplicated. Retry a timed-out upload check by refreshing setup. Owners can click **Review / Gennemse** to open that exact side. Correct it, choose **Apply card / Anvend kort** then **Present / Præsenter** to save and recheck.
3. For an authorized backup use **Download ZIP backup / Hent ZIP-sikkerhedskopi**. Verify the download. The ZIP includes referenced uploads, host notes and external links. External sites and missing files cannot be bundled.
4. Choose **Rehearse / Prøvespil** for practice or **Present / Præsenter** for a [new live room](host.md). Warnings change the live action to **Present anyway / Præsenter alligevel**. For a play-only board, the owner manages edits and backups.

## Check devices without joining a game

1. Under **Phone & TV check / Tjek telefon og TV**, use **This laptop only / Kun denne computer** for local testing. To connect devices on trusted private Wi-Fi, select **Share over Wi-Fi / Del via wi-fi**. Wait for the spinner, then **Wi-Fi sharing on / Wi-fi-deling slået til**, a checkmark, the guest address and a QR directly below. If the helper is offline, follow the [Mac installation guide](../../README.md#play-over-wi-fi). For other failures, verify private Wi-Fi, Docker and port 8789 before retrying.
2. Keep setup open. On the TV choose **Test screen & sound / Test skærm og lyd** or open that link on the device. Select **Fullscreen / Fuld skærm**, verify four numbered corners, then use the audio control to play the test effect.
3. Scan the setup QR on each phone. Select **Test buzz / Testbuzz** and verify **Buzz received / Buzz modtaget** and an increased host count. Each connected check screen counts as a device, including a TV test tab. No player or game is created.
4. If disconnected, use **Run again / Tjek igen** and scan the new code. Closing or leaving setup ends the check. The real game has its own invitation QR.
5. The switch stays on across pages and rooms. Turn it off after playing and verify the guest QR disappears and the localhost address returns. On a network change or timeout, verify the new network before sharing again.

## Rehearse privately

1. Verify the purple **Rehearsal / Prøvespil** banner and three simulated players. Choose **Connect TV / Tilslut TV** to [pair a TV or open a second tab](host.md#connect-the-tv). No invitations or player logins are needed.
2. Select a playable tile or **Jump to question / Gå til spørgsmål** to move directly to any playable question. Use the [round controls](round.md) to check playback, timing and readability. A jump leaves the earlier card unplayed unless already resolved. After the last card you can still jump to any question for another rehearsal.
3. If locked, choose **Unlock / Lås op**. Select **Buzz as / Buzz som** for an eligible simulated player. Check the first responder, mark wrong, buzz with the next player and mark correct. Verify the TV reveals the answer and never displays notes.
4. Choose **Reset rehearsal / Nulstil prøvespil**. Confirm scores, the answer timer, players and used cards reset on the same board snapshot. The selected auto-return delay stays in effect. **Back to setup / Tilbage til opsætning** checks the latest saved board. Practice sessions disappear on game service restart and never enter Resume.

## Physical playtest for another day

- Connect two phones and a TV to the same trusted Wi-Fi. Run the device checks above. Confirm the TV can play a real uploaded clip in rehearsal.
- Open a fresh live room and invite both phones with distinct names. Verify both are **Online** on the host. Buzz almost simultaneously and check that all screens agree on the winner.
- Pause, resume, mark wrong, retry from the second phone, then mark correct. Check points, TV reveal and the next card. Reload a phone in the same browser and verify its name and score survive.
- Finish the test room and compare rankings. Repeat with internet disconnected but local Wi-Fi running if the board must work offline.
