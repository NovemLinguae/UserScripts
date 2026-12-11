const { loadScript, flush } = require( './helpers/loadScript.js' );

const html = '<div id="p-cactions"><ul></ul></div>';

describe( 'WatchlistAFD', () => {
	test( 'on a draft, "Watchlist AFD" watches the AFD page for 6 months', async () => {
		const { api, mw } = await loadScript( 'WatchlistAFD', {
			html,
			config: { wgNamespaceNumber: 118, wgPageName: 'Draft:Foo_bar' }
		} );
		$( '#WatchlistAFD' ).trigger( 'click' );
		await flush();
		expect( api.postWithToken ).toHaveBeenCalledWith( 'watch', {
			format: 'json',
			action: 'watch',
			expiry: '6 months',
			titles: 'Wikipedia:Articles for deletion/Foo_bar'
		} );
		expect( mw.notify ).toHaveBeenCalledWith( 'Added AFD to watchlist.' );
	} );

	test( 'on a user subpage, "Watchlist RFA" and "Watchlist SPI" watch the user\'s pages forever', async () => {
		const { api } = await loadScript( 'WatchlistAFD', {
			html,
			config: { wgNamespaceNumber: 3, wgPageName: 'User_talk:Example/Archive_1' }
		} );
		expect( $( '#WatchlistAFD' ) ).toHaveLength( 0 );
		$( '#WatchlistRFA' ).trigger( 'click' );
		$( '#WatchlistSPI' ).trigger( 'click' );
		await flush();
		expect( api.postWithToken ).toHaveBeenCalledWith( 'watch', { format: 'json', action: 'watch', titles: 'Wikipedia:Requests for adminship/Example' } );
		expect( api.postWithToken ).toHaveBeenCalledWith( 'watch', { format: 'json', action: 'watch', titles: 'Wikipedia:Sockpuppet investigations/Example' } );
	} );

	test( 'shows an error notification if watching fails', async () => {
		const { api, mw } = await loadScript( 'WatchlistAFD', {
			html,
			config: { wgNamespaceNumber: 0, wgPageName: 'Foo' }
		} );
		api.postWithToken.mockRejectedValue( new Error( 'permissiondenied' ) );
		// The click handler rethrows the error after notifying the user, so call it directly instead of with .trigger(), to catch that
		const clickHandler = $._data( $( '#WatchlistAFD' )[ 0 ], 'events' ).click[ 0 ].handler;
		await expect( clickHandler() ).rejects.toThrow( 'permissiondenied' );
		expect( mw.notify ).toHaveBeenCalledWith( 'WatchlistAFD error: permissiondenied', { type: 'error' } );
	} );
} );
