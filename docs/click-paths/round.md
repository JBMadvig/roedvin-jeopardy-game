# Run a question and score it

**Start** in [a running game](host.md) on the host screen with invitations closed. Identify the requested category and row. Check the TV and [players](player.md) when those views are available.

## Select and present

1. Match the category heading and row on the host grid. Points can repeat. For automation, count `.board .heading` elements for the column count and use row-major `.board button.tile` order, including disabled cells.
2. Click the intended value. A dash is unavailable. A **↻** marks a played card and triggers a confirmation to reopen it. Earlier scores remain in place. Host and TV shrink long category words to fit and mark columns with no playable cards left in grey with a diagonal line. The line leaves **↻** clickable.
3. Verify that host and TV show the same question. The **Host only / Kun vært** answer belongs on the private screen. Use **Preview media / Se medie** there to inspect answer media privately.
4. Audio and video start paused. Press **Play / Afspil** on the host or use **M**. Verify the clip plays inside the question on the TV. The host preview is muted. If the TV browser offers its own player, dismiss it. Use the quiz's **Unmute video / Slå videolyd til** if the video starts silently or **Enable playback / Aktivér afspilning** if playback is blocked. Use **Replay / Afspil igen** on the host to hear the start again. To pause, choose **Pause**. To seek, fill **Seconds / Sekunder** with the absolute position and click **Seek / Spol**.
5. For video and YouTube, check the bar below the video on the host and TV. **0:15 left / 0:15 tilbage** means 15 seconds remain in the selected clip. The bar appears once the end time is known, follows each screen's player and stops during a pause. Use the host controls to seek or replay.
6. Check **Buzzers open / Buzzere åbne**. If the board uses manual opening, choose **Unlock / Lås op** at the requested time. **Lock / Lås** suspends buzzing. Unlocking while someone holds the turn releases it without scoring.

## Host controls

- On the board, **Random category / Tilfældig kategori** highlights a category with unplayed cards on the host and TV. **Random question / Tilfældigt spørgsmål** opens a remaining card in the highlighted category, or anywhere if none is highlighted. **Clear pick / Ryd valg** removes the highlight. Manual selection stays available.
- **Answer timer / Svartid** defaults to **Off / Fra**. Set it before someone wins the buzzer. All screens count down after the winning buzz. Expiry leaves the host in charge of the answer.
- **Auto-return / Tilbage til tavlen** controls how long a revealed answer stays on screen in this room. The default is **5 s**. Choose a different duration or **Off / Fra** for manual control. Changing the delay during an answer restarts the countdown. For a long audio or video answer, allow enough time for playback.
- **Pause game / Sæt på pause** freezes buzzing, both timers and playback. Check the pause screen on every device. **Resume game / Fortsæt spil** restores the turn, remaining time and playback. Close invitations before pausing.
- Keep **Host notes / Værtsnoter** private during a question. Use **Shortcuts / Genveje** to show the keys. Shortcuts ignore repeated key events, modified shortcuts, open invitations and typing in fields.

| Keys | Actions |
| --- | --- |
| P, R | Pause or resume, random question |
| B, M | Toggle buzzers, play or pause timed media |
| C, W | Correct, wrong |
| A, S, N | Reveal answer, skip, continue |
| U | Undo scoring |

## Resolve the turn

Wait for the named responder before awarding points. Check the host and TV agree on who buzzed first. Player icons have white backgrounds. Both score strips show the highest score first and update as scores change. Use the requested decision.

| Host action | Expected result |
| --- | --- |
| **Wrong / Forkert** | The board settings determine penalties and retries. The host and TV show blocked players in grey. If everyone is blocked, the card flips to a neutral background with **No correct answers / Ingen rigtige svar** and the usual auto-return delay. With retries enabled, buzzing stays open. |
| **Correct / Rigtigt** | The responder gains the card value. The TV reveals the answer. Check the score and the countdown on **Continue / Fortsæt**. |
| **Reveal answer / Vis svar** | The TV reveals the answer without awarding points. The same auto-return setting applies. |
| **Skip / Spring over** | Advances immediately without an award. Skipping the last playable card ends live play. The TV shows **×** for skips and exhausted attempts, **✓** for correct or manually revealed cards. The host retains **↻** to reopen a card. |
| **Adjust points / Juster point** | In the intended player's row, choose **±** and enter a signed change such as `-50`. Verify the new total. |
| **Undo score / Fortryd point** | Reverses the last available scoring decision. An adjudication can restore the earlier question and responder. A manual correction changes only the score. Check the turn and totals before continuing. |

At zero the server marks the card played and returns everyone to the board if there are questions left. To return earlier, click **Continue / Fortsæt** or press **N**. In manual mode use one of these actions to advance. Pausing or opening invitations freezes the countdown. Undoing a correct decision restores the question and cancels that return.

## Finish

The last playable card takes everyone directly to the results after the answer countdown or **Continue / Fortsæt**. The finished session disappears from **Resume / Fortsæt**. To finish early, select **End game / Afslut spil** and confirm the browser prompt. In rehearsal, **All cards played! / Alle kort er spillet!** leaves the board available for replay.

Verify **Final scores / Slutresultat** across screens, highest score first with equal scores sharing a rank. If the last decision was incorrect, stay on the host results screen.

1. Choose **Undo score / Fortryd point** or press **U**. This option is available only to the host when a scoring decision for the final card is saved. A skipped card cannot undo a previous card.
2. Check that the question, original responder and previous score return. To change the decision for that responder, choose **Correct / Rigtigt** or **Wrong / Forkert**. To give another eligible player the turn without a penalty, choose **Unlock / Lås op** and have them buzz.
3. Score the corrected turn and verify the updated results on all screens after the countdown or **Continue / Fortsæt**.

Choose **Back to boards / Tilbage til spil** on the host to leave the results. Present the board again only for a new session.
