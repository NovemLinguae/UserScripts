const { loadScript } = require( './helpers/loadScript.js' );

const articleConfig = { wgAction: 'view', wgCurRevisionId: 100, wgNamespaceNumber: 0, wgArticleId: 42 };

function isReviewedResponse( isreviewed ) {
	return { query: { pages: [ { isreviewed } ] } };
}

describe( 'ReviewStatus', () => {
	test( 'shows a "Reviewed" icon after the title of a reviewed article', async () => {
		const { api } = await loadScript( 'ReviewStatus', {
			html: '<h1 id="firstHeading">Foo</h1>',
			config: articleConfig,
			apiGet: isReviewedResponse( true )
		} );
		expect( api.get ).toHaveBeenCalledWith( expect.objectContaining( { prop: 'isreviewed', pageids: 42 } ) );
		expect( $( '#firstHeading img' ).attr( 'title' ) ).toBe( 'Reviewed' );
	} );

	test( 'shows a "Not reviewed" icon before the edit section link of an unreviewed article', async () => {
		await loadScript( 'ReviewStatus', {
			html: '<h1 id="firstHeading">Foo<span class="mw-editsection">edit</span></h1>',
			config: articleConfig,
			apiGet: isReviewedResponse( false )
		} );
		const $img = $( '#firstHeading img' );
		expect( $img.attr( 'title' ) ).toBe( 'Not reviewed' );
		expect( $img.next().hasClass( 'mw-editsection' ) ).toBe( true );
	} );

	test( 'does nothing outside mainspace', async () => {
		const { api } = await loadScript( 'ReviewStatus', {
			html: '<h1 id="firstHeading">Foo</h1>',
			config: { ...articleConfig, wgNamespaceNumber: 118 }
		} );
		expect( api.get ).not.toHaveBeenCalled();
		expect( $( '#firstHeading img' ) ).toHaveLength( 0 );
	} );
} );
