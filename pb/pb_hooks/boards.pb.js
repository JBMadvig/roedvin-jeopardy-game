// The editor, import UI and direct SDK writes all reach this boundary.
onRecordValidate((e) => {
  function check(valid, field) {
    if (!valid) throw new BadRequestError("Invalid board " + field);
  }
  function shape(obj, fields, label) {
    check(
      obj &&
        typeof obj === "object" &&
        !Array.isArray(obj) &&
        Object.keys(obj).every((k) => fields.includes(k)),
      label,
    );
  }
  const b = JSON.parse(e.record.getString("content"));
  shape(b, ["columns", "rows", "cards", "font", "size", "rules"], "content");
  const score = (n) => Number.isInteger(n) && n > 0 && n <= 100000;
  const text = (s) =>
    typeof s === "string" &&
    s.length <= 65536 &&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s);
  check(e.record.getString("title").trim(), "title");
  check(
    Array.isArray(b.columns) &&
      b.columns.length >= 1 &&
      b.columns.length <= 12 &&
      b.columns.every(text),
    "columns",
  );
  check(
    Array.isArray(b.rows) &&
      b.rows.length >= 1 &&
      b.rows.length <= 12 &&
      b.rows.every(score),
    "rows",
  );
  check(
    Array.isArray(b.cards) &&
      b.cards.length === b.rows.length * b.columns.length,
    "grid",
  );
  check(
    ["sans", "bold", "serif"].includes(b.font) &&
      Number.isInteger(b.size) &&
      b.size >= 24 &&
      b.size <= 90,
    "typography",
  );
  const rules = ["manual", "retry", "penalty"];
  shape(b.rules, rules, "rules");
  check(
    rules.every((k) => typeof b.rules[k] === "boolean"),
    "rules",
  );

  const assets = new Set();
  for (const [i, card] of b.cards.entries()) {
    const label = "card " + (i + 1);
    shape(card, ["points", "question", "answer", "notes"], label);
    check(card.notes === undefined || text(card.notes), label + " notes");
    check(card.points === 0 || score(card.points), label + " points");
    for (const s of [card.question, card.answer]) {
      shape(
        s,
        ["text", "kind", "url", "asset", "start", "end", "missing"],
        label,
      );
      check(
        text(s.text) &&
          ["", "image", "audio", "video", "youtube"].includes(s.kind) &&
          typeof s.url === "string" &&
          typeof s.asset === "string",
        label,
      );
      check(
        Number.isFinite(s.start) &&
          s.start >= 0 &&
          Number.isFinite(s.end) &&
          (!s.end || s.end > s.start),
        label + " timing",
      );
      if (s.missing !== undefined) {
        check(
          !s.kind &&
            typeof s.missing === "string" &&
            s.missing.length <= 255 &&
            !/^[.\s]|[\\/:*?"<>|\x00-\x1f\x7f]/.test(s.missing) &&
            /\.(png|jpe?g|gif|webp|wav|mp3|m4a|ogg|oga|mp4|mov|webm)$/i.test(
              s.missing,
            ),
          label + " missing file",
        );
      }
      if (!s.kind) check(!s.asset && !s.url, label + " source");
      else if (s.asset) {
        check(
          !s.url &&
            s.kind !== "youtube" &&
            /^[a-z0-9]{15}\/[\w.-]+$/.test(s.asset),
          label + " asset",
        );
        if (!assets.has(s.asset)) {
          const [id, file] = s.asset.split("/");
          const asset = e.app.findRecordById("assets", id);
          check(
            asset.getString("board") === e.record.id &&
              asset.getString("file") === file,
            label + " asset",
          );
          assets.add(s.asset);
        }
      } else {
        check(
          s.url.length <= 4096 &&
            /^https:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:[/?#][^\s\\]*)?$/i.test(
              s.url,
            ) &&
            !/\.(?:local|localhost|internal|lan)(?=[:/?#]|$)/i.test(
              s.url.split(/[/?#]/)[2],
            ),
          label + " URL",
        );
        if (s.kind === "youtube")
          check(
            /^https:\/\/(?:(?:www\.|m\.)?youtube\.com|youtu\.be)\//i.test(
              s.url,
            ),
            label + " YouTube",
          );
      }
    }
  }
  if (!e.record.getBool("shared")) e.record.set("reusable", false);
  e.next();
}, "boards");
