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

async function deploy() {
	const options = parseArgs( process.argv.slice( 2 ) );
	const config = readConfig();
	const sourceFolder = path.resolve( __dirname, config.SOURCE_FOLDER_PATH );
	const fileNames = getFileNames( sourceFolder, options.name );
	const summary = buildEditSummary( options.editSummary );

	const api = makeApi( config.WIKIPEDIA_API_URL );
	const csrfToken = await logIn( api, config );

	// One edit at a time, per https://www.mediawiki.org/wiki/API:Etiquette. Wait between edits, because enwiki rate limits the number of edits per minute, and a 31 page deploy without a delay can hit it.
	const failures = [];
	for ( const [ index, fileName ] of fileNames.entries() ) {
		if ( index > 0 ) {
			await new Promise( ( resolve ) => {
				setTimeout( resolve, DELAY_BETWEEN_EDITS_MS );
			} );
		}
		const title = config.PAGE_TITLE_PREFIX + fileName;
		try {
			const result = await api( {
				action: 'edit',
				title,
				text: fs.readFileSync( path.join( sourceFolder, fileName ), 'utf8' ),
				summary,
				token: csrfToken
			} );
			if ( result.edit?.result !== 'Success' ) {
				throw new Error( `Edit failed: ${ JSON.stringify( result.edit ) }` );
			}
			console.log( `${ result.edit.nochange !== undefined ? 'No change' : 'Updated  ' }  ${ title }` );
		} catch ( error ) {
			console.error( `Failed     ${ title }: ${ error.message }` );
			failures.push( title );
		}
	}

	if ( failures.length ) {
		throw new Error( `${ failures.length } of ${ fileNames.length } pages failed to deploy.` );
	}
	console.log( `Done. Deployed ${ fileNames.length } ${ fileNames.length === 1 ? 'script' : 'scripts' } with the edit summary "${ summary }".` );
}

if ( require.main === module ) {
	deploy().catch( ( error ) => {
		console.error( error.message );
		process.exitCode = 1;
	} );
}

module.exports = { parseArgs, buildEditSummary, getFileNames };
