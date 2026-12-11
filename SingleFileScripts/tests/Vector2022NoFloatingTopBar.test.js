const { loadScript } = require( './helpers/loadScript.js' );

describe( 'Vector2022NoFloatingTopBar', () => {
	test( 'hides the sticky header in Vector 2022', async () => {
		await loadScript( 'Vector2022NoFloatingTopBar', { config: { skin: 'vector-2022' } } );
		expect( $( 'style' ).text() ).toContain( '#vector-sticky-header { display: none; }' );
	} );

	test( 'does nothing in other skins', async () => {
		await loadScript( 'Vector2022NoFloatingTopBar', { config: { skin: 'vector' } } );
		expect( $( 'style' ).text() ).not.toContain( '#vector-sticky-header' );
	} );
} );
