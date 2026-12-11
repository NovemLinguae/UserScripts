const { loadScript } = require( './helpers/loadScript.js' );

const html = '<div id="p-tb"><ul></ul></div><textarea id="wpTextbox1"></textarea><input id="wpSummary">';

describe( 'Titlecaseconverter', () => {
	afterEach( () => {
		delete window.TitleCaseConverterUnitTests;
	} );

	test( 'the toolbox link converts citation titles in the edit box to title case', async () => {
		await loadScript( 'Titlecaseconverter', { html } );
		$( '#wpTextbox1' ).val( 'Intro.<ref>{{cite web|title=work on second phase of MRT system ahead of schedule|url=https://example.com}}</ref> Not a ref|title=leave me alone|.' );
		$( '#p-tb a' )[ 0 ].click();
		expect( $( '#wpTextbox1' ).val() ).toBe( 'Intro.<ref>{{cite web|title=Work on Second Phase of MRT System Ahead of Schedule|url=https://example.com}}</ref> Not a ref|title=leave me alone|.' );
		expect( $( '#wpSummary' ).val() ).toBe( 'Converted reference titles to title case per [[MOS:CT]]' );
	} );

	test( 'passes its own built-in unit tests', async () => {
		const consoleLog = jest.spyOn( console, 'log' ).mockImplementation( () => {} );
		window.TitleCaseConverterUnitTests = true;
		await loadScript( 'Titlecaseconverter', { html } );
		const messages = consoleLog.mock.calls.map( ( args ) => args.join( ' ' ) );
		consoleLog.mockRestore();
		expect( messages ).toEqual( [ '[Titlecaseconverter.js] All unit tests passed. Yay.' ] );
	} );

	test( 'alerts when the page has no toolbox', async () => {
		window.alert = jest.fn();
		await loadScript( 'Titlecaseconverter', { html: '<textarea id="wpTextbox1"></textarea>' } );
		expect( window.alert ).toHaveBeenCalledWith( 'Error: Sidebar section not found!' );
	} );
} );
