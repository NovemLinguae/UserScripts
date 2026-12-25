/* global __dirname, process */
/* eslint-disable security/detect-non-literal-fs-filename, es-x/no-optional-chaining */

// Builds the pages listed in deploy.projects.json and saves the ones that changed. Run this through deploy.js, which has the usage instructions.

const fs = require( 'fs' );
const path = require( 'path' );
const { execFileSync, execSync } = require( 'child_process' );

const ROOT = path.join( __dirname, '..' );
const USER_AGENT = 'NovemLinguaeDeployScript/2.0 (wikipedia:en; User:Novem Linguae) deploy.js. Writes .js files to .js pages onwiki.';
const USAGE = 'Usage: npm run deploy -- [--all | --name=ProjectOrScriptName] [--dry-run] [--no-pull]';
const REQUIRED_PROJECT_KEYS = {
	bundle: [ 'build', 'main' ],
	concatenate: [ 'modules', 'main' ],
	copy: [ 'source' ]
};

/**
 * @param {string[]} args Command line arguments, without the node and script paths
 * @return {{name: string|null, dryRun: boolean, pull: boolean}} name is null when deploying everything
 */
function parseArgs( args ) {
	const options = { name: null, dryRun: false, pull: true };
	let all = false;
	for ( const arg of args ) {
		if ( arg === '--all' ) {
			all = true;
		} else if ( arg === '--dry-run' ) {
			options.dryRun = true;
		} else if ( arg === '--no-pull' ) {
			options.pull = false;
		} else if ( arg.startsWith( '--name=' ) && arg.length > '--name='.length ) {
			options.name = arg.slice( '--name='.length );
		} else {
			throw new Error( `Unknown or incomplete argument: ${ arg }\n${ USAGE }` );
		}
	}
	if ( all && options.name !== null ) {
		throw new Error( `Use --all or --name, not both.\n${ USAGE }` );
	}
	return options;
}

function requireStrings( object, keys, description ) {
	for ( const key of keys ) {
		if ( typeof object[ key ] !== 'string' || !object[ key ] ) {
			throw new Error( `Missing or invalid ${ key } in ${ description }` );
		}
	}
}

function readConfig( root ) {
	const config = JSON.parse( fs.readFileSync( path.join( root, 'deploy.projects.json' ), 'utf8' ) );
	requireStrings( config, [ 'apiUrl', 'pageTitlePrefix', 'commitLinkPrefix' ], 'deploy.projects.json' );
	for ( const [ name, project ] of Object.entries( config.projects ) ) {
		if ( !Object.keys( REQUIRED_PROJECT_KEYS ).includes( project.type ) ) {
			throw new Error( `Invalid type for ${ name } in deploy.projects.json. Use one of: ${ Object.keys( REQUIRED_PROJECT_KEYS ).join( ', ' ) }` );
		}
		requireStrings( project, REQUIRED_PROJECT_KEYS[ project.type ], `${ name } in deploy.projects.json` );
	}
	return config;
}

function readCredentials( root ) {
	const filePath = path.join( root, 'deploy.credentials.json' );
	if ( !fs.existsSync( filePath ) ) {
		throw new Error( 'deploy.credentials.json not found. Copy deploy.credentials.example.json to deploy.credentials.json and fill in a bot password.' );
	}
	const credentials = JSON.parse( fs.readFileSync( filePath, 'utf8' ) );
	requireStrings( credentials, [ 'WIKIPEDIA_USERNAME', 'WIKIPEDIA_PASSWORD' ], 'deploy.credentials.json' );
	return credentials;
}

function git( root, ...args ) {
	return execFileSync( 'git', args, { cwd: root, encoding: 'utf8' } ).trim();
}

/**
 * Lists the .js files directly inside a folder. Leaves out files ignored by git, since they aren't part of the commit being deployed.
 *
 * @param {string} folder Absolute path
 * @return {string[]} File names, such as [ 'DetectSNG.js' ]
 */
function listJsFiles( folder ) {
	const files = git( folder, 'ls-files', '-z', '--cached', '--others', '--exclude-standard' ).split( '\0' );
	return [ ...new Set( files ) ]
		.filter( ( file ) => file.endsWith( '.js' ) && !file.includes( '/' ) && fs.existsSync( path.join( folder, file ) ) )
		.sort();
}

function concatenate( folder, { modules, main } ) {
	let wikitext = "// === Compiled with Novem Linguae's deploy.js script ======================";
	for ( const fileName of listJsFiles( path.join( folder, modules ) ) ) {
		const text = fs.readFileSync( path.join( folder, modules, fileName ), 'utf8' );
		wikitext += `\n\n// === ${ path.posix.join( modules, fileName ) } ======================================================\n\n${ text }`;
	}
	wikitext += `$(async function() {\n\n// === ${ main } ======================================================\n\n`;
	wikitext += fs.readFileSync( path.join( folder, main ), 'utf8' );
	wikitext += '\n\n});';

	wikitext = wikitext.replace( /<\/?nowiki>/g, '' )
		.replace( /import [^\n]*\n/g, '' )
		.replace( /^export /gm, '' )
		.replace( /^[^\n]*require\([^\n]*\n/gm, '' );
	return `// <nowiki>\n\n${ wikitext }\n\n// </nowiki>`;
}

/**
 * Installing takes much longer than the rest of the deploy, so only do it when package-lock.json is newer than the installed packages. npm writes node_modules/.package-lock.json at the end of each install.
 *
 * @param {string} folder
 * @return {boolean}
 */
function needsInstall( folder ) {
	const installed = path.join( folder, 'node_modules', '.package-lock.json' );
	return !fs.existsSync( installed ) || fs.statSync( installed ).mtimeMs < fs.statSync( path.join( folder, 'package-lock.json' ) ).mtimeMs;
}

function bundle( folder, { build, main } ) {
	console.log( `Building ${ path.basename( folder ) }...` );
	if ( needsInstall( folder ) ) {
		execSync( 'npm ci', { cwd: folder, stdio: 'inherit' } );
	}
	execSync( build, { cwd: folder, stdio: 'inherit' } );
	const text = fs.readFileSync( path.join( folder, main ), 'utf8' );
	return `// <nowiki>\n\n// === Compiled with esbuild and Novem Linguae's deploy.js script ======================\n\n${ text }\n\n// </nowiki>`;
}

/**
 * @param {string} root
 * @param {Object} config
 * @param {string|null} name Only build this project, or this script in a "copy" project. null builds everything.
 * @return {{title: string, text: string}[]}
 */
function buildPages( root, config, name ) {
	const wantedScript = name === null || Object.keys( config.projects ).includes( name ) ? null : name.replace( /\.js$/, '' ) + '.js';
	const pages = [];
	for ( const [ projectName, project ] of Object.entries( config.projects ) ) {
		if ( name !== null && !wantedScript && name !== projectName ) {
			continue;
		}
		const folder = path.join( root, projectName );
		if ( project.type === 'copy' ) {
			const source = path.join( folder, project.source );
			for ( const fileName of listJsFiles( source ) ) {
				if ( !wantedScript || wantedScript === fileName ) {
					pages.push( { title: config.pageTitlePrefix + fileName, text: fs.readFileSync( path.join( source, fileName ), 'utf8' ) } );
				}
			}
		} else if ( !wantedScript ) {
			const text = project.type === 'bundle' ? bundle( folder, project ) : concatenate( folder, project );
			pages.push( { title: project.pageTitle || `${ config.pageTitlePrefix }${ projectName }.js`, text } );
		}
	}
	if ( !pages.length ) {
		throw new Error( `Nothing to deploy for "${ name }". Use a project name (${ Object.keys( config.projects ).join( ', ' ) }) or the name of a script in SingleFileScripts.` );
	}
	return pages;
}

/**
 * @param {string} root
 * @param {string} commitLinkPrefix
 * @param {boolean} pulled Whether deploy.js made sure this is the latest master
 * @return {string}
 */
function buildEditSummary( root, commitLinkPrefix, pulled ) {
	const hash = git( root, 'rev-parse', 'HEAD' );
	const shortHash = hash.slice( 0, 8 );
	// Commits that were never pushed don't have a page on GitHub to link to
	const isPushed = pulled || git( root, 'branch', '--remotes', '--contains', 'HEAD' ) !== '';
	let summary = `Deploy ${ isPushed ? `[[${ commitLinkPrefix }${ hash }|${ shortHash }]]` : shortHash }`;
	if ( !pulled ) {
		summary += ` from branch ${ git( root, 'branch', '--show-current' ) || '(none)' }`;
		if ( git( root, 'status', '--porcelain' ) ) {
			summary += ' with uncommitted changes';
		}
	}
	return `${ summary } (deploy.js)`;
}

/** Makes an API client that keeps the login cookies between requests. */
function makeApi( apiUrl ) {
	const cookies = new Map();
	return async function api( data ) {
		const response = await fetch( apiUrl, {
			method: 'POST',
			redirect: 'error',
			headers: {
				'Content-Type': 'application/x-www-form-urlencoded',
				'User-Agent': USER_AGENT,
				...( cookies.size ? { Cookie: Array.from( cookies, ( [ name, value ] ) => `${ name }=${ value }` ).join( '; ' ) } : {} )
			},
			body: new URLSearchParams( { ...data, format: 'json', formatversion: '2' } )
		} );
		if ( !response.ok ) {
			throw new Error( `API HTTP error: ${ response.status } ${ response.statusText }` );
		}
		for ( const cookie of response.headers.getSetCookie() ) {
			const pair = cookie.split( ';', 1 )[ 0 ];
			const separator = pair.indexOf( '=' );
			if ( separator > 0 ) {
				cookies.set( pair.slice( 0, separator ), pair.slice( separator + 1 ) );
			}
		}
		const result = await response.json();
		if ( result.error ) {
			throw new Error( `API error: ${ JSON.stringify( result.error ) }` );
		}
		return result;
	};
}

/**
 * @param {Function} api
 * @param {Object} credentials
 * @return {Promise<string>} CSRF token
 */
async function logIn( api, credentials ) {
	const loginToken = ( await api( { action: 'query', meta: 'tokens', type: 'login' } ) ).query?.tokens?.logintoken;
	if ( !loginToken ) {
		throw new Error( 'API did not return a login token' );
	}
	const login = await api( {
		action: 'login',
		lgname: credentials.WIKIPEDIA_USERNAME,
		lgpassword: credentials.WIKIPEDIA_PASSWORD,
		lgtoken: loginToken
	} );
	if ( login.login?.result !== 'Success' ) {
		throw new Error( `Login failed: ${ JSON.stringify( login.login ) }` );
	}
	const csrfToken = ( await api( { action: 'query', meta: 'tokens', type: 'csrf' } ) ).query?.tokens?.csrftoken;
	if ( !csrfToken || csrfToken === '+\\' ) {
		throw new Error( 'API did not return a valid CSRF token' );
	}
	return csrfToken;
}

/**
 * MediaWiki changes CRLF to LF and trims trailing whitespace when it saves a text page (TextContent::normalizeLineEndings()), so do the same before comparing local files to onwiki pages.
 *
 * @param {string} text
 * @return {string}
 */
function normalizeContent( text ) {
	// These are the characters PHP's rtrim() removes. JavaScript's trimEnd() removes more, such as non-breaking spaces.
	// eslint-disable-next-line no-control-regex
	return text.replace( /\r\n?/g, '\n' ).replace( /[ \t\n\r\0\x0B]+$/, '' );
}

/**
 * Get the latest revision of several pages.
 *
 * @param {Function} api
 * @param {string[]} titles
 * @return {Promise<Map<string, Object|null>>} Title to { content, user, timestamp, comment }, or to null if the page doesn't exist
 */
async function getCurrentRevisions( api, titles ) {
	const revisions = new Map();
	// The API allows 50 titles per query
	for ( let i = 0; i < titles.length; i += 50 ) {
		const batch = titles.slice( i, i + 50 );
		const result = await api( {
			action: 'query',
			prop: 'revisions',
			rvprop: 'content|user|timestamp|comment',
			rvslots: 'main',
			titles: batch.join( '|' )
		} );
		// The API may return a title in a different form than we asked for, such as with underscores changed to spaces
		const requestedTitle = new Map( ( result.query?.normalized || [] ).map( ( { from, to } ) => [ to, from ] ) );
		for ( const page of result.query?.pages || [] ) {
			const revision = page.revisions?.[ 0 ];
			const content = revision?.slots?.main?.content;
			if ( page.missing || typeof content === 'string' ) {
				revisions.set( requestedTitle.get( page.title ) || page.title, page.missing ? null : { ...revision, content } );
			}
		}
		for ( const title of batch ) {
			if ( !revisions.has( title ) ) {
				throw new Error( `API did not return the content of ${ title }` );
			}
		}
	}
	return revisions;
}

function describeChange( title, revision ) {
	if ( !revision ) {
		return `  New      ${ title }`;
	}
	const lastEdit = `last edit ${ revision.timestamp } by ${ revision.user }: ${ revision.comment || '(no summary)' }`;
	// A change made directly onwiki would be overwritten, so make it stand out. publish.php and publish.js are older names of the deploy script.
	const warning = /\b(deploy\.js|publish\.(js|php))\)?$/.test( revision.comment || '' ) ? '' : '\n           WARNING: the last edit was not made by the deploy script. If its changes aren\'t in git, get them from the page history, because this deploy overwrites them.';
	return `  Changed  ${ title }\n           ${ lastEdit }${ warning }`;
}

/**
 * Saves the pages one at a time, not in parallel, per https://www.mediawiki.org/wiki/API:Etiquette. If one fails, the rest are still attempted.
 *
 * If deploys ever get the "ratelimited" API error, one option is to give the bot password the noratelimit right: at Special:BotPasswords, tick the "High-volume (bot) access" grant. This works because the account is an admin, and admins have noratelimit on enwiki. A bot password only gets the rights that are in both the account's groups and the bot password's grants.
 *
 * @param {Function} api
 * @param {string} csrfToken
 * @param {{title: string, text: string}[]} pages
 * @param {string} summary
 * @return {Promise<number>} How many edits failed
 */
async function savePages( api, csrfToken, pages, summary ) {
	let failureCount = 0;
	for ( const { title, text } of pages ) {
		try {
			const result = await api( { action: 'edit', title, text, summary, assert: 'user', token: csrfToken } );
			if ( result.edit?.result !== 'Success' ) {
				throw new Error( `Edit failed: ${ JSON.stringify( result.edit ) }` );
			}
			// "No change" can still happen if MediaWiki transforms the text on save in a way normalizeContent() doesn't, such as replacing ~~~~ outside of <nowiki>
			console.log( `${ result.edit.nochange ? 'No change' : 'Updated  ' }  ${ title }` );
		} catch ( error ) {
			console.error( `Failed     ${ title }: ${ error.message }` );
			failureCount++;
		}
	}
	return failureCount;
}

async function publish() {
	const options = parseArgs( process.argv.slice( 2 ) );
	const config = readConfig( ROOT );
	const credentials = options.dryRun ? null : readCredentials( ROOT );
	const summary = buildEditSummary( ROOT, config.commitLinkPrefix, options.pull );
	const pages = buildPages( ROOT, config, options.name );

	// Skip pages that already match. Saving them would be a null edit, and it's good to avoid null edits: each one counts against enwiki's linkpurge rate limit, which only allows 30 a minute (EditPage::internalAttemptSave() and UserRateLimitConstraint in MediaWiki core). A deploy of more than 30 unchanged pages would otherwise get rate limited.
	const api = makeApi( config.apiUrl );
	const revisions = await getCurrentRevisions( api, pages.map( ( { title } ) => title ) );
	const changedPages = pages.filter( ( { title, text } ) => {
		const revision = revisions.get( title );
		return !revision || normalizeContent( revision.content ) !== normalizeContent( text );
	} );
	const unchangedCount = pages.length - changedPages.length;
	if ( !changedPages.length ) {
		console.log( `Nothing to deploy. All ${ unchangedCount } pages checked are up to date.` );
		return;
	}

	console.log( `\nPages to save (${ unchangedCount } unchanged skipped):` );
	for ( const { title } of changedPages ) {
		console.log( describeChange( title, revisions.get( title ) ) );
	}
	console.log( `\nEdit summary: ${ summary }\n` );
	if ( options.dryRun ) {
		console.log( 'Dry run. Nothing was saved.' );
		return;
	}

	const csrfToken = await logIn( api, credentials );
	const failureCount = await savePages( api, csrfToken, changedPages, summary );
	if ( failureCount ) {
		throw new Error( `${ failureCount } of ${ changedPages.length } edits failed.` );
	}
	console.log( `Done. Saved ${ changedPages.length } page(s).` );
}

if ( require.main === module ) {
	publish().catch( ( error ) => {
		console.error( error.message );
		process.exitCode = 1;
	} );
}

module.exports = { parseArgs, readConfig, listJsFiles, buildPages, normalizeContent, getCurrentRevisions };
