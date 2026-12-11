const { loadScript, flush } = require( './helpers/loadScript.js' );

const html = `
	<div id="mw-content-text">
		<span class="history-user" id="registered"><a class="mw-userlink"><bdi>Vandal</bdi></a> <span class="mw-usertoollinks">(<a>talk</a> | <a>contribs</a>)</span></span>
		<span class="history-user" id="ip"><a class="mw-userlink mw-anonuserlink"><bdi>192.0.2.1</bdi></a> <span class="mw-usertoollinks">(<a>talk</a>)</span></span>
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

function link( userId, text ) {
	return $( `#${ userId } .mw-usertoollinks a` ).filter( ( i, a ) => $( a ).text() === text );
}

describe( 'QuickVandalBlock', () => {
	test( 'adds "indef" to registered users and "31h" and "proxy" to IPs', async () => {
		await load();
		expect( $( '#registered .mw-usertoollinks' ).text() ).toBe( '(talk | contribs | indef)' );
		expect( $( '#ip .mw-usertoollinks' ).text() ).toBe( '(talk | 31h | proxy)' );
	} );

	test( '"31h" asks first, then blocks the IP for 31 hours and leaves a uw-vblock message in a dated section', async () => {
		const { api, mw } = await load();
		link( 'ip', '31h' ).trigger( 'click' );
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

	// Possible bug: .prevAll() returns the a.mw-userlink itself, and .find() only looks inside it, so '.mw-userlink bdi' never matches. Check this against the HTML of a live diff before fixing.
	test.failing( '"indef" finds the username of a registered user', async () => {
		const { api } = await load();
		link( 'registered', 'indef' ).trigger( 'click' );
		await flush();
		expect( api.postWithToken ).toHaveBeenCalledWith( 'csrf', expect.objectContaining( { action: 'block', user: 'Vandal', expiry: 'never' } ) );
	} );
} );
