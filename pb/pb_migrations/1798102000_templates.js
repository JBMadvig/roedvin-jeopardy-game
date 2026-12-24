migrate(
  (app) => {
    const boards = app.findCollectionByNameOrId("boards");
    boards.fields.add(new BoolField({ name: "reusable" }));
    // Only the internal game service may read a play-only board for presentation.
    const read =
      '@request.auth.id != "" && (owner = @request.auth.id || (shared = true && (reusable = true || @request.headers.xquizhost = "1")))';
    boards.listRule = boards.viewRule = read;
    app.save(boards);

    const assets = app.findCollectionByNameOrId("assets");
    assets.listRule = assets.viewRule =
      '@request.auth.id != "" && (board.owner = @request.auth.id || (board.shared = true && board.reusable = true))';
    app.save(assets);

    const own =
      "voter = @request.auth.id && board.shared = true && board.owner != @request.auth.id";
    app.save(
      new Collection({
        name: "ratings",
        type: "base",
        listRule: own,
        viewRule: own,
        createRule:
          '@request.auth.id != "" && @request.body.voter = @request.auth.id && @request.body.board.shared = true && @request.body.board.owner != @request.auth.id',
        updateRule:
          own +
          " && @request.body.voter:isset = false && @request.body.board:isset = false",
        fields: [
          {
            name: "board",
            type: "relation",
            collectionId: boards.id,
            maxSelect: 1,
            cascadeDelete: true,
            required: true,
          },
          {
            name: "voter",
            type: "relation",
            collectionId: app.findCollectionByNameOrId("users").id,
            maxSelect: 1,
            cascadeDelete: true,
            required: true,
          },
          {
            name: "stars",
            type: "number",
            required: true,
            onlyInt: true,
            min: 1,
            max: 5,
          },
          {
            name: "created",
            type: "autodate",
            onCreate: true,
            onUpdate: false,
          },
        ],
        indexes: [
          "CREATE UNIQUE INDEX idx_rating_vote ON ratings (board, voter)",
        ],
      }),
    );
    const signedIn = '@request.auth.id != ""';
    app.save(
      new Collection({
        type: "view",
        name: "templates",
        listRule: signedIn,
        viewRule: signedIn,
        viewQuery: `SELECT b.id AS id, b.title AS title, b.owner AS owner, b.reusable AS reusable,
      b.updated AS updated, json_array_length(b.content, '$.columns') AS width,
      json_array_length(b.content, '$.rows') AS height,
      count(r.id) AS votes, coalesce(avg(r.stars),0) AS average,
      sum(CASE WHEN r.stars >= 4 AND datetime(r.created) >= datetime('now','-30 days') THEN 1 ELSE 0 END) AS recent
      FROM boards b LEFT JOIN ratings r ON r.board=b.id
      WHERE b.shared=1 GROUP BY b.id`,
      }),
    );
  },
  (app) => {
    for (const name of ["templates", "ratings"])
      app.delete(app.findCollectionByNameOrId(name));
    const assets = app.findCollectionByNameOrId("assets");
    assets.listRule = assets.viewRule =
      '@request.auth.id != "" && (board.owner = @request.auth.id || board.shared = true)';
    app.save(assets);
    const boards = app.findCollectionByNameOrId("boards");
    boards.listRule = boards.viewRule =
      '@request.auth.id != "" && (owner = @request.auth.id || shared = true)';
    boards.fields.removeByName("reusable");
    app.save(boards);
  },
);
