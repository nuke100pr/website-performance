const webpack = require("webpack"),
  path = require("node:path"),
  fs = require("node:fs");
const dashboard = new URL(process.env.DASHBOARD_URL || "http://localhost:3000");
if (dashboard.protocol !== "https:" && dashboard.hostname !== "localhost")
  throw Error("Use HTTPS for the dashboard");
module.exports = {
  mode: "production",
  entry: { popup: "./extension/popup.js", inspect: "./extension/inspect.js" },
  output: { path: path.resolve("dist/extension"), clean: true },
  plugins: [
    new webpack.DefinePlugin({ DASHBOARD: JSON.stringify(dashboard.origin) }),
    {
      apply(compiler) {
        compiler.hooks.afterEmit.tap("Copy", () => {
          for (const file of ["manifest.json", "popup.html"])
            fs.copyFileSync("extension/" + file, "dist/extension/" + file);
        });
      },
    },
  ],
  performance: { hints: false },
};
