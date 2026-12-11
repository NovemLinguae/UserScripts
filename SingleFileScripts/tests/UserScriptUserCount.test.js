const { loadScript } = require( './helpers/loadScript.js' );

function searchResponse( totalhits ) {
	return { query: { searchinfo: { totalhits } } };
}

describe( 'UserScriptUserCount', () => {
	test( 'on a user script page, searches for installs of that script and displays the count', async () => {
		const { api } = await loadScript( 'UserScriptUserCount', {
			html: '<div id="contentSub"></div>',
			config: { wgNamespaceNumber: 2, wgTitle: 'Example/Scripts/Foo_bar.js' },
			apiGet: searchResponse( 5 )
		} );
		expect( api.get ).toHaveBeenCalledWith( expect.objectContaining( {
			srsearch: '"Example/Scripts/Foo_bar" intitle:"common.js"',
			srnamespace: '2'
		} ) );
		const $notice = $( '.UserScriptUserCount' );
		expect( $notice.text() ).toContain( '5 users have installed this script.' );
		expect( $notice.find( 'a' ).attr( 'href' ) ).toContain( 'search=%22Example%2FScripts%2FFoo%20bar%22+intitle' );
	} );

	test( 'uses the singular when one user has installed the script', async () => {
		await loadScript( 'UserScriptUserCount', {
			html: '<div id="contentSub"></div>',
			config: { wgNamespaceNumber: 2, wgTitle: 'Example/Foo.js' },
			apiGet: searchResponse( 1 )
		} );
		expect( $( '.UserScriptUserCount' ).text() ).toContain( '1 user has installed this script.' );
	} );

	test( 'on the script list page, adds a count after each script link', async () => {
		const counts = { 'User:Novem Linguae/Scripts/A': 1, 'User:Novem Linguae/Scripts/B': 7 };
		await loadScript( 'UserScriptUserCount', {
			html: `
				<a id="a" href="https://en.wikipedia.org/wiki/User:Novem_Linguae/Scripts/A.js">A</a>
				<a id="b" href="https://en.wikipedia.org/wiki/User:Novem_Linguae/Scripts/B.js">B</a>
			`,
			config: { wgNamespaceNumber: 2, wgTitle: 'Novem Linguae/Templates/Scripts' },
			apiGet: ( params ) => {
				const title = params.srsearch.match( /^"(.+?)"/ )[ 1 ].replace( /_/g, ' ' );
				return searchResponse( counts[ title ] );
			}
		} );
		expect( $( '#a' ).next().text() ).toBe( '1 user' );
		expect( $( '#b' ).next().text() ).toBe( '7 users' );
	} );
} );
