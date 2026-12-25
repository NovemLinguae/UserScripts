/* global global */

const { ControllerUtils } = require( '../modules/ControllerUtils.js' );
const { GARCloserController } = require( '../modules/GARCloserController.js' );
const { GARCloserHTMLGenerator } = require( '../modules/GARCloserHTMLGenerator.js' );
const { GARCloserWikicodeGenerator } = require( '../modules/GARCloserWikicodeGenerator.js' );
const { WikicodeUtils } = require( '../modules/WikicodeUtils.js' );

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
		controller.cu.getWikicode = async ( page ) => page === 'Talk:Abc def' ? talkPage : garPage;
		await controller.execute( new GARCloserWikicodeGenerator( new WikicodeUtils() ), hg, controller.cu );
	}

	afterEach( () => {
		delete global.mw;
		delete global.$;
	} );

	it( 'Should show the form on an open GAR', async () => {
		await run( { title: communityGAR, garPage: 'Abc', talkPage: '{{GAR/link}}' } );
		expect( prepend.mock.calls ).toEqual( [ [ hg.getHTML() ] ] );
	} );

	it( 'Should show a message if the talk page does not have {{GAR/link}}', async () => {
		await run( { title: communityGAR, garPage: 'Abc', talkPage: '{{GA}}' } );
		expect( prepend.mock.calls ).toEqual( [ [ hg.getMissingLinkHTML() ] ] );
		expect( controller.getCreationTimestamp ).toHaveBeenCalledWith( 'Wikipedia:Good article reassessment/Abc def/1' );
		expect( wikicode.text ).toHaveBeenCalledWith( '{{GAR/link|17:27, 11 November 2026 (UTC)|page=|GARpage=1|status=}}' );
		expect( link.attr ).toHaveBeenCalledWith( 'href', '/wiki/Talk:Abc def' );
		expect( link.text ).toHaveBeenCalledWith( 'Talk:Abc def' );
	} );

	it.each( [
		[ 'a closed GAR with {{GAR/link}}', communityGAR, '{{atop}}', '{{GAR/link}}' ],
		[ 'a closed GAR without {{GAR/link}}', communityGAR, '{{atop}}', '{{GA}}' ],
		[ 'an individual GAR', individualGAR, '==GA Reassessment==', '{{GAR/link}}' ],
		[ 'a GAN review of an article that has an open GAR', individualGAR, '==GA Review==', '{{GAR/link}}' ],
		[ 'an unrelated page', 'Talk:Abc_def', '', '' ]
	] )( 'Should show nothing on %s', async ( description, title, garPage, talkPage ) => {
		await run( { title, garPage, talkPage } );
		expect( prepend ).not.toHaveBeenCalled();
	} );
} );

// Private methods ===========================================================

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
		controller.wg = new GARCloserWikicodeGenerator( new WikicodeUtils() );
		global.$ = () => ( { val: () => '' } );
		global.location = { reload: jest.fn() };
		controller.deactivateBothButtons = jest.fn();
		controller.makeCommunityAssessmentLogEntry = jest.fn();
		controller.makeSureCategoryPageHasWikitext = jest.fn();
		controller.garPageTitle = 'Wikipedia:Good article reassessment/Abc/1';
		controller.talkPageTitle = 'Talk:Abc';
		controller.parentArticle = 'Abc';
		controller.pushStatus = jest.fn();
		controller.makeScriptLogEntry = jest.fn();
		controller.cu.getRevisionIDOfNewestRevision = jest.fn().mockResolvedValue( 1 );
		controller.cu.makeEdit = jest.fn().mockResolvedValue( 2 );
	} );

	afterEach( () => {
		jest.restoreAllMocks();
		delete global.$;
		delete global.location;
	} );

	it( 'Should not edit any pages if the topic is not recognized', async () => {
		controller.cu.getWikicode = jest.fn().mockResolvedValue( '{{GA|topic=InvalidTopic}}' );
		controller.getGAListTitleFromTopic = jest.fn().mockResolvedValue( undefined );
		await controller.clickDelist();
		expect( controller.pushStatus ).toHaveBeenLastCalledWith( expect.stringContaining( 'Unable to determine WP:GA subpage' ), 'GARCloserTool-ErrorNotice' );
		expect( controller.cu.makeEdit ).not.toHaveBeenCalled();
		expect( controller.makeCommunityAssessmentLogEntry ).not.toHaveBeenCalled();
		expect( global.location.reload ).not.toHaveBeenCalled();
	} );

	it( 'Should edit the WP:GA subpage if the topic is recognized', async () => {
		controller.cu.getWikicode = jest.fn().mockResolvedValue( '{{GA|topic=Football}}' );
		controller.getGAListTitleFromTopic = jest.fn().mockResolvedValue( 'Wikipedia:Good articles/Sports and recreation' );
		await controller.clickDelist();
		expect( controller.getGAListTitleFromTopic ).toHaveBeenCalledWith( 'Football' );
		expect( controller.cu.makeEdit.mock.calls.map( ( call ) => call[ 0 ] ) ).toEqual( [
			'Wikipedia:Good article reassessment/Abc/1',
			'Talk:Abc',
			'Abc',
			'Wikipedia:Good articles/Sports and recreation'
		] );
		expect( controller.makeCommunityAssessmentLogEntry ).toHaveBeenCalledTimes( 1 );
		expect( global.location.reload ).toHaveBeenCalledTimes( 1 );
	} );
} );

describe( 'makeEditAndRequireChange( title, editSummary, wikicode )', () => {
	it( 'Should return the new revision ID', async () => {
		controller.cu.makeEdit = jest.fn().mockResolvedValue( 456 );
		await expect( controller.makeEditAndRequireChange( 'Talk:Abc', 'summary', 'text' ) ).resolves.toBe( 456 );
		expect( controller.cu.makeEdit ).toHaveBeenCalledWith( 'Talk:Abc', 'summary', 'text' );
	} );

	it( 'Should throw an error for a null edit', async () => {
		controller.cu.makeEdit = jest.fn().mockResolvedValue( undefined );
		await expect( controller.makeEditAndRequireChange( 'Talk:Abc', 'summary', 'text' ) ).rejects.toThrow( 'null edit' );
	} );
} );

describe( 'processDelistForGAList()', () => {
	it( 'Should keep the other person\'s edit to the WP:GA subpage after an edit conflict', async () => {
		controller.wg = new GARCloserWikicodeGenerator( new WikicodeUtils() );
		controller.pushStatus = jest.fn();
		controller.parentArticle = 'National Rally';
		controller.gaListTitle = 'Wikipedia:Good articles/Social sciences and society';
		controller.cu.getWikicode = jest.fn()
			.mockResolvedValueOnce( '[[National Rally]]\n[[University of Miami]]\n[[Zebra]]\n' )
			.mockResolvedValueOnce( '[[National Rally]]\n[[Zebra]]\n' );
		controller.cu.makeEdit = jest.fn().mockRejectedValueOnce( 'editconflict' ).mockResolvedValue( 123 );
		await controller.cu.retryOnEditConflict( () => controller.processDelistForGAList() );
		expect( controller.cu.makeEdit.mock.calls[ 1 ][ 2 ] ).toBe( '[[Zebra]]\n' );
		expect( controller.gaListRevisionID ).toBe( 123 );
	} );
} );
