// Return counts and coordinates only. A play-only host cannot fetch the board.
export function readiness(board, owner, unavailable = new Set()) {
  const { columns, rows, cards } = board.content;
  const issues = [];
  const missing = new Set();
  let questions = 0,
    answers = 0,
    external = 0,
    empty = 0;
  cards.forEach((card, index) => {
    const { question, answer } = card;
    const playable = Boolean(question.text.trim() || question.kind);
    const answered = Boolean(answer.text.trim() || answer.kind);
    const add = (kind, side) =>
      issues.push({
        index,
        kind,
        side,
        category: columns[index % columns.length],
        points: card.points || rows[Math.floor(index / columns.length)],
      });
    if (playable) {
      questions++;
      if (answered) answers++;
      else if (!answer.missing) add("answer", "answer");
    } else {
      empty++;
      if (!question.missing && (answered || answer.missing))
        add("question", "question");
    }
    for (const side of ["question", "answer"]) {
      if (card[side].missing) {
        missing.add(card[side].missing);
        add("missing", side);
      }
      if (unavailable.has(card[side].asset)) add("unavailable", side);
      if (card[side].url) {
        external++;
        add("external", side);
      }
    }
  });
  const editable = board.owner === owner;
  return {
    title: board.title,
    editable,
    backup: editable || !!board.reusable,
    questions,
    answers,
    empty,
    missing: missing.size,
    unavailable: unavailable.size,
    external,
    issues,
  };
}

// Bound the entire check and the number of simultaneous metadata requests.
// Only inspect PocketBase uploads. Never follow URLs provided by creators.
export async function checkUploads(board, pb) {
  const files = [
    ...new Set(
      board.content.cards
        .flatMap((c) => [c.question.asset, c.answer.asset])
        .filter(Boolean),
    ),
  ];
  const unavailable = new Set();
  const signal = AbortSignal.timeout(6000);
  async function worker() {
    while (files.length) {
      const asset = files.pop();
      if (!signal.aborted && /^[a-z0-9]{15}\/[\w.-]+$/.test(asset)) {
        try {
          const res = await fetch(pb + "/api/files/assets/" + asset, {
            method: "HEAD",
            redirect: "error",
            headers: { XQuizBoard: board.id },
            signal,
          });
          if (res.ok) continue;
        } catch {
          // An unreachable file is a warning. A host may still proceed.
        }
      }
      unavailable.add(asset);
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, files.length) }, worker));
  return unavailable;
}
