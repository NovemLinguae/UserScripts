const { loadScript } = require( './helpers/loadScript.js' );

async function load( html = '' ) {
	// wgAction is not 'history' so that the script's 1 second polling timer doesn't start. The tests call the methods directly instead.
	return loadScript( 'BlockedUserHistory', {
		html,
		config: { wgAction: 'view' },
		expose: [ 'BlockedUserHistory' ]
	} );
}

describe( 'BlockedUserHistory', () => {
	afterEach( () => {
		window.history.replaceState( null, '', '/wiki/Main_Page' );
	} );

	test( 'only runs on history pages', async () => {
		const { BlockedUserHistory, mw } = await load();
		const script = new BlockedUserHistory();
		expect( script.shouldRunOnThisPage() ).toBe( false );
		mw.config.set( 'wgAction', 'history' );
		expect( script.shouldRunOnThisPage() ).toBe( true );
	} );

	test( 'adds a "Show only blocked users" link that shows 1000 revisions', async () => {
		const { BlockedUserHistory } = await load( '<div id="p-cactions"><ul></ul></div>' );
		window.history.replaceState( null, '', '/w/index.php?title=Foo&action=history&limit=50' );
		new BlockedUserHistory().addLinkOrHideBlocked();
		const $link = $( '#blocked-user-history a' );
		expect( $link.text() ).toBe( 'Show only blocked users' );
		expect( $link.attr( 'href' ) ).toBe( 'https://en.wikipedia.org/w/index.php?title=Foo&action=history&limit=1000&onlyShowBlocked=1' );
	} );

	test( 'with onlyShowBlocked=1 in the URL, hides revisions by users who are not blocked', async () => {
		const { BlockedUserHistory } = await load( `
			<ul>
				<li data-mw-revid="1" id="indef"><span class="history-user"><a class="user-blocked-indef">A</a></span></li>
				<li data-mw-revid="2" id="notblocked"><span class="history-user"><a>B</a></span></li>
				<li data-mw-revid="3" id="temp"><span class="history-user"><a class="user-blocked-temp">C</a></span></li>
			</ul>
		` );
		window.history.replaceState( null, '', '/w/index.php?title=Foo&action=history&onlyShowBlocked=1' );
		new BlockedUserHistory().addLinkOrHideBlocked();
		expect( $( '#indef' ).css( 'display' ) ).not.toBe( 'none' );
		expect( $( '#notblocked' ).css( 'display' ) ).toBe( 'none' );
		expect( $( '#temp' ).css( 'display' ) ).not.toBe( 'none' );
	} );
} );
