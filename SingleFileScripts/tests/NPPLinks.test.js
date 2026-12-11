const { loadScript } = require( './helpers/loadScript.js' );

function linkHrefs() {
	return Object.fromEntries( $( '#p-npp-links a' ).map( ( i, a ) => [ [ $( a ).text().trim(), $( a ).attr( 'href' ) ] ] ).get() );
}

const articleHtml = '<div id="p-navigation"></div><div id="mw-content-text">Andrew Hill is a pharmacologist.</div>';
const articleConfig = { skin: 'vector', wgAction: 'view', wgNamespaceNumber: 0, wgPageName: 'Andrew_Hill_(pharmacologist)' };
const foreignHtml = '<div id="p-navigation"></div><div id="p-lang"><ul><li>Deutsch</li></ul></div><div id="mw-content-text">Tokyo (東京) is a city.</div>';

describe( 'NPPLinks', () => {
	test( 'on an article, adds a "New page patrol" menu with search links for the article\'s name', async () => {
		await loadScript( 'NPPLinks', { html: articleHtml, config: articleConfig } );
		expect( $( '#p-npp-links-label' ).text().trim() ).toBe( 'New page patrol' );
		const hrefs = linkHrefs();
		expect( hrefs[ 'New pages feed' ] ).toBe( '/wiki/Special:NewPagesFeed' );
		expect( hrefs[ 'Copyvio check' ] ).toBe( 'https://copyvios.toolforge.org/?lang=en&project=wikipedia&title=Andrew_Hill_(pharmacologist)' );
		expect( hrefs[ 'WP:BEFORE web' ] ).toBe( 'https://www.google.com/search?q=%22Andrew%20Hill%22%20pharmacologist+-wikipedia.org' );
		expect( hrefs.Wikidata ).toContain( 'search=%22Andrew_Hill%22&' );
		expect( hrefs ).not.toHaveProperty( [ 'WP:BEFORE search for foreign name' ] );
	} );

	test( 'on a talk page, only links to the new pages feed, but AFD pages get every link and flag foreign names', async () => {
		await loadScript( 'NPPLinks', {
			html: foreignHtml,
			config: { skin: 'vector-2022', wgAction: 'view', wgNamespaceNumber: 1, wgPageName: 'Talk:Tokyo' }
		} );
		expect( Object.keys( linkHrefs() ) ).toEqual( [ 'New pages feed' ] );

		await loadScript( 'NPPLinks', {
			html: foreignHtml,
			config: { skin: 'vector-2022', wgAction: 'view', wgNamespaceNumber: 4, wgPageName: 'Wikipedia:Articles_for_deletion/Tokyo' }
		} );
		const hrefs = linkHrefs();
		expect( hrefs[ 'Copyvio check' ] ).toBe( 'https://copyvios.toolforge.org/?lang=en&project=wikipedia&title=Tokyo' );
		expect( hrefs ).toHaveProperty( [ 'WP:BEFORE search for foreign name' ] );
		expect( hrefs ).toHaveProperty( [ 'WP:BEFORE check foreign wikis' ] );
	} );

	// Known bug: _getFirstName() and _getLastName() use .replace( '_', ' ' ), which only replaces the first underscore, so the disambiguator isn't removed and ends up in the last name.
	test.failing( 'the Scopus link searches for the first and last name, without the disambiguator', async () => {
		await loadScript( 'NPPLinks', { html: articleHtml, config: articleConfig } );
		expect( linkHrefs()[ 'Professor (Scopus)' ] ).toBe( 'https://www.scopus.com/results/authorNamesList.uri?st1=Hill&st2=Andrew' );
	} );
} );
