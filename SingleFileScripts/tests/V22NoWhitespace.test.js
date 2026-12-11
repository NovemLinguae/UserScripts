const { loadScript } = require( './helpers/loadScript.js' );

describe( 'V22NoWhitespace', () => {
	test( 'removes the left and right whitespace in Vector 2022', async () => {
		await loadScript( 'V22NoWhitespace', { config: { skin: 'vector-2022' } } );
		const css = $( 'style' ).text();
		expect( css ).toContain( '.mw-page-container-inner' );
		expect( css ).toContain( 'max-width: unset;' );
	} );

	test( 'does nothing in other skins', async () => {
		await loadScript( 'V22NoWhitespace', { config: { skin: 'timeless' } } );
		expect( $( 'style' ) ).toHaveLength( 0 );
	} );
} );
