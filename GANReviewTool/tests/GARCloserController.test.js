/* global global */

const { ControllerUtils } = require( '../modules/ControllerUtils.js' );
const { GARCloserController } = require( '../modules/GARCloserController.js' );
const { GARCloserWikicodeGenerator } = require( '../modules/GARCloserWikicodeGenerator.js' );

let controller;
beforeEach( () => {
	controller = new GARCloserController();
	controller.cu = new ControllerUtils();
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
