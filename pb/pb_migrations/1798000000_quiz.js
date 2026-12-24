migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.createRule = "";
    app.save(users);
    const read =
      '@request.auth.id != "" && (owner = @request.auth.id || shared = true)';
    const boards = new Collection({
      name: "boards",
      type: "base",
      listRule: read,
      viewRule: read,
      createRule:
        '@request.auth.id != "" && @request.body.owner = @request.auth.id',
      updateRule:
        "owner = @request.auth.id && @request.body.owner:isset = false",
      deleteRule: "owner = @request.auth.id",
      fields: [
        {
          name: "owner",
          type: "relation",
          required: true,
          collectionId: users.id,
          maxSelect: 1,
          cascadeDelete: true,
        },
        { name: "title", type: "text", required: true, max: 100 },
        { name: "shared", type: "bool" },
        { name: "content", type: "json", required: true, maxSize: 1048576 },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
    });
    app.save(boards);
    const assetRead =
      '@request.auth.id != "" && (board.owner = @request.auth.id || board.shared = true)';
    app.save(
      new Collection({
        name: "assets",
        type: "base",
        listRule: assetRead,
        viewRule: assetRead,
        createRule:
          '@request.auth.id != "" && @request.body.board.owner = @request.auth.id',
        fields: [
          {
            name: "board",
            type: "relation",
            required: true,
            collectionId: boards.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          {
            name: "file",
            type: "file",
            required: true,
            maxSelect: 1,
            maxSize: 262144000,
            mimeTypes: [
              "image/png",
              "image/jpeg",
              "image/gif",
              "image/webp",
              "audio/mpeg",
              "audio/wav",
              "audio/x-wav",
              "audio/mp4",
              "audio/ogg",
              "video/webm",
              "video/mp4",
              "video/quicktime",
            ],
          },
        ],
      }),
    );
    const settings = app.settings();
    settings.rateLimits.enabled = true;
    settings.trustedProxy.headers = ["X-Forwarded-For"];
    settings.trustedProxy.useLeftmostIP = false;
    app.save(settings);
  },
  (app) => {
    for (const name of ["assets", "boards"])
      app.delete(app.findCollectionByNameOrId(name));
  },
);
