/* global __dirname, process */

// Deploys user scripts to their pages onwiki. Checks out and pulls master, then runs publish.js, then goes back to the branch you were on.
//
// Usage, from the root directory:
//   npm run deploy                        Deploy every project in deploy.projects.json. Pages that haven't changed are skipped.
//   npm run deploy -- --name=VoteCounter  Deploy one project, or one script in SingleFileScripts
// Options:
//   --all      Same as leaving out --name
//   --dry-run  List the pages that would change, without logging in or editing
//   --no-pull  Deploy the files you have now, on whatever branch you're on. The edit summary says so.

const path = require( 'path' );
const { execFileSync, spawn } = require( 'child_process' );
const { parseArgs } = require( './publish.js' );

const ROOT = path.join( __dirname, '..' );

/**
 * Without the extra -- in "npm run deploy -- --dry-run", npm treats the option as its own setting and doesn't pass it on. Stop if that happened, since the deploy would otherwise publish for real, or publish more than was asked for. npm puts its settings in environment variables.
 *
 * @param {string[]} args
 */
function checkForSwallowedOptions( args ) {
	const { npm_config_dry_run: dryRun, npm_config_name: name, npm_config_pull: pull } = process.env;
	const swallowed = [];
	if ( name ) {
		swallowed.push( `--name=${ name }` );
	}
	if ( dryRun ) {
		swallowed.push( '--dry-run' );
	}
	// npm turns --no-pull into pull = an empty string
	if ( pull === '' ) {
		swallowed.push( '--no-pull' );
	}
	if ( swallowed.length ) {
		throw new Error( `Nothing was deployed. npm needs an extra -- before the options. Use: npm run deploy -- ${ [ ...swallowed, ...args ].join( ' ' ) }` );
	}
}

function git( ...args ) {
	return execFileSync( 'git', args, { cwd: ROOT, encoding: 'utf8', stdio: [ 'ignore', 'pipe', 'inherit' ] } ).trim();
}

/** Makes sure that what gets deployed is exactly the latest commit on GitHub's master branch. */
function updateMaster() {
	git( 'checkout', '--quiet', 'master' );
	git( 'pull', '--quiet', '--ff-only', 'origin', 'master' );
	if ( git( 'rev-parse', 'HEAD' ) !== git( 'rev-parse', 'origin/master' ) ) {
		throw new Error( 'Your local master has commits that aren\'t on GitHub. Push them first.' );
	}
}

/**
 * This is a separate process so that it runs the version of publish.js that was just pulled.
 *
 * @param {string[]} args
 * @return {Promise<number>} Exit code
 */
function runPublish( args ) {
	return new Promise( ( resolve, reject ) => {
		const child = spawn( process.execPath, [ path.join( __dirname, 'publish.js' ), ...args ], { cwd: ROOT, stdio: 'inherit' } );
		child.on( 'error', reject );
		child.on( 'close', ( code ) => resolve( code === null ? 1 : code ) );
	} );
}

async function deploy() {
	const args = process.argv.slice( 2 );
	checkForSwallowedOptions( args );
	if ( !parseArgs( args ).pull ) {
		process.exitCode = await runPublish( args );
		return;
	}

	if ( git( 'status', '--porcelain' ) ) {
		throw new Error( 'You have uncommitted changes or untracked files. Commit or stash them first, or use --no-pull to deploy your files as they are.' );
	}
	const originalBranch = git( 'branch', '--show-current' ) || git( 'rev-parse', 'HEAD' );
	// Ctrl+C is sent to both processes. Ignore it here, so that publish.js stops but this process still gets to switch back to the original branch.
	process.on( 'SIGINT', () => {} );
	try {
		updateMaster();
		process.exitCode = await runPublish( args );
	} finally {
		if ( originalBranch !== 'master' ) {
			git( 'checkout', '--quiet', originalBranch );
			console.log( `Switched back to ${ originalBranch }.` );
		}
	}
}

deploy().catch( ( error ) => {
	console.error( error.message );
	process.exitCode = 1;
} );
