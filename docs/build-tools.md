# Vite and Webpack engineering report

The web dashboard and extension have different loading constraints. Both builds run from npm run build after TypeScript checking. Build Vite first because it empties dist. Webpack owns only dist/extension.

| Consideration | React app with Vite | MV3 extension with Webpack |
| --- | --- | --- |
| Development | Native module dev server, hot updates and an API proxy | Rebuild with npx webpack --config extension/webpack.cjs --watch and reload the unpacked extension |
| Entry points | HTML references web/main.tsx | popup.js and inspect.js are independent entry points |
| Output | Content-hashed assets for browser caching | Stable names referenced by the manifest and scripting API |
| Configuration | One proxy rule and default asset handling | DefinePlugin embeds the dashboard origin. An after-emit hook copies the manifest and popup HTML |
| Cost | React and the report UI ship to every visitor | The heavier axe bundle runs only after an explicit inspection |

A local production build emitted about 248 KB of dashboard JavaScript (79 KB gzip), 12 KB of CSS and separate font subsets. Webpack emitted roughly 1.6 KiB for the popup and 654 KiB for the minified inspector including axe. Vite reported about two seconds for bundling and Webpack about seven. These timings cover different inputs and exclude type checking. They cannot establish a general speed ranking. Reproduce with npm ci and npm run build, then inspect the individual size and duration lines.

The main benefit of Vite here is quick feedback while editing React. Webpack provides explicit control over script names and packaging. Local bundling also keeps extension code independent of remote script hosts.
