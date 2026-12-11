const { loadScript, flush } = require( './helpers/loadScript.js' );

const html = '<div id="contentSub"></div>';
const viewConfig = { wgAction: 'view', wgCurRevisionId: 100, wgArticleId: 42 };

function api( { wikitext, patrolStatus } ) {
	return ( params ) => {
		if ( params.action === 'parse' ) {
			return { parse: { wikitext } };
		}
		return { pagetriagelist: { result: 'success', pages: [ { patrol_status: patrolStatus } ] } };
	};
}

describe( 'DontForgetG12', () => {
	test( 'on a submitted draft, adds a "Copyvio check" button that links to Earwig\'s tool', async () => {
		await loadScript( 'DontForgetG12', {
			html,
			config: { ...viewConfig, wgNamespaceNumber: 118, wgPageName: 'Draft:Foo_&_bar' },
			apiGet: api( { wikitext: '{{AfC submission|||ts=2026}}\nFoo is a band.' } )
		} );
		const $button = $( 'a:contains("Copyvio check")' );
		expect( $button ).toHaveLength( 1 );
		expect( $button.attr( 'href' ) ).toBe( 'https://copyvios.toolforge.org/?lang=en&project=wikipedia&title=Draft%3AFoo_%26_bar' );
	} );

	test( 'on an article, adds the button when the Page Curation toolbar loads and the article is unreviewed', async () => {
		const { mw } = await loadScript( 'DontForgetG12', {
			html,
			config: { ...viewConfig, wgNamespaceNumber: 0, wgPageName: 'Foo' },
			apiGet: api( { wikitext: 'Foo is a band.', patrolStatus: '0' } )
		} );
		expect( $( 'a:contains("Copyvio check")' ) ).toHaveLength( 0 );
		mw.hook( 'ext.pageTriage.toolbar.ready' ).fire();
		await flush();
		expect( $( 'a:contains("Copyvio check")' ) ).toHaveLength( 1 );
	} );

	test( 'does nothing on redirects', async () => {
		const { mw } = await loadScript( 'DontForgetG12', {
			html,
			config: { ...viewConfig, wgNamespaceNumber: 0, wgPageName: 'Foo' },
			apiGet: api( { wikitext: '#REDIRECT [[Bar]]', patrolStatus: '0' } )
		} );
		mw.hook( 'ext.pageTriage.toolbar.ready' ).fire();
		await flush();
		expect( $( 'a:contains("Copyvio check")' ) ).toHaveLength( 0 );
	} );
} );
