const { loadScript } = require( './helpers/loadScript.js' );

const html = `
	<h1 id="firstHeading">Creating Template:Taxonomy/Homo</h1>
	<div class="editpage-head-copywarn"></div>
	<textarea id="wpTextbox1"></textarea>
	<input type="checkbox" id="wpWatchthis">
	<input id="wpSummary">
`;

async function load( pageName = 'Template:Taxonomy/Homo' ) {
	return loadScript( 'TemplateTaxonomyCreator', {
		html,
		config: { wgPageName: pageName },
		expose: [ 'TemplateTaxonomyCreator' ],
		beforeRun: () => {
			// jquery.textSelection is a MediaWiki jQuery plugin that mock-mediawiki doesn't include
			$.fn.textSelection = function ( command, value ) {
				if ( command === 'setContents' ) {
					this.val( value );
				}
				return this.val();
			};
		}
	} );
}

function answerPrompts( ...answers ) {
	window.prompt = jest.fn();
	for ( const answer of answers ) {
		window.prompt.mockReturnValueOnce( answer );
	}
}

describe( 'TemplateTaxonomyCreator', () => {
	test( '"Cite Catalogue of Life" fills in the taxonomy template, watches the page, and sets the edit summary', async () => {
		await load();
		expect( $( '#TemplateTaxonomyCreator a' ).first().attr( 'href' ) ).toMatch( /catalogueoflife\.org\/.*&q=Homo&sortBy=taxonomic$/ );
		answerPrompts( 'Genus', 'hominina', 'https://www.catalogueoflife.org/data/taxon/6DBT' );
		$( '#taxonomy-creator-catalogue-of-life' ).trigger( 'click' );
		const date = new Date().toISOString().slice( 0, 10 );
		expect( $( '#wpTextbox1' ).val() ).toBe( `{{Don't edit this line {{{machine code|}}}
|rank=genus
|link={{subst:#titleparts:{{subst:PAGENAME}}|2|2}}
|parent=Hominina
|refs={{Catalogue of Life |id=6DBT |title=''Homo'' |access-date=${ date }}}
}}
` );
		expect( $( '#wpWatchthis' ).prop( 'checked' ) ).toBe( true );
		expect( $( '#wpSummary' ).val() ).toBe( 'create ([[User:Novem Linguae/Scripts/TemplateTaxonomyCreator|TemplateTaxonomyCreator]])' );
	} );

	test( 'a page title with double quotes cannot add attributes to the search links', async () => {
		await load( 'Template:Taxonomy/A"onmouseover="alert(1)' );
		const $links = $( '#TemplateTaxonomyCreator a[target="_blank"]' );
		expect( $links ).toHaveLength( 7 );
		$links.each( ( i, link ) => {
			expect( link.getAttributeNames() ).toEqual( [ 'href', 'target' ] );
		} );
		expect( $links.first().attr( 'href' ) ).toContain( '&q=A%22onmouseover%3D%22alert(1)&' );
	} );

	test( 'translates English ranks to Latin, and italicizes genus and below', async () => {
		const { TemplateTaxonomyCreator } = await load( 'Main_Page' );
		const creator = new TemplateTaxonomyCreator();
		expect( creator.englishToLatin( ' Tribe ' ) ).toBe( 'tribus' );
		expect( creator.englishToLatin( 'kingdom' ) ).toBe( 'regnum' );
		expect( creator.englishToLatin( 'Not A Rank' ) ).toBe( 'not a rank' );
		expect( creator.needsItalics( 'subgenus' ) ).toBe( true );
		expect( creator.needsItalics( 'familia' ) ).toBe( false );
		expect( $( '#TemplateTaxonomyCreator' ) ).toHaveLength( 0 );
	} );

	test( '"Cite WoRMS" italicizes the title once', async () => {
		await load();
		answerPrompts( 'genus', 'Hominina', 'https://www.marinespecies.org/aphia.php?p=taxdetails&id=12345' );
		$( '#taxonomy-creator-worms' ).trigger( 'click' );
		expect( $( '#wpTextbox1' ).val() ).toContain( "{{Cite WoRMS |title=''Homo'' |id=12345 |access-date=" );
	} );
} );
