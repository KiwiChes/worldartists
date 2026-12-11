# Population-adjusted score

The map legend toggle cycles Artists → Scrobbles → Population-adjusted score. The new controls only appear in the third mode. Settings persist in local storage. Default score: (0.60 × artists + 0.40 × scrobbles / 10) / (max(population, 100000) / 1000000)^0.75. Fixed positive score thresholds: 0.3, 1, 3, 10, 30; zero and unavailable population have separate legend colors. Scrobbles measure listening events, not duration. The population floor and exponent moderate, rather than eliminate, population effects.

Population is refreshed via the World Bank SP.POP.TOTL indicator at each Pages build and on a monthly schedule. The API is paginated, and country identifiers are mapped using ISO numeric codes, with the app's Kosovo identifier explicitly included. The previous deployed dataset is retained if the API fails; a failed first refresh without a previous valid dataset aborts deployment. The latest dataset is a static build artifact, not a commit to master. For local development, run `python scripts/refresh_population.py` before `npm run build`.

The supplemental JSON contains approximate fallback figures from the experimental map, not independently verified census counts. Its reference years are unknown. World Bank observations take precedence; unsupported regions without a usable estimate remain unavailable. Replace the fallback estimates with sourced observations as you verify them. Parent-country and territory population definitions may overlap.

Run `node tests/population-score.test.cjs`. Check all map modes, slider extremes, switching modes, theme changes, country lists, screenshot and mobile layout after deploying. No Last.fm data or artist mappings are modified.

Integration base: master commit `cd055395617e5f32512ffa4dc5d778d7a64a6396`. The original five edited source files were matched byte-for-byte against the GitHub blob hashes before applying the changes. JavaScript syntax and calculation tests passed locally. Full Gulp build and live API/browser checks require network access and have not been run here.
