/* eslint-disable security/detect-non-literal-fs-filename, jsdoc/check-tag-names */
/** @jest-environment node */
const fs = require( 'fs' );
const path = require( 'path' );
const { parseArgs, readConfig, buildPages, listJsFiles, normalizeContent, getCurrentRevisions } = require( '../publish.js' );

const root = path.join( __dirname, '..', '..' );

describe( 'deploy.projects.json', () => {
	const config = readConfig( root );

	test( 'source files exist', () => {
		for ( const [ name, project ] of Object.entries( config.projects ) ) {
			// A bundle's main file only exists after building
			const files = project.type === 'bundle' ? [ 'package-lock.json' ] : [ project.main, project.modules, project.source ];
			for ( const file of files.filter( Boolean ) ) {
				expect( [ name, file, fs.existsSync( path.join( root, name, file ) ) ] ).toEqual( [ name, file, true ] );
			}
		}
	} );

	test( 'every page title is used once', () => {
		const titles = Object.entries( config.projects ).flatMap( ( [ name, project ] ) => project.type === 'copy' ?
			listJsFiles( path.join( root, name, project.source ) ).map( ( fileName ) => config.pageTitlePrefix + fileName ) :
			[ project.pageTitle || `${ config.pageTitlePrefix }${ name }.js` ] );
		expect( titles.length ).toBeGreaterThan( 30 );
		expect( new Set( titles ).size ).toBe( titles.length );
	} );

	test( '--name can be a project, or a script with or without .js', () => {
		const titles = ( name ) => buildPages( root, config, name ).map( ( page ) => page.title );
		expect( titles( 'VoteCounter' ) ).toEqual( [ 'User:Novem Linguae/Scripts/VoteCounter.js' ] );
		expect( titles( 'DetectSNG' ) ).toEqual( [ 'User:Novem Linguae/Scripts/DetectSNG.js' ] );
		expect( titles( 'DetectSNG.js' ) ).toEqual( [ 'User:Novem Linguae/Scripts/DetectSNG.js' ] );
		expect( titles( 'SingleFileScripts' ).length ).toBeGreaterThan( 1 );
		expect( () => titles( 'Typo' ) ).toThrow( 'Nothing to deploy for "Typo"' );
	} );
} );

describe( 'parseArgs', () => {
	test( 'reads options', () => {
		expect( parseArgs( [] ) ).toEqual( { name: null, dryRun: false, pull: true } );
		expect( parseArgs( [ '--all' ] ) ).toEqual( { name: null, dryRun: false, pull: true } );
		expect( parseArgs( [ '--name=Foo', '--dry-run', '--no-pull' ] ) ).toEqual( { name: 'Foo', dryRun: true, pull: false } );
	} );

	test.each( [ [ [ '--all', '--name=Foo' ] ], [ [ '--name=' ] ], [ [ '--al' ] ], [ [ '--yes' ] ] ] )( 'rejects %j', ( args ) => {
		expect( () => parseArgs( args ) ).toThrow( 'Usage:' );
	} );
} );

test( 'normalizeContent ignores line ending style and trailing whitespace only', () => {
	expect( normalizeContent( 'a\r\nb \n\n' ) ).toBe( 'a\nb' );
	expect( normalizeContent( ' a\u00A0' ) ).toBe( ' a\u00A0' );
} );

test( 'getCurrentRevisions handles batches, missing pages, normalized titles and incomplete replies', async () => {
	const titles = Array.from( { length: 51 }, ( _, i ) => `User:A_b/${ i }.js` );
	const batchSizes = [];
	const api = async ( { titles: joined } ) => {
		const batch = joined.split( '|' );
		batchSizes.push( batch.length );
		return { query: {
			normalized: batch.map( ( from ) => ( { from, to: from.replace( '_', ' ' ) } ) ),
			pages: batch.map( ( title ) => title.endsWith( '/50.js' ) ?
				{ title: title.replace( '_', ' ' ), missing: true } :
				{ title: title.replace( '_', ' ' ), revisions: [ { slots: { main: { content: title } } } ] } )
		} };
	};
	const revisions = await getCurrentRevisions( api, titles );
	expect( batchSizes ).toEqual( [ 50, 1 ] );
	expect( revisions.get( titles[ 0 ] ).content ).toBe( titles[ 0 ] );
	expect( revisions.get( titles[ 50 ] ) ).toBeNull();
	await expect( getCurrentRevisions( async () => ( { query: { pages: [] } } ), [ 'X' ] ) ).rejects.toThrow( 'did not return the content of X' );
} );
