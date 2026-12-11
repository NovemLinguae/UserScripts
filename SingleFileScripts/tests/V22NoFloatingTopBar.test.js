const { loadScript } = require( './helpers/loadScript.js' );

describe( 'V22NoFloatingTopBar', () => {
	test( 'hides the sticky header in Vector 2022', async () => {
		await loadScript( 'V22NoFloatingTopBar', { config: { skin: 'vector-2022' } } );
		expect( $( 'style' ).text() ).toContain( '#vector-sticky-header { display: none; }' );
	} );

	test( 'does nothing in other skins', async () => {
		await loadScript( 'V22NoFloatingTopBar', { config: { skin: 'vector' } } );
		expect( $( 'style' ).text() ).not.toContain( '#vector-sticky-header' );
	} );
} );
