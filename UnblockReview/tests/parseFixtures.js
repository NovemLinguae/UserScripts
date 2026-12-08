/* global __dirname, process */
'use strict';

const fs = require( 'fs' );
const path = require( 'path' );

const endpoint = 'https://en.wikipedia.org/w/api.php';
const fixturePath = path.join( __dirname, 'fixtures', 'parse-responses.json' );
const cases = [
	[ 'plain', 'Please reconsider my block.' ],
	[ 'link', 'Please read [[Help:Contents|the guide]].' ],
	[ 'ping', '{{ping|Example}} Please reconsider.' ],
	[ 'template-link', 'Please review {{tl|request edit}}.' ],
	[ 'paragraph', '<small>Please reconsider.</small>{{pb}}\nI will follow the rules.' ],
	[ 'request-basic', '<small>Sample form note.</small>{{pb}}\n\'\'\'\'\'Question one?\'\'\'\'\'{{pb}}\nI reverted an edit I believed was vandalism.{{pb}}\n\'\'\'\'\'Question two?\'\'\'\'\'{{pb}}\nI will check sources before reverting again.' ],
	[ 'request-nested-markup', '\'\'Sample request\'\' with a [[Help:Contents|guide link]].{{pb}}\n* First point\n* Second point {{ping|Example}}' ],
	[ 'request-username-parameter', '{{u|Example}} I used a second account by mistake and have stopped.' ],
	[ 'complete-basic', '{{unblock|reason=Please reconsider my block.}}' ],
	[ 'complete-nested', '{{unblock|reason=Please see [[Help:Contents|the guide]] and {{ping|Example}}.}}' ],
	[ 'complete-username', '{{unblock-un|1=ExampleNewName|reason=I will follow the rules.}}' ],
	[ 'complete-on-hold', '{{Unblock on hold|1=ExampleAdmin|2=Please reconsider my block.|3=ExampleReviewer}}' ],
	[ 'complete-paused', '{{unblock|reason=Please reconsider my block.|idletimestamp=20261119101555}}' ]
];

function requestFor( text ) {
	return {
		action: 'parse',
		format: 'json',
		formatversion: 2,
		prop: 'text',
		parser: 'parsoid',
		title: 'User talk:Example',
		disablelimitreport: 1,
		text: text
	};
}

function requestKey( request ) {
	return JSON.stringify( Object.keys( request ).sort().map( ( key ) => [ key, request[ key ] ] ) );
}

async function getRecordedParseResponse( request ) {
	const fixtures = JSON.parse( fs.readFileSync( fixturePath, 'utf8' ) );
	const matches = fixtures.filter( ( fixture ) => requestKey( fixture.request ) === requestKey( request ) );
	if ( matches.length !== 1 ) {
		throw new Error( 'Expected exactly one recorded parse fixture for the supplied request; found ' + matches.length );
	}
	return matches[ 0 ].response;
}

async function recordParseFixtures( fetchImpl ) {
	const fixtures = [];
	for ( const [ name, text ] of cases ) {
		if ( fixtures.length ) {
			await new Promise( ( resolve ) => {
				setTimeout( resolve, 10000 );
			} );
		}
		const request = requestFor( text );
		const response = await fetchImpl( endpoint, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/x-www-form-urlencoded',
				'User-Agent': 'UnblockReview-fixture-recorder/1.0 (MediaWiki userscript tests)'
			},
			body: new URLSearchParams( request )
		} );
		if ( !response.ok ) {
			throw new Error( 'MediaWiki parse request failed for ' + name + ': HTTP ' + response.status );
		}
		const data = await response.json();
		if ( data.error ) {
			throw new Error( 'MediaWiki parse request failed for ' + name + ': ' + JSON.stringify( data.error ) );
		}
		if ( !data.parse || typeof data.parse.text !== 'string' || !data.parse.text ) {
			throw new Error( 'MediaWiki parse request returned no HTML for ' + name );
		}
		fixtures.push( { name: name, request: request, response: data } );
	}
	return fixtures;
}

module.exports = { getRecordedParseResponse, recordParseFixtures, requestFor };

if ( require.main === module ) {
	if ( process.argv.length !== 3 || process.argv[ 2 ] !== '--record' ) {
		throw new Error( 'Use npm run record-parse-fixtures to record parse responses.' );
	}
	recordParseFixtures( fetch ).then( ( fixtures ) => {
		fs.writeFileSync( fixturePath, JSON.stringify( fixtures, null, '\t' ) + '\n' );
		console.log( 'Recorded ' + fixtures.length + ' MediaWiki parse fixtures.' );
	} ).catch( ( error ) => {
		console.error( error );
		process.exitCode = 1;
	} );
}
