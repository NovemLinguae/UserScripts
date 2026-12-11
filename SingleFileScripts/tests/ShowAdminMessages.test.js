const { loadScript } = require( './helpers/loadScript.js' );

describe( 'ShowAdminMessages', () => {
	test( 'adds CSS that shows and highlights each kind of hidden message', async () => {
		await loadScript( 'ShowAdminMessages' );
		const css = $( 'style' ).text();
		for ( const className of [ 'sysop-show', 'checkuser-show', 'abusefilter-show', 'abusefilter-helper-show', 'patroller-show', 'templateeditor-show', 'extendedmover-show' ] ) {
			expect( css ).toContain( 'div.' + className );
		}
		expect( css ).toContain( 'background: yellow;' );
	} );

	test( 'keeps the right display value for each element type', async () => {
		await loadScript( 'ShowAdminMessages' );
		const css = $( 'style' ).text();
		expect( css ).toMatch( /table\.extendedmover-show \{\s*display: table !important;/ );
		expect( css ).toMatch( /li\.extendedmover-show \{\s*display: list-item !important;/ );
		expect( css ).toMatch( /span\.extendedmover-show \{\s*display: inline !important;/ );
	} );
} );
