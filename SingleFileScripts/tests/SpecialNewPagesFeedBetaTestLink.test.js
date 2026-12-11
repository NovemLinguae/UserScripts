const { loadScript } = require( './helpers/loadScript.js' );

describe( 'SpecialNewPagesFeedBetaTestLink', () => {
	test( 'adds a link to the new pages feed to the main menu', async () => {
		await loadScript( 'SpecialNewPagesFeedBetaTestLink', { html: '<div id="p-navigation"><ul></ul></div>' } );
		const $link = $( '#p-navigation a' ).filter( ( i, a ) => $( a ).text() === 'New pages feed (beta)' );
		expect( $link.attr( 'href' ) ).toBe( '/wiki/Special:NewPagesFeed' );
	} );

	test( 'adds a link to the old new pages feed to the main menu', async () => {
		await loadScript( 'SpecialNewPagesFeedBetaTestLink', { html: '<div id="p-navigation"><ul></ul></div>' } );
		const $link = $( '#p-navigation a' ).filter( ( i, a ) => $( a ).text() === 'New pages feed (old)' );
		expect( $link.attr( 'href' ) ).toBe( '/wiki/Special:NewPagesFeed?pagetriage_ui=old' );
	} );
} );
