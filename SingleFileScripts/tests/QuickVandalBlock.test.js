const { loadScript, flush } = require( './helpers/loadScript.js' );

// Based on the HTML of a real diff. The user link is a sibling of .mw-usertoollinks, with no .history-user wrapper.
const html = `
	<div id="mw-content-text">
		<div id="mw-diff-otitle2"><a href="/wiki/Special:Contributions/192.0.2.1" class="mw-userlink mw-anonuserlink"><bdi>192.0.2.1</bdi></a> <span class="mw-usertoollinks">(<a class="mw-usertoollinks-talk">talk</a> | <a class="mw-usertoollinks-block">block</a>)</span></div>
		<div id="mw-diff-ntitle2"><a href="/wiki/User:Vandal" class="mw-userlink userlink"><bdi>Vandal</bdi></a> <span class="mw-usertoollinks">(<a class="mw-usertoollinks-talk">talk</a> | <a class="mw-usertoollinks-contribs">contribs</a> | <a class="mw-usertoollinks-block">block</a>)</span>&nbsp;&nbsp;&nbsp;<span class="mw-rollback-link"><a>rollback</a></span><div class="mw-diff-usermetadata"><div class="mw-diff-usereditcount"><span>12</span> edits</div></div></div>
	</div>
`;

async function load() {
	const result = await loadScript( 'QuickVandalBlock', {
		html,
		config: { wgNamespaceNumber: 0, wgPageName: 'Foo' },
		apiGet: { query: { pages: [ { missing: true } ] } }
	} );
	result.mw.hook( 'wikipage.content' ).fire( $( '#mw-content-text' ) );
	window.confirm = jest.fn( () => true );
	return result;
}

function link( containerId, text ) {
	return $( `#${ containerId } .mw-usertoollinks a` ).filter( ( i, a ) => $( a ).text() === text );
}

describe( 'QuickVandalBlock', () => {
	test( 'adds "indef" to registered users and "31h" and "proxy" to IPs', async () => {
		await load();
		expect( $( '#mw-diff-ntitle2 .mw-usertoollinks' ).text() ).toBe( '(talk | contribs | block | indef)' );
		expect( $( '#mw-diff-otitle2 .mw-usertoollinks' ).text() ).toBe( '(talk | block | 31h | proxy)' );
	} );

	test.skip( '"31h" asks first, then blocks the IP for 31 hours and leaves a uw-vblock message in a dated section', async () => {
		const { api, mw } = await load();
		link( 'mw-diff-otitle2', '31h' ).trigger( 'click' );
		await flush();
		expect( window.confirm ).toHaveBeenCalledWith( 'Block 192.0.2.1?' );
		expect( api.postWithToken ).toHaveBeenCalledWith( 'csrf', expect.objectContaining( {
			action: 'block',
			user: '192.0.2.1',
			expiry: '31 hours',
			reason: '[[Wikipedia:Vandalism|Vandalism]]'
		} ) );
		const now = new Date();
		const sectionName = mw.config.get( 'wgMonthNames' )[ now.getMonth() + 1 ] + ' ' + now.getFullYear();
		expect( api.postWithToken ).toHaveBeenCalledWith( 'csrf', expect.objectContaining( {
			action: 'edit',
			title: 'User talk:192.0.2.1',
			appendtext: `\n\n== ${ sectionName } ==\n\n{{subst:uw-vblock|anon=yes|time=31 hours|sig=yes}}`
		} ) );
		expect( mw.notify ).toHaveBeenCalledWith( 'Notification sent.' );
	} );

	test.skip( '"indef" finds the username of a registered user and blocks them indefinitely', async () => {
		const { api } = await load();
		link( 'mw-diff-ntitle2', 'indef' ).trigger( 'click' );
		await flush();
		expect( api.postWithToken ).toHaveBeenCalledWith( 'csrf', expect.objectContaining( { action: 'block', user: 'Vandal', expiry: 'never' } ) );
	} );
} );
