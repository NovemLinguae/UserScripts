const { loadScript } = require( './helpers/loadScript.js' );

const html = '<div id="p-cactions"><ul></ul></div><h1 id="firstHeading">Foo</h1><div id="bodyContent"></div>';

async function openForm() {
	await loadScript( 'CentralNoticeHelper', { html } );
	$( '#central-notice-code-helper' ).trigger( 'click' );
}

describe( 'CentralNoticeHelper', () => {
	test( 'the More menu link opens a form with a sorted list of US states and Canadian provinces', async () => {
		await openForm();
		expect( $( '#firstHeading' ).text() ).toBe( 'CentralNotice Helper' );
		const options = $( '#bodyContent select' ).first().find( 'option' ).map( ( i, o ) => o.value ).get();
		expect( options ).toHaveLength( 63 );
		expect( options.slice( 0, 4 ) ).toEqual( [ 'AB', 'AK', 'AL', 'AR' ] );
	} );

	test( 'asks for a latitude or longitude if none was entered', async () => {
		await openForm();
		$( '#generate-code-button' ).trigger( 'click' );
		expect( $( '#central-notice-helper-result' ).text() ).toBe( 'Please enter a latitude or longitude.' );
	} );

	test( 'rejects a latitude or longitude that is not a number', async () => {
		await openForm();
		$( '[name="latitude-or-longitude"]' ).val( '</textarea><img src="x" onerror="alert( 1 )">' );
		$( '#generate-code-button' ).trigger( 'click' );
		expect( $( '#central-notice-helper-result' ).text() ).toBe( 'The latitude or longitude must be a number. For example, 36.5 or -120.5.' );
		expect( $( '#central-notice-helper-result' ).children() ).toHaveLength( 0 );
	} );

	test( 'generates HTML and JavaScript for the chosen region', async () => {
		await openForm();
		$( '#bodyContent select' ).first().val( 'CA' );
		$( '[name="where"]' ).val( 'east-of' );
		$( '[name="latitude-or-longitude"]' ).val( '-120.5' );
		$( '#generate-code-button' ).trigger( 'click' );
		const $textareas = $( '#central-notice-helper-result textarea' );
		expect( $textareas.eq( 0 ).val() ).toBe( '<div class="cnotice georegion georegion-CA-subregion" id="CA-subregion" dir="ltr">' );
		expect( $textareas.eq( 1 ).val() ).toContain( "if( region == 'CA' && Geo.lon <= -120.5 ) {" );
	} );
} );
