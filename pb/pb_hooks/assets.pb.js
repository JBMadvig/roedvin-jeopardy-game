// Caddy strips X-Quiz-Board from browser requests. The internal game service sets
// it only after matching the requested file against the currently visible face.
onFileDownloadRequest((e) => {
  const board = e.app.findRecordById("boards", e.record.getString("board"));
  if (e.request.header.get("X-Quiz-Board") === board.id) return e.next();
  const token = e.requestInfo().query.token;
  const user = token ? e.app.findAuthRecordByToken(token, "file") : e.auth;
  if (user && (user.id === board.getString("owner") || board.getBool("shared")))
    return e.next();
  throw new ForbiddenError();
}, "assets");
