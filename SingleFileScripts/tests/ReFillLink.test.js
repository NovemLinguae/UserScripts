const { loadScript } = require( './helpers/loadScript.js' );

const html = '<div id="p-cactions"><ul></ul></div>';

describe( 'ReFillLink', () => {
	test( 'adds a reFill link to the More menu on an existing article', async () => {
		await loadScript( 'ReFillLink', {
			html,
			config: { wgArticleId: 123, wgNamespaceNumber: 0, wgPageName: 'Foo_&_Bar' }
		} );
		const $link = $( '#p-cactions a' );
		expect( $link.text() ).toBe( 'reFill' );
		expect( $link.attr( 'href' ) ).toBe( 'https://refill.toolforge.org/result.php?page=Foo_%26_Bar&defaults=y&nowatch=y&wiki=en' );
	} );

	test( 'does nothing on a page that does not exist', async () => {
		await loadScript( 'ReFillLink', {
			html,
			config: { wgArticleId: 0, wgNamespaceNumber: 0, wgPageName: 'Foo' }
		} );
		expect( $( '#p-cactions a' ) ).toHaveLength( 0 );
	} );

	test( 'does nothing on special pages', async () => {
		await loadScript( 'ReFillLink', {
			html,
			config: { wgArticleId: 5, wgNamespaceNumber: -1, wgPageName: 'Special:Watchlist' }
		} );
		expect( $( '#p-cactions a' ) ).toHaveLength( 0 );
	} );
} );
