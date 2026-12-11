const { loadScript, flush } = require( './helpers/loadScript.js' );

const html = '<form><input type="checkbox" id="mw-editpage-minoredit"></form>';

describe( 'CopiedOrTranslated', () => {
	test( 'adds an unticked "copied or translated" checkbox after the minor edit checkbox', async () => {
		await loadScript( 'CopiedOrTranslated', { html, oojsUi: true } );
		const $field = $( '#copied-or-translated-unticked' );
		expect( $field.prev().attr( 'id' ) ).toBe( 'mw-editpage-minoredit' );
		expect( $field.text() ).toContain( 'This content is copied or translated.' );
		expect( $field.find( 'input[type="checkbox"]' ).prop( 'checked' ) ).toBe( false );
	} );

	test( 'ticking the checkbox replaces it with a ticked one', async () => {
		await loadScript( 'CopiedOrTranslated', { html, oojsUi: true } );
		$( '#copied-or-translated-unticked input[type="checkbox"]' ).prop( 'checked', true ).trigger( 'change' );
		await flush();
		expect( $( '#copied-or-translated-unticked' ) ).toHaveLength( 0 );
		expect( $( '#copied-or-translated-ticked input[type="checkbox"]' ).prop( 'checked' ) ).toBe( true );
	} );

	// Known bug: $( 'This content is ' ) is parsed as a CSS selector, not as text, so the label is an empty jQuery object and the "copied" and "translated" options never reach the page.
	test.failing( 'the ticked checkbox offers "copied" and "translated" options', async () => {
		await loadScript( 'CopiedOrTranslated', { html, oojsUi: true } );
		$( '#copied-or-translated-unticked input[type="checkbox"]' ).prop( 'checked', true ).trigger( 'change' );
		await flush();
		expect( $( '#copied-or-translated-ticked' ).text() ).toContain( 'This content is copied or translated.' );
	} );
} );
