const { loadScript } = require( './helpers/loadScript.js' );

const config = { wgAction: 'view', wgCurRevisionId: 100, wgNamespaceNumber: 0, wgPageName: 'Foo', wgArticleId: 42 };

function api( { wikitext, isReviewed = false } ) {
	return ( params ) => {
		if ( params.action === 'parse' ) {
			return { parse: { wikitext } };
		}
		return { query: { pages: [ { isreviewed: isReviewed } ] } };
	};
}

function keywords() {
	return $( '#DetectSNG' ).text().replace( 'SNG keywords: ', '' ).split( ', ' );
}

describe( 'DetectSNG', () => {
	test( 'lists SNG keywords found in an unreviewed article, ignoring template parameter names', async () => {
		await loadScript( 'DetectSNG', {
			html: '<div id="contentSub"></div>',
			config,
			apiGet: api( { wikitext: '{{Infobox|olympic games = no}}\nShe won the [[Pulitzer Prize]] and rode in the Vuelta a Espana.' } )
		} );
		expect( $( '#DetectSNG' ).text() ).toMatch( /^SNG keywords: / );
		// "Vuelta a España" is in the list with a diacritic. The script also searches for it without one.
		expect( keywords() ).toEqual( [ 'Pulitzer Prize', 'Vuelta a Espana' ] );
	} );

	test( 'only runs on reviewed articles if they are at AFD', async () => {
		await loadScript( 'DetectSNG', {
			html: '<div id="contentSub"></div>',
			config,
			apiGet: api( { wikitext: 'She won the Pulitzer Prize.', isReviewed: true } )
		} );
		expect( $( '#DetectSNG' ) ).toHaveLength( 0 );

		await loadScript( 'DetectSNG', {
			html: '<div id="contentSub"></div>',
			config,
			apiGet: api( { wikitext: '{{Article for deletion/dated|page=Foo}}\nShe won the Pulitzer Prize.', isReviewed: true } )
		} );
		expect( keywords() ).toContain( 'Pulitzer Prize' );
	} );

	// Known bug: "National Academy of Sciences" and "Royal Society" have custom regexes that skip these journal titles, but they are also in the plain keyword list, which matches them anyway.
	test.failing( 'does not match the journal "Proceedings of the National Academy of Sciences"', async () => {
		await loadScript( 'DetectSNG', {
			html: '<div id="contentSub"></div>',
			config,
			apiGet: api( { wikitext: 'She won the Pulitzer Prize. Published in Proceedings of the National Academy of Sciences.' } )
		} );
		expect( keywords() ).toEqual( [ 'Pulitzer Prize' ] );
	} );
} );
