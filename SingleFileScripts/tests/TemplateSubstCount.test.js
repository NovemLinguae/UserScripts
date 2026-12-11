const { loadScript } = require( './helpers/loadScript.js' );

function api( { wikitext, totalhits } ) {
	return ( params ) => {
		if ( params.prop === 'revisions' ) {
			return { query: { pages: [ { revisions: [ { slots: { main: { content: wikitext } } } ] } ] } };
		}
		return { query: { searchinfo: { totalhits } } };
	};
}

describe( 'TemplateSubstCount', () => {
	test( 'buildInsourceSearch() escapes regex characters in the template name', async () => {
		const { TemplateSubstCount } = await loadScript( 'TemplateSubstCount', { expose: [ 'TemplateSubstCount' ] } );
		expect( new TemplateSubstCount().buildInsourceSearch( 'Uw-test (v2)' ) ).toBe( 'insource:/\\<!-- Template:Uw\\-test \\(v2\\) --\\>/i' );
	} );

	test( 'on a template with a subst marker, displays how many user talk pages it was subst\'d on', async () => {
		await loadScript( 'TemplateSubstCount', {
			html: '<div id="contentSub"></div>',
			config: { wgNamespaceNumber: 10, wgTitle: 'Uw-test' },
			apiGet: api( { wikitext: 'Hello <!-- Template:uw-test -->', totalhits: 12345 } )
		} );
		const $notice = $( '.TemplateSubstCount' );
		expect( $notice.text() ).toContain( "This template has been subst'd on user talk pages 12,345 times." );
		expect( $notice.find( 'a' ).attr( 'href' ) ).toMatch( /^\/w\/index\.php\?search=insource%3A/ );
	} );

	test( 'displays nothing on a template without a subst marker', async () => {
		const { api: mockApi } = await loadScript( 'TemplateSubstCount', {
			html: '<div id="contentSub"></div>',
			config: { wgNamespaceNumber: 10, wgTitle: 'Infobox person' },
			apiGet: api( { wikitext: '{{Infobox}}', totalhits: 99 } )
		} );
		expect( mockApi.get ).toHaveBeenCalledTimes( 1 );
		expect( $( '.TemplateSubstCount' ) ).toHaveLength( 0 );
	} );
} );
