/* global __dirname, process */
/* eslint-disable security/detect-non-literal-fs-filename, es-x/no-optional-chaining */

// Writes each file in src/ to its own page onwiki, as-is. src/Foo.js is written to User:Novem Linguae/Scripts/Foo.js.
//
// Usage:
//   node deploy.js --all                            Deploy every script, one at a time
//   node deploy.js --name=Foo                       Deploy only src/Foo.js. The .js is optional.
//   node deploy.js --all --editSummary="Fix a bug"  Edit summary is "Fix a bug (deploy.js)". Without this option, it is "deploy.js".
//   npm run deploy -- --name=Foo --editSummary="Fix a bug"
// Exactly one of --all or --name is required.

const fs = require( 'fs' );
const path = require( 'path' );

const USER_AGENT = 'NovemLinguaeDeployScript/1.0 (wikipedia:en; User:Novem Linguae) SingleFileScripts deploy.js. Writes .js files to .js pages onwiki.';
const DELAY_BETWEEN_EDITS_MS = 1000;
const USAGE = 'Usage: node deploy.js (--all | --name=ScriptName) [--editSummary="Your edit summary"]';

/**
 * @param {string[]} args Command line arguments, without the node and script paths
 * @return {{editSummary: string, name: string|null}} name is null when deploying all scripts
 */
function parseArgs( args ) {
	const options = { editSummary: '', name: null };
	let all = false;
	for ( const arg of args ) {
		if ( arg === '--all' ) {
			all = true;
			continue;
		}
		const match = arg.match( /^--(editSummary|name)=(.*)$/s );
		if ( !match ) {
			throw new Error( `Unknown argument: ${ arg }\n${ USAGE }` );
		}
		const [ , key, value ] = match;
		options[ key ] = value.trim();
	}
	if ( options.name === '' ) {
		throw new Error( `--name= needs a script name, such as --name=DetectSNG\n${ USAGE }` );
	}
	if ( all && options.name !== null ) {
		throw new Error( `Use --all or --name, not both.\n${ USAGE }` );
	}
	if ( !all && options.name === null ) {
		throw new Error( `Use --all to deploy every script, or --name=ScriptName to deploy one.\n${ USAGE }` );
	}
	return options;
}

/**
 * @param {string} editSummary What the user typed after --editSummary=, or an empty string
 * @return {string}
 */
function buildEditSummary( editSummary ) {
	return editSummary ? `${ editSummary } (deploy.js)` : 'deploy.js';
}

/**
 * @param {string} sourceFolder Absolute path of the folder with the scripts
 * @param {string|null} name Only deploy this script. With or without .js.
 * @return {string[]} File names, such as [ 'DetectSNG.js' ]
 */
function getFileNames( sourceFolder, name ) {
	const fileNames = fs.readdirSync( sourceFolder ).filter( ( fileName ) => fileName.endsWith( '.js' ) ).sort();
	if ( name === null ) {
		return fileNames;
	}
	const fileName = name.endsWith( '.js' ) ? name : name + '.js';
	if ( !fileNames.includes( fileName ) ) {
		throw new Error( `No script named ${ fileName } in ${ sourceFolder }. Scripts: ${ fileNames.join( ', ' ) }` );
	}
	return [ fileName ];
}

function readConfig() {
	const config = JSON.parse( fs.readFileSync( path.join( __dirname, 'deploy.config.json' ), 'utf8' ) );
	for ( const key of [ 'WIKIPEDIA_API_URL', 'PAGE_TITLE_PREFIX', 'SOURCE_FOLDER_PATH', 'WIKIPEDIA_USERNAME', 'WIKIPEDIA_PASSWORD' ] ) {
		if ( typeof config[ key ] !== 'string' || !config[ key ] ) {
			throw new Error( `Missing or invalid configuration in deploy.config.json: ${ key }. See deploy.config.example.json.` );
		}
	}
	return config;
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
			body: new URLSearchParams( { ...data, format: 'json' } )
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

async function logIn( api, config ) {
	const loginToken = ( await api( { action: 'query', meta: 'tokens', type: 'login' } ) ).query?.tokens?.logintoken;
	if ( !loginToken ) {
		throw new Error( 'API did not return a login token' );
	}
	const login = await api( {
		action: 'login',
		lgname: config.WIKIPEDIA_USERNAME,
		lgpassword: config.WIKIPEDIA_PASSWORD,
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
 * Get the current content of several pages. Pages that don't exist are left out of the result.
 *
 * @param {Function} api
 * @param {string[]} titles
 * @return {Promise<Map<string, string>>} Title to content
 */
async function getCurrentContents( api, titles ) {
	const contents = new Map();
	// The API allows 50 titles per query
	for ( let i = 0; i < titles.length; i += 50 ) {
		const result = await api( {
			action: 'query',
			prop: 'revisions',
			rvprop: 'content',
			rvslots: 'main',
			formatversion: '2',
			titles: titles.slice( i, i + 50 ).join( '|' )
		} );
		// The API may return a title in a different form than we asked for, such as with underscores changed to spaces
		const requestedTitle = new Map( ( result.query?.normalized || [] ).map( ( { from, to } ) => [ to, from ] ) );
		for ( const page of result.query?.pages || [] ) {
			const content = page.revisions?.[ 0 ]?.slots?.main?.content;
			if ( !page.missing && typeof content === 'string' ) {
				contents.set( requestedTitle.get( page.title ) || page.title, content );
			}
		}
	}
	return contents;
}

async function deploy() {
	const options = parseArgs( process.argv.slice( 2 ) );
	const config = readConfig();
	const sourceFolder = path.resolve( __dirname, config.SOURCE_FOLDER_PATH );
	const fileNames = getFileNames( sourceFolder, options.name );
	const summary = buildEditSummary( options.editSummary );

	const api = makeApi( config.WIKIPEDIA_API_URL );
	const csrfToken = await logIn( api, config );

	// Skip pages that already match. Saving them would be a null edit, and it's good to avoid null edits: each one counts against enwiki's linkpurge rate limit, which only allows 30 a minute (EditPage::internalAttemptSave() and UserRateLimitConstraint in MediaWiki core). A deploy of more than 30 unchanged pages would otherwise get rate limited.
	const titleOf = ( fileName ) => config.PAGE_TITLE_PREFIX + fileName;
	const currentContents = await getCurrentContents( api, fileNames.map( titleOf ) );
	const filesToEdit = [];
	for ( const fileName of fileNames ) {
		const localContent = fs.readFileSync( path.join( sourceFolder, fileName ), 'utf8' );
		const currentContent = currentContents.get( titleOf( fileName ) );
		if ( currentContent !== undefined && normalizeContent( currentContent ) === normalizeContent( localContent ) ) {
			console.log( `Unchanged  ${ titleOf( fileName ) }` );
		} else {
			filesToEdit.push( { fileName, localContent } );
		}
	}

	// One edit at a time, with a short pause between edits, per https://www.mediawiki.org/wiki/API:Etiquette.
	// If deploys ever get the "ratelimited" API error, one option is to give the bot password the noratelimit right: at Special:BotPasswords, tick the "High-volume (bot) access" grant. This works because the account is an admin, and admins have noratelimit on enwiki. A bot password only gets the rights that are in both the account's groups and the bot password's grants.
	const failures = [];
	for ( const [ index, { fileName, localContent } ] of filesToEdit.entries() ) {
		if ( index > 0 ) {
			await new Promise( ( resolve ) => {
				setTimeout( resolve, DELAY_BETWEEN_EDITS_MS );
			} );
		}
		const title = titleOf( fileName );
		try {
			const result = await api( {
				action: 'edit',
				title,
				text: localContent,
				summary,
				token: csrfToken
			} );
			if ( result.edit?.result !== 'Success' ) {
				throw new Error( `Edit failed: ${ JSON.stringify( result.edit ) }` );
			}
			// "No change" can still happen if MediaWiki transforms the text on save in a way normalizeContent() doesn't, such as replacing ~~~~ outside of <nowiki>
			console.log( `${ result.edit.nochange !== undefined ? 'No change' : 'Updated  ' }  ${ title }` );
		} catch ( error ) {
			console.error( `Failed     ${ title }: ${ error.message }` );
			failures.push( title );
		}
	}

	const unchangedCount = fileNames.length - filesToEdit.length;
	if ( failures.length ) {
		throw new Error( `${ failures.length } of ${ filesToEdit.length } edits failed. ${ unchangedCount } unchanged pages were skipped.` );
	}
	console.log( `Done. Edited ${ filesToEdit.length } and skipped ${ unchangedCount } unchanged, out of ${ fileNames.length } ${ fileNames.length === 1 ? 'script' : 'scripts' }. Edit summary: "${ summary }"` );
}

if ( require.main === module ) {
	deploy().catch( ( error ) => {
		console.error( error.message );
		process.exitCode = 1;
	} );
}

module.exports = { parseArgs, buildEditSummary, getFileNames, normalizeContent, getCurrentContents };
