const { loadScript } = require( './helpers/loadScript.js' );

const config = { wgAction: 'view', wgCurRevisionId: 100, wgNamespaceNumber: 0, wgPageName: 'Foo' };

describe( 'DetectPromo', () => {
	test( 'lists promotional words in the article prose, but not in references', async () => {
		await loadScript( 'DetectPromo', {
			html: '<div id="contentSub"></div>',
			config,
			apiGet: { parse: { wikitext: 'Foo is an [[award-winning]] and innovative company.<ref>Foo is world-class</ref> It is not misleading.<ref name="x" />' } }
		} );
		expect( $( '#DetectPromo' ).text() ).toBe( 'Promotional words: award-winning, innovative' );
	} );

	test( 'shows at most 20 words', async () => {
		const { DetectPromo } = await loadScript( 'DetectPromo', { expose: [ 'DetectPromo' ] } );
		const detectPromo = new DetectPromo();
		const words = detectPromo.getWordsToSearchArray();
		expect( words ).toContain( 'state-of-the-art' );
		expect( new Set( words ).size ).toBe( words.length );
		const results = detectPromo.getSearchResultsArray( words, words.join( ' ' ) );
		expect( detectPromo.getSearchResultsString( results ) ).toBe( results.slice( 0, 20 ).join( ', ' ) + ', ...... and more.' );
	} );

	test( 'does nothing outside mainspace and draftspace', async () => {
		const { api } = await loadScript( 'DetectPromo', {
			html: '<div id="contentSub"></div>',
			config: { ...config, wgNamespaceNumber: 2, wgPageName: 'User:Example' }
		} );
		expect( api.get ).not.toHaveBeenCalled();
		expect( $( '#DetectPromo' ) ).toHaveLength( 0 );
	} );
} );
