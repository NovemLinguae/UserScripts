Novem Linguae's Wikipedia user scripts. A user script is custom JavaScript that a logged in Wikipedia user can install, and that JS will then run on every Wikipedia page they visit. The main use case is tools for power users.

My list of user scripts onwiki is located at https://en.wikipedia.org/wiki/User:Novem_Linguae/Templates/Scripts. Please visit this page to see a description of each user script, and the # of users that have installed it.

# Files and folders

User scripts in the SingleFileScripts folder are simple and just use that one file.

The other folders are complex user scripts that span multiple files, and use a build script to concatenate them together for deployment onwiki.They have their own unit tests, and sometimes their own tools (e.g. CiteHighlighter).

# Linter

- Install the linter by running `npm update` from the root directory. The linter is run in CI and should always be passing before merging to the master branch. We use MediaWiki's JavaScript linting rules, with some turned off.

# Unit tests

- Install unit tests by running `npm update` in applicable subdirectories. Then run the tests with `npm test`. Unit tests are run in CI and should always be passing before merging to the master branch.
- To run the shared deploy script tests, install dependencies and run `npm test` in the `deploy-script` folder.
- UnblockReview parse fixtures replay synthetic reason snippets and complete unblock requests recorded from MediaWiki Parsoid. Controller tests use complete-request snapshots for representative actions and mocked responses for other cases; normal tests run offline. To refresh the snapshots, run `npm run record-parse-fixtures` in the `UnblockReview` folder (requires network access), then review the fixture diff. Recording is spaced out to avoid API rate limits.
- The recorded HTML includes output from Wikipedia templates, including [Unblock](https://en.wikipedia.org/wiki/Template:Unblock), [Unblock-un](https://en.wikipedia.org/wiki/Template:Unblock-un), and [Unblock on hold](https://en.wikipedia.org/wiki/Template:Unblock_on_hold), by Wikipedia contributors, available under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

# Deploying

- One-time setup: copy `deploy.credentials.example.json` to `deploy.credentials.json` and fill in a bot password. Node.js 20 or newer is required.
- To deploy everything that changed, run `npm run deploy` from the root directory. To deploy one project, or one script in `SingleFileScripts`, run `npm run deploy -- --name=VoteCounter`.

# Issues and pull requests

Issues and pull requests are both accepted. Feel free to create some.
