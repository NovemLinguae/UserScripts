const { loadScript } = require( './helpers/loadScript.js' );

const html = '<div id="mw-content-text"></div>';

describe( 'TopicSubscriptionsTab', () => {
	test.each( [ 'Special:Watchlist', 'Special:TopicSubscriptions' ] )( 'adds Watchlist and Topic Subscriptions tabs on %s', async ( pageName ) => {
		await loadScript( 'TopicSubscriptionsTab', { html, config: { wgPageName: pageName } } );
		const hrefs = $( '.TopicSubscriptionsTab a' ).map( ( i, a ) => $( a ).attr( 'href' ) ).get();
		expect( hrefs ).toEqual( [ '/wiki/Special:Watchlist', '/wiki/Special:TopicSubscriptions' ] );
		expect( $( '.TopicSubscriptionsTab' ).next().attr( 'id' ) ).toBe( 'mw-content-text' );
	} );

	test( 'does nothing on other pages', async () => {
		await loadScript( 'TopicSubscriptionsTab', { html, config: { wgPageName: 'Special:RecentChanges' } } );
		expect( $( '.TopicSubscriptionsTab' ) ).toHaveLength( 0 );
	} );
} );
