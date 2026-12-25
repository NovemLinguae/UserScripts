/* global global */

const { ControllerUtils } = require( '../modules/ControllerUtils.js' );
const { GARCloserController } = require( '../modules/GARCloserController.js' );
const { GARCloserHTMLGenerator } = require( '../modules/GARCloserHTMLGenerator.js' );
const { GARCloserWikicodeGenerator } = require( '../modules/GARCloserWikicodeGenerator.js' );

let controller;
beforeEach( () => {
	controller = new GARCloserController();
	controller.cu = new ControllerUtils();
} );

describe( 'execute( wg, hg, cu )', () => {
	const communityGAR = 'Wikipedia:Good_article_reassessment/Abc_def/1';
	const individualGAR = 'Talk:Abc_def/GA2';
	const hg = new GARCloserHTMLGenerator();
	let prepend, link, wikicode;

	async function run( { title, garPage, talkPage } ) {
		const config = {
			wgPageName: title,
			wgNamespaceNumber: title.startsWith( 'Talk:' ) ? 1 : 4,
			wgAction: 'view',
			wgCurRevisionId: 1
		};
		prepend = jest.fn();
		wikicode = { text: jest.fn() };
		link = { attr: jest.fn().mockReturnThis(), text: jest.fn().mockReturnThis() };
		global.mw = {
			config: { get: ( key ) => config[ key ] },
			util: { addCSS: jest.fn(), getUrl: ( page ) => `/wiki/${ page }` }
		};
		const elements = { '#GARCloser-TalkPageLink': link, '#GARCloser-GARLinkWikicode': wikicode };
		global.$ = ( selector ) => elements[ selector ] || { prepend, on: jest.fn() };
		controller.getCreationTimestamp = jest.fn().mockResolvedValue( '2026-11-11T17:27:00Z' );
		controller.getWikicode = async ( page ) => page === 'Talk:Abc def' ? talkPage : garPage;
		await controller.execute( new GARCloserWikicodeGenerator(), hg, new ControllerUtils() );
	}

	afterEach( () => {
		delete global.mw;
		delete global.$;
	} );

	it.each( [
		[ 'community', communityGAR ],
		[ 'individual', individualGAR ]
	] )( 'Should show the form on an open %s GAR', async ( type, title ) => {
		await run( { title, garPage: '==GA Reassessment==', talkPage: '{{GAR/link}}' } );
		expect( prepend.mock.calls ).toEqual( [ [ hg.getHTML() ] ] );
	} );

	it.each( [
		[ 'community', communityGAR, '{{GAR/link|17:27, 11 November 2026 (UTC)|page=|GARpage=1|status=}}' ],
		[ 'individual', individualGAR, '{{GAR/link|17:27, 11 November 2026 (UTC)|page=2|GARpage=|status=}}' ]
	] )( 'Should show a message on %s GARs if the talk page does not have {{GAR/link}}', async ( type, title, expectedWikicode ) => {
		await run( { title, garPage: '==GA Reassessment==', talkPage: '{{GA}}' } );
		expect( prepend.mock.calls ).toEqual( [ [ hg.getMissingLinkHTML() ] ] );
		expect( controller.getCreationTimestamp ).toHaveBeenCalledWith( title.replace( /_/g, ' ' ) );
		expect( wikicode.text ).toHaveBeenCalledWith( expectedWikicode );
		expect( link.attr ).toHaveBeenCalledWith( 'href', '/wiki/Talk:Abc def' );
		expect( link.text ).toHaveBeenCalledWith( 'Talk:Abc def' );
	} );

	it( 'Should allow spaces in the ==GA Reassessment== heading', async () => {
		await run( { title: individualGAR, garPage: '== GA Reassessment ==', talkPage: '{{GAR/link}}' } );
		expect( prepend.mock.calls ).toEqual( [ [ hg.getHTML() ] ] );
	} );

	it( 'Should show a message on individual GARs if only the ==GA Reassessment== heading is missing', async () => {
		await run( { title: individualGAR, garPage: 'Abc', talkPage: '{{GAR/link}}' } );
		expect( prepend.mock.calls ).toEqual( [ [ hg.getMissingHeadingHTML() ] ] );
	} );

	it( 'Should not require the ==GA Reassessment== heading on community GARs', async () => {
		await run( { title: communityGAR, garPage: 'Abc', talkPage: '{{GAR/link}}' } );
		expect( prepend.mock.calls ).toEqual( [ [ hg.getHTML() ] ] );
	} );

	it.each( [
		[ 'a closed GAR with {{GAR/link}}', communityGAR, '{{atop}}', '{{GAR/link}}' ],
		[ 'a closed GAR without {{GAR/link}}', communityGAR, '{{atop}}', '{{GA}}' ],
		[ 'a GAN review', individualGAR, '==GA Review==', '{{GA nominee}}' ],
		[ 'a GAN review of an article that has an open GAR', individualGAR, '==GA Review==', '{{GAR/link}}' ],
		[ 'a page missing both the heading and {{GAR/link}}', individualGAR, 'Abc', '{{GA}}' ],
		[ 'a closed GAR without the heading', individualGAR, '{{atop}}', '{{GAR/link}}' ],
		[ 'an unrelated page', 'Talk:Abc_def', '', '' ]
	] )( 'Should show nothing on %s', async ( description, title, garPage, talkPage ) => {
		await run( { title, garPage, talkPage } );
		expect( prepend ).not.toHaveBeenCalled();
	} );
} );

// Private methods ===========================================================

describe( 'getIndividualReassessmentParentArticle(title)', () => {
	it( 'Should handle a high numbered GA (e.g. GA12)', () => {
		const title = 'Talk:Abcdef/GA12';
		const output = 'Abcdef';
		expect( controller.getIndividualReassessmentParentArticle( title ) ).toBe( output );
	} );

	it( 'Should handle a space in title', () => {
		const title = 'Talk:Abc def/GA2';
		const output = 'Abc def';
		expect( controller.getIndividualReassessmentParentArticle( title ) ).toBe( output );
	} );

	it( 'Should handle slash in title', () => {
		const title = 'Talk:Abc def/test/GA2';
		const output = 'Abc def/test';
		expect( controller.getIndividualReassessmentParentArticle( title ) ).toBe( output );
	} );
} );

describe( 'getCommunityReassessmentParentArticle(title)', () => {
	it( 'Should handle a high number (e.g. 12)', () => {
		const title = 'Wikipedia:Good article reassessment/Abcdef/12';
		const output = 'Abcdef';
		expect( controller.getCommunityReassessmentParentArticle( title ) ).toBe( output );
	} );

	it( 'Should handle a space in title', () => {
		const title = 'Wikipedia:Good article reassessment/Abc def/2';
		const output = 'Abc def';
		expect( controller.getCommunityReassessmentParentArticle( title ) ).toBe( output );
	} );

	it( 'Should handle slash in title', () => {
		const title = 'Wikipedia:Good article reassessment/Abc def/test/2';
		const output = 'Abc def/test';
		expect( controller.getCommunityReassessmentParentArticle( title ) ).toBe( output );
	} );
} );

describe( 'countOccurrencesInString(needleRegEx, haystack)', () => {
	it( 'Should count wikicode level 2 headings', () => {
		const needleRegEx = /^==[^=]*==$/gm;
		const haystack =
`== Test ==
aa

=== Test ===
bb

== Test2 ==
cc`;
		const output = 2;
		expect( controller.countOccurrencesInString( needleRegEx, haystack ) ).toBe( output );
	} );
} );

describe( 'incrementArchiveTitle(title)', () => {
	it( 'Should increment a high-numbered community assessment archive page', () => {
		const title = 'Wikipedia:Good article reassessment/Archive 67';
		const output = 'Wikipedia:Good article reassessment/Archive 68';
		expect( controller.incrementArchiveTitle( title ) ).toBe( output );
	} );
} );

describe( 'getGAListTitleFromTopic(topic)', () => {
	let post;
	beforeEach( () => {
		post = jest.fn();
		global.mw = {
			Api: class {
				post( params ) {
					return post( params );
				}
			}
		};
	} );

	afterEach( () => {
		delete global.mw;
	} );

	it( 'Should look up the topic using {{GA/Topic}}', async () => {
		post.mockResolvedValue( { expandtemplates: { wikitext: 'Sports and recreation' } } );
		await expect( controller.getGAListTitleFromTopic( 'Football' ) ).resolves.toBe( 'Wikipedia:Good articles/Sports and recreation' );
		expect( post ).toHaveBeenCalledTimes( 1 );
		expect( post.mock.calls[ 0 ][ 0 ] ).toMatchObject( { action: 'expandtemplates', text: '{{GA/Topic|1=Football}}' } );
	} );

	it.each( [
		[ 'the topic is not recognized', '' ],
		[ 'the module has an error', '<strong class="error">Script error</strong>' ],
		[ 'the template does not exist', '[[:Template:GA/Topic]]' ]
	] )( 'Should return undefined if %s', async ( description, wikitext ) => {
		post.mockResolvedValue( { expandtemplates: { wikitext } } );
		await expect( controller.getGAListTitleFromTopic( 'Abc' ) ).resolves.toBeUndefined();
	} );
} );

describe( 'clickDelist()', () => {
	beforeEach( () => {
		jest.spyOn( console, 'error' ).mockImplementation( () => {} );
		controller.wg = new GARCloserWikicodeGenerator();
		controller.apiMode = true; // skips the DOM and page reload
		controller.garPageTitle = 'Talk:Abc/GA2';
		controller.talkPageTitle = 'Talk:Abc';
		controller.parentArticle = 'Abc';
		controller.message = '';
		controller.pushStatus = jest.fn();
		controller.makeScriptLogEntry = jest.fn();
		controller.getRevisionIDOfNewestRevision = jest.fn().mockResolvedValue( 1 );
		controller.makeEdit = jest.fn().mockResolvedValue( 2 );
	} );

	afterEach( () => {
		jest.restoreAllMocks();
	} );

	it( 'Should not edit any pages if the topic is not recognized', async () => {
		controller.getWikicode = jest.fn().mockResolvedValue( '{{GA|topic=InvalidTopic}}' );
		controller.getGAListTitleFromTopic = jest.fn().mockResolvedValue( undefined );
		await expect( controller.clickDelist() ).rejects.toThrow( 'Unable to determine WP:GA subpage' );
		expect( controller.makeEdit ).not.toHaveBeenCalled();
	} );

	it( 'Should edit the WP:GA subpage if the topic is recognized', async () => {
		controller.getWikicode = jest.fn().mockResolvedValue( '{{GA|topic=Football}}' );
		controller.getGAListTitleFromTopic = jest.fn().mockResolvedValue( 'Wikipedia:Good articles/Sports and recreation' );
		await controller.clickDelist();
		expect( controller.getGAListTitleFromTopic ).toHaveBeenCalledWith( 'Football' );
		expect( controller.makeEdit.mock.calls.map( ( call ) => call[ 0 ] ) ).toEqual( [
			'Talk:Abc/GA2',
			'Talk:Abc',
			'Abc',
			'Wikipedia:Good articles/Sports and recreation'
		] );
	} );
} );

describe( 'delistAPI()', () => {
	it( 'Should use the ControllerUtils that it was given', async () => {
		delete controller.cu;
		const cu = new ControllerUtils();
		jest.spyOn( cu, 'retryOnEditConflict' ).mockResolvedValue();
		controller.pushStatus = jest.fn();
		controller.determineGAListTitle = jest.fn();
		await controller.delistAPI( 'Talk:Abc/GA2', 'summary', 0, '', new GARCloserWikicodeGenerator(), cu );
		expect( cu.retryOnEditConflict ).toHaveBeenCalledTimes( 4 );
	} );
} );

describe( 'processDelistForGAList()', () => {
	it( 'Should keep the other person\'s edit to the WP:GA subpage after an edit conflict', async () => {
		controller.wg = new GARCloserWikicodeGenerator();
		controller.pushStatus = jest.fn();
		controller.parentArticle = 'National Rally';
		controller.gaListTitle = 'Wikipedia:Good articles/Social sciences and society';
		controller.getWikicode = jest.fn()
			.mockResolvedValueOnce( '[[National Rally]]\n[[University of Miami]]\n[[Zebra]]\n' )
			.mockResolvedValueOnce( '[[National Rally]]\n[[Zebra]]\n' );
		controller.makeEdit = jest.fn().mockRejectedValueOnce( 'editconflict' ).mockResolvedValue( 123 );
		await controller.cu.retryOnEditConflict( () => controller.processDelistForGAList() );
		expect( controller.makeEdit.mock.calls[ 1 ][ 2 ] ).toBe( '[[Zebra]]\n' );
		expect( controller.gaListRevisionID ).toBe( 123 );
	} );
} );
