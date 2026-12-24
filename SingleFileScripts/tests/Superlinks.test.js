const { loadScript } = require( './helpers/loadScript.js' );

const articleHtml = `
	<div class="mw-indicators"></div>
	<ul>
		<li id="ca-nstab-main" class="selected"><a href="/wiki/Foo">Article</a></li>
		<li id="ca-talk"><a href="/wiki/Talk:Foo">Talk</a></li>
		<li id="ca-history"><a href="/w/index.php?title=Foo&action=history">View history</a></li>
	</ul>
`;

const articleConfig = {
	skin: 'vector',
	wgNamespaceNumber: 0,
	wgPageName: 'Foo',
	wgWikiID: 'enwiki',
	wgCategories: [],
	wgCanonicalSpecialPageName: false,
	wgRelevantUserName: null,
	wgUserGroups: [ '*', 'user' ],
	wgGlobalGroups: []
};

function linkTexts() {
	return $( '#superlinks-links a' ).map( ( i, a ) => $( a ).text() ).get();
}

describe( 'Superlinks', () => {
	test( 'on an article, adds links for history, logs, filters, talk, page notice, and the NPP flowchart', async () => {
		await loadScript( 'Superlinks', { html: articleHtml, config: articleConfig } );
		expect( $( '.mw-indicators #superlinks' ) ).toHaveLength( 1 );
		expect( linkTexts() ).toEqual( [ 'History', 'Log', 'Filter', 'Talk', 'Page Notice', 'NPP Flowchart' ] );
	} );

	test( 'clicking a link opens a panel, and clicking it again closes it', async () => {
		// jsdom doesn't do layout, so offsetParent is always null
		Object.defineProperty( HTMLElement.prototype, 'offsetParent', {
			get() {
				return this.parentNode;
			},
			configurable: true
		} );
		await loadScript( 'Superlinks', { html: articleHtml, config: articleConfig } );
		const $flowchart = $( '.superlinks-link-npp-flowchart' );
		$flowchart.trigger( 'click' );
		expect( $flowchart.hasClass( 'active' ) ).toBe( true );
		expect( $( '#superlinks-content img' ).attr( 'src' ) ).toBe( 'https://upload.wikimedia.org/wikipedia/commons/f/f4/NPP_flowchart.svg' );
		$flowchart.trigger( 'click' );
		expect( $( '#superlinks-window' ) ).toHaveLength( 0 );
		expect( $flowchart.hasClass( 'active' ) ).toBe( false );
		delete HTMLElement.prototype.offsetParent;
	} );

	test.each( [
		[ 'log', 'page' ],
		[ 'filter', 'wpSearchTitle' ]
	] )( 'the page title cannot add or override URL parameters in the %s panel', async ( link, parameter ) => {
		Object.defineProperty( HTMLElement.prototype, 'offsetParent', {
			get() {
				return this.parentNode;
			},
			configurable: true
		} );
		const wgPageName = 'Foo&title=User:Example/x&action=raw';
		await loadScript( 'Superlinks', { html: articleHtml, config: { ...articleConfig, wgPageName } } );
		$.fn.load = jest.fn();
		$( '.superlinks-link-' + link ).trigger( 'click' );
		const popoutUrl = $( '#superlinks-popout' ).attr( 'href' );
		const loadedUrl = $.fn.load.mock.calls[ 0 ][ 0 ].split( ' ' )[ 0 ];
		for ( const url of [ popoutUrl, loadedUrl ] ) {
			const params = new URL( url, 'https://en.wikipedia.org' ).searchParams;
			expect( params.getAll( 'title' ) ).toHaveLength( 1 );
			expect( params.get( 'title' ) ).toMatch( /^Special:/ );
			expect( params.has( 'action' ) ).toBe( false );
			expect( params.get( parameter ) ).toBe( wgPageName );
		}
		delete HTMLElement.prototype.offsetParent;
	} );

	test( 'on Special:Contributions, adds user links, including the ones for admins and checkusers', async () => {
		await loadScript( 'Superlinks', {
			html: '<div class="mw-indicators"></div>',
			config: {
				...articleConfig,
				wgNamespaceNumber: -1,
				wgPageName: 'Special:Contributions/Example',
				wgCanonicalSpecialPageName: 'Contributions',
				wgRelevantUserName: 'Example',
				wgUserGroups: [ '*', 'user', 'sysop', 'checkuser' ]
			}
		} );
		expect( linkTexts() ).toEqual( [ 'User', 'Talk', 'Deleted', 'Actions', 'Filter', 'Rights', 'Blocks', 'Restrictions', 'checks' ] );
	} );
} );
