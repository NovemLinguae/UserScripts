const { ControllerUtils } = require( '../src/js/ControllerUtils.js' );
const { GANReviewController } = require( '../src/js/GANReviewController.js' );
const { GANReviewHTMLGenerator } = require( '../src/js/GANReviewHTMLGenerator.js' );
const { GANReviewWikicodeGenerator } = require( '../src/js/GANReviewWikicodeGenerator.js' );
const { WikicodeUtils } = require( '../src/js/WikicodeUtils.js' );

let controller;
beforeEach( () => {
	controller = new GANReviewController(
		new GANReviewWikicodeGenerator( new WikicodeUtils() ),
		new GANReviewHTMLGenerator(),
		new ControllerUtils()
	);
} );

// Private methods

describe( 'isGASubPage(title)', () => {
	test( 'capitalized, single digit', () => {
		const title = 'Talk:Sora Amamiya/GA2';
		const output = true;
		expect( controller.isGASubPage( title ) ).toBe( output );
	} );

	test( 'capitalized, double digits', () => {
		const title = 'Talk:Sora Amamiya/GA21';
		const output = true;
		expect( controller.isGASubPage( title ) ).toBe( output );
	} );

	test( 'subpage of GA page', () => {
		const title = 'Talk:Sora Amamiya/GA2/test';
		const output = false;
		expect( controller.isGASubPage( title ) ).toBe( output );
	} );

	test( 'talk page', () => {
		const title = 'Talk:Sora Amamiya';
		const output = false;
		expect( controller.isGASubPage( title ) ).toBe( output );
	} );

	test( 'main article', () => {
		const title = 'Sora Amamiya';
		const output = false;
		expect( controller.isGASubPage( title ) ).toBe( output );
	} );

	test( 'lowercase', () => {
		const title = 'Talk:Sora Amamiya/ga2';
		const output = false;
		expect( controller.isGASubPage( title ) ).toBe( output );
	} );
} );

describe( 'getGATitle(title)', () => {
	test( 'talk and subpage', () => {
		const title = 'Talk:Sora_Amamiya/GA2';
		const output = 'Sora Amamiya';
		expect( controller.getGATitle( title ) ).toBe( output );
	} );

	test( 'talk page', () => {
		const title = 'Talk:Sora_Amamiya';
		const output = 'Sora Amamiya';
		expect( controller.getGATitle( title ) ).toBe( output );
	} );

	test( 'user page', () => {
		const title = 'User:Novem_Linguae/sandbox';
		const output = 'User:Novem Linguae';
		expect( controller.getGATitle( title ) ).toBe( output );
	} );

	test( 'article itself', () => {
		const title = 'Sora_Amamiya';
		const output = 'Sora Amamiya';
		expect( controller.getGATitle( title ) ).toBe( output );
	} );

	test( 'no underscores', () => {
		const title = 'Sora_Amamiya';
		const output = 'Sora Amamiya';
		expect( controller.getGATitle( title ) ).toBe( output );
	} );

	test( 'no underscores for multi-word titles', () => {
		const title = '2021_French_Grand_Prix';
		const output = '2021 French Grand Prix';
		expect( controller.getGATitle( title ) ).toBe( output );
	} );

	test( 'should handle title with slash in it', () => {
		const title = 'Talk:Forge Park/495 station/GA1';
		const output = 'Forge Park/495 station';
		expect( controller.getGATitle( title ) ).toBe( output );
	} );
} );

describe( 'getGATalkTitle(gaTitle)', () => {
	test( 'mainspace', () => {
		const gaTitle = 'Sora Amamiya';
		const output = 'Talk:Sora Amamiya';
		expect( controller.getGATalkTitle( gaTitle ) ).toBe( output );
	} );

	test( 'two colons', () => {
		const gaTitle = 'Magic: The Gathering rules';
		const output = 'Talk:Magic: The Gathering rules';
		expect( controller.getGATalkTitle( gaTitle ) ).toBe( output );
	} );

	test( 'should handle title with slash in it', () => {
		const gaTitle = 'Forge Park/495 station';
		const output = 'Talk:Forge Park/495 station';
		expect( controller.getGATalkTitle( gaTitle ) ).toBe( output );
	} );
} );

describe( 'getGASubPageEditSummary(editSummary, detailedTopic)', () => {
	test( 'should handle an h5 that contains no extra spaces', () => {
		const editSummary = 'promote [[Atari Games Corp. v. Oman]] to good article ([[User:Novem Linguae/Scripts/GANReviewTool|GANReviewTool]])';
		const detailedTopic = '=====Video game history and development=====';
		const output = '/* Video game history and development */ promote [[Atari Games Corp. v. Oman]] to good article ([[User:Novem Linguae/Scripts/GANReviewTool|GANReviewTool]])';
		expect( controller.getGASubPageEditSummary( editSummary, detailedTopic ) ).toBe( output );
	} );

	test( 'should handle an h5 that contains extra spaces', () => {
		const editSummary = 'promote [[Atari Games Corp. v. Oman]] to good article ([[User:Novem Linguae/Scripts/GANReviewTool|GANReviewTool]])';
		const detailedTopic = '===== Video game history and development =====';
		const output = '/* Video game history and development */ promote [[Atari Games Corp. v. Oman]] to good article ([[User:Novem Linguae/Scripts/GANReviewTool|GANReviewTool]])';
		expect( controller.getGASubPageEditSummary( editSummary, detailedTopic ) ).toBe( output );
	} );

	test( 'should strip out italics', () => {
		const editSummary = 'promote [[Rock and Hard Place]] to good article ([[User:Novem Linguae/Scripts/GANReviewTool|GANReviewTool]])';
		const detailedTopic = '=====\'\'Better Call Saul\'\'=====';
		const output = '/* Better Call Saul */ promote [[Rock and Hard Place]] to good article ([[User:Novem Linguae/Scripts/GANReviewTool|GANReviewTool]])';
		expect( controller.getGASubPageEditSummary( editSummary, detailedTopic ) ).toBe( output );
	} );

	test( 'should replace {{endash}} with –', () => {
		const editSummary = 'promote [[Test]] to good article';
		const detailedTopic = '=====Religious figures: A{{endash}}L=====';
		const output = '/* Religious figures: A–L */ promote [[Test]] to good article';
		expect( controller.getGASubPageEditSummary( editSummary, detailedTopic ) ).toBe( output );
	} );
} );

describe( 'doPass() and doFail()', () => {
	let cu;
	beforeEach( () => {
		global.$ = () => ( { val: () => 'Music' } );
		cu = new ControllerUtils();
		cu.getWikicode = jest.fn().mockResolvedValue( 'old' );
		cu.getRevisionIDOfNewestRevision = jest.fn().mockResolvedValue( 1 );
		cu.makeEdit = jest.fn().mockResolvedValue( 2 );
		const wg = {
			getPassWikicodeForGANPage: () => 'new',
			getPassWikicodeForTalkPage: () => 'new',
			getPassWikicodeForGAListPage: () => 'new',
			getFailWikicodeForGANPage: () => 'new',
			getFailWikicodeForTalkPage: () => 'new'
		};
		controller = new GANReviewController( wg, new GANReviewHTMLGenerator(), cu );
		controller.pushStatus = jest.fn();
		controller.needsATOP = true;
		controller.detailedTopic = '===Albums===';
		controller.gaTitle = 'Abc';
		controller.gaTalkTitle = 'Talk:Abc';
		controller.ganReviewPageTitle = controller.reviewTitle = 'Talk:Abc/GA1';
	} );

	afterEach( () => {
		delete global.$;
	} );

	test( 'doPass() should edit the review page, talk page, and list of good articles', async () => {
		await controller.doPass();
		expect( cu.makeEdit.mock.calls.map( ( call ) => call[ 0 ] ) ).toEqual( [ 'Talk:Abc/GA1', 'Talk:Abc', 'Wikipedia:Good articles/Music' ] );
	} );

	test( 'doFail() should edit the review page and talk page', async () => {
		await controller.doFail();
		expect( cu.makeEdit.mock.calls.map( ( call ) => call[ 0 ] ) ).toEqual( [ 'Talk:Abc/GA1', 'Talk:Abc' ] );
	} );
} );

describe( 'simplifyQueryRevisionsObject(queryRevisionsObject)', () => {
	test( 'Normal', () => {
		const queryRevisionsObject = {
			batchcomplete: true,
			warnings: {
				main: {
					warnings: 'Subscribe to the mediawiki-api-announce mailing list at <https://lists.wikimedia.org/postorius/lists/mediawiki-api-announce.lists.wikimedia.org/> for notice of API deprecations and breaking changes. Use [[Special:ApiFeatureUsage]] to see usage of deprecated features by your application.'
				},
				revisions: {
					warnings: 'Because "rvslots" was not specified, a legacy format has been used for the output. This format is deprecated, and in the future the new format will always be used.'
				}
			},
			query: {
				normalized: [
					{
						fromencoded: false,
						from: 'Main_page',
						to: 'Main page'
					},
					{
						fromencoded: false,
						from: 'User:Novem_Linguae',
						to: 'User:Novem Linguae'
					}
				],
				pages: [
					{
						pageid: 217225,
						ns: 0,
						title: 'Main page',
						revisions: [
							{
								contentformat: 'text/x-wiki',
								contentmodel: 'wikitext',
								content: '#REDIRECT [[Main Page]]\n\n\n{{Redirect shell |\n  {{R from other capitalisation}}\n}}\n[[Category:Main Page| ]]\n[[Category:Protected pages associated with Main Page articles]]'
							}
						]
					},
					{
						pageid: 67192006,
						ns: 2,
						title: 'User:Novem Linguae',
						revisions: [
							{
								contentformat: 'text/x-wiki',
								contentmodel: 'wikitext',
								content: '__NOTOC__'
							}
						]
					}
				]
			}
		};
		const output = {
			'Main page': '#REDIRECT [[Main Page]]\n\n\n{{Redirect shell |\n  {{R from other capitalisation}}\n}}\n[[Category:Main Page| ]]\n[[Category:Protected pages associated with Main Page articles]]',
			'User:Novem Linguae': '__NOTOC__'
		};
		expect( controller.simplifyQueryRevisionsObject( queryRevisionsObject ) ).toStrictEqual( output );
	} );
} );
