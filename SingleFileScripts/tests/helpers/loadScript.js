// Runs one of the user scripts in src/ against a fresh jsdom page and a fresh mock-mediawiki `mw` and `$`, the way the browser would run it from a wiki page.

const fs = require( 'fs' );

/** Wait for jQuery ready callbacks, timers set to 0 ms, and the promise chains they start. */
async function flush( rounds = 10 ) {
	for ( let i = 0; i < rounds; i++ ) {
		await new Promise( ( resolve ) => {
			setTimeout( resolve, 0 );
		} );
	}
}

/**
 * @param {string} scriptName File name in src/, without .js
 * @param {Object} [options]
 * @param {Object} [options.config] Values for mw.config, such as { wgPageName: 'Foo', wgAction: 'view' }
 * @param {string} [options.html] HTML to put in <body> before the script runs
 * @param {Object|Function} [options.apiGet] Response for every mw.Api#get call, or a function that takes the query params and returns the response
 * @param {boolean} [options.oojsUi] Load the real OOjs UI library, for scripts that build OOUI widgets
 * @param {string[]} [options.expose] Names of top level classes or functions in the script to return, so tests can call them directly
 * @param {Function} [options.beforeRun] Called with `mw` after mocks are set up and before the script runs, to adjust mocks
 * @return {Promise<Object>} { mw, $, api, ...exposed }
 */
async function loadScript( scriptName, options = {} ) {
	const { config = {}, html = '', apiGet = {}, oojsUi = false, expose = [], beforeRun } = options;

	// Re-require mock-mediawiki so that each script gets its own mw.config, mw.hook, etc.
	jest.isolateModules( () => {
		require( 'mock-mediawiki' );
	} );
	const mw = global.mw;
	const $ = global.$;

	// Fresh page. Replacing <body> also drops event listeners that earlier scripts attached to it.
	document.documentElement.className = '';
	document.head.innerHTML = '';
	const body = document.createElement( 'body' );
	body.innerHTML = html;
	document.body.replaceWith( body );

	mw.config.set( config );

	// Real mw.loader.using() rejects modules that aren't registered, and none are registered here
	mw.loader.using = jest.fn( () => $.Deferred().resolve().promise() );
	mw.loader.getState = jest.fn( () => null );
	mw.notify = jest.fn();

	// No network access in tests. Every `new mw.Api()` returns this object.
	const api = {
		get: jest.fn( ( params ) => Promise.resolve( typeof apiGet === 'function' ? apiGet( params ) : apiGet ) ),
		post: jest.fn( () => Promise.resolve( {} ) ),
		postWithToken: jest.fn( () => Promise.resolve( {} ) ),
		postWithEditToken: jest.fn( () => Promise.resolve( {} ) )
	};
	mw.Api = jest.fn( () => api );

	// OOjs UI can only be loaded once per test file. It uses the global $ when it runs, so it works with each new jQuery.
	if ( oojsUi && !global.OO ) {
		global.OO = require( 'oojs' );
		require( 'oojs-ui' );
		require( 'oojs-ui/dist/oojs-ui-wikimediaui.js' );
	}

	if ( beforeRun ) {
		beforeRun( mw );
	}

	const scriptPath = require.resolve( '../../src/' + scriptName + '.js' );
	// The path is one of our own scripts in src/, not user input
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	const source = fs.readFileSync( scriptPath, 'utf8' );
	const returnStatement = '\n;return { ' + expose.map( ( name ) => `${ name }: ${ name }` ).join( ', ' ) + ' };';
	// Wrapping in a function keeps each script's top level const/class declarations from clashing with the next load
	// eslint-disable-next-line no-new-func
	const exposed = new Function( source + returnStatement )();

	await flush();

	return { mw, $, api, ...exposed };
}

module.exports = { loadScript, flush };
