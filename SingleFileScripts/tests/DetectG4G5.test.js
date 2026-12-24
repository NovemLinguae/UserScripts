const { loadScript } = require( './helpers/loadScript.js' );

const config = { wgAction: 'view', wgCurRevisionId: 100, wgNamespaceNumber: 0, wgPageName: 'Foo', wgArticleId: 42 };

function api( { isReviewed = false, afdExists = true, wikitext = 'Foo is a band.', blocked = true, locked = true } ) {
	return ( params ) => {
		if ( params.prop === 'isreviewed' ) {
			return { query: { pages: [ { isreviewed: isReviewed } ] } };
		}
		if ( params.action === 'parse' ) {
			return { parse: { wikitext } };
		}
		if ( params.prop === 'revisions' && params.rvdir === 'newer' ) {
			return { query: { pages: { 42: { revisions: [ { user: 'Creator' } ] } } } };
		}
		if ( params.prop === 'revisions' ) {
			return { query: { pages: afdExists ? { 7: {} } : { '-1': {} } } };
		}
		if ( params.list === 'users' ) {
			return { query: { users: [ blocked ? { blockid: 9 } : {} ] } };
		}
		if ( params.list === 'globalallusers' ) {
			return { query: { globalallusers: locked ? [ { locked: '' } ] : [] } };
		}
	};
}

describe( 'DetectG4G5', () => {
	test( 'on an unreviewed article, warns about a previous AFD, a blocked creator, and a locked creator', async () => {
		await loadScript( 'DetectG4G5', { html: '<div id="contentSub"></div>', config, apiGet: api( {} ) } );
		const warnings = $( '.DetectG4G5' ).map( ( i, div ) => $( div ).text() ).get();
		expect( warnings ).toEqual( [
			'CSD G4: There is an AFD page for this article. It may qualify for CSD G4.',
			'CSD G5: The creator of this page is blocked. This article may qualify for CSD G5.',
			'CSD G5: The creator of this page is globally locked. This article may qualify for CSD G5.'
		] );
		expect( $( '.DetectG4G5 a' ).attr( 'href' ) ).toBe( '/wiki/Wikipedia:Articles_for_deletion/Foo' );
	} );

	test( 'a page title with double quotes cannot add attributes to the AFD link', async () => {
		await loadScript( 'DetectG4G5', {
			html: '<div id="contentSub"></div>',
			config: { ...config, wgPageName: 'A"onmouseover="alert(1)' },
			apiGet: api( {} )
		} );
		const link = $( '.DetectG4G5 a' )[ 0 ];
		expect( link.getAttributeNames() ).toEqual( [ 'href' ] );
		expect( decodeURIComponent( link.getAttribute( 'href' ) ) ).toBe( '/wiki/Wikipedia:Articles_for_deletion/A"onmouseover="alert(1)' );
	} );

	test( 'no G4 warning when the article is tagged for its current AFD', async () => {
		await loadScript( 'DetectG4G5', {
			html: '<div id="contentSub"></div>',
			config,
			apiGet: api( { wikitext: '{{Article for deletion/dated|page=Foo}}', blocked: false, locked: false } )
		} );
		expect( $( '.DetectG4G5' ) ).toHaveLength( 0 );
	} );

	test( 'does nothing on reviewed articles', async () => {
		const { api: mockApi } = await loadScript( 'DetectG4G5', {
			html: '<div id="contentSub"></div>',
			config,
			apiGet: api( { isReviewed: true } )
		} );
		expect( mockApi.get ).toHaveBeenCalledTimes( 1 );
		expect( $( '.DetectG4G5' ) ).toHaveLength( 0 );
	} );
} );
