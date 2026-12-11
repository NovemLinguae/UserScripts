const { VoteCounterController } = require( '../modules/VoteCounterController.js' );

describe( 'isCommonsDeletionRequest(title, dbName)', () => {
	const controller = new VoteCounterController();

	it.each( Object.entries( {
		'Should detect a file deletion request': {
			title: 'Commons:Deletion_requests/File:LoliWikipetan.jpg',
			dbName: 'commonswiki',
			expected: true
		},
		'Should detect a mass deletion request': {
			title: 'Commons:Deletion_requests/Files_uploaded_by_Dronebogus',
			dbName: 'commonswiki',
			expected: true
		},
		'Should detect a category deletion request': {
			title: 'Commons:Deletion_requests/Category:Rule_34_of_Wikipe-tan',
			dbName: 'commonswiki',
			expected: true
		},
		'Should not detect a daily log page': {
			title: 'Commons:Deletion_requests/2026/12/11',
			dbName: 'commonswiki',
			expected: false
		},
		'Should not detect an archive page': {
			title: 'Commons:Deletion_requests/Archive/2026/12/11',
			dbName: 'commonswiki',
			expected: false
		},
		'Should not detect the main deletion requests page': {
			title: 'Commons:Deletion_requests',
			dbName: 'commonswiki',
			expected: false
		},
		'Should not detect other Commons pages': {
			title: 'Commons:Undeletion_requests/Current_requests',
			dbName: 'commonswiki',
			expected: false
		},
		'Should not detect other wikis': {
			title: 'Commons:Deletion_requests/File:Example.jpg',
			dbName: 'enwiki',
			expected: false
		}
	} ) )( '%s', ( description, { title, dbName, expected } ) => {
		expect( controller.isCommonsDeletionRequest( title, dbName ) ).toBe( expected );
	} );
} );

describe( 'removeCommonsClosingStatement(wikicode)', () => {
	const controller = new VoteCounterController();

	it.each( Object.entries( {
		'Should remove Deleted:': {
			wikicode: "* {{vd}} ~~~~\n----\n'''Deleted:''' per nomination. ~~~~\n{{delf}}",
			expected: '* {{vd}} ~~~~\n----\n\n{{delf}}'
		},
		'Should remove Kept:': {
			wikicode: "* {{vk}} ~~~~\n----\n'''Kept:''' in use. ~~~~\n{{delf}}",
			expected: '* {{vk}} ~~~~\n----\n\n{{delf}}'
		},
		'Should remove Kept with the colon outside the bold': {
			wikicode: "'''Kept''': no valid reason for deletion. ~~~~",
			expected: ''
		},
		'Should remove Speedy deleted:': {
			wikicode: "'''Speedy deleted:''' copyvio. ~~~~",
			expected: ''
		},
		'Should not remove a bold delete vote': {
			wikicode: "'''Delete''' per nom. ~~~~",
			expected: "'''Delete''' per nom. ~~~~"
		},
		'Should not remove a bold keep vote': {
			wikicode: "* '''Keep''' in use. ~~~~",
			expected: "* '''Keep''' in use. ~~~~"
		}
	} ) )( '%s', ( description, { wikicode, expected } ) => {
		expect( controller.removeCommonsClosingStatement( wikicode ) ).toBe( expected );
	} );
} );

describe( 'countVotesForEntirePage()', () => {
	let insertedHtml;
	let controller;

	beforeEach( () => {
		insertedHtml = null;
		controller = new VoteCounterController();
		controller.listOfValidVoteStrings = controller.getListOfValidVoteStrings();
		controller.insertHtmlAtTopOnly = ( html ) => {
			insertedHtml = html;
		};
	} );

	it( 'Should count a closed Commons deletion request, adding a delete vote for the nominator and ignoring the closer', () => {
		controller.isCommonsDR = true;
		controller.wikicode = `{{delh}}
=== [[:File:Wikipe-tan Nude.png]] ===
I don't see what possible educational purpose this image could ever serve. ~~~~
:And how exactly is it "extremely low quality?" ~~~~
*{{vd}} This is ... not a great idea. ~~~~
*'''Comment''' I've preemptively nominated a bunch of similar uploads. ~~~~
*{{vd}} I simply hate this. ~~~~
{{vd}} per Rhododendrites. ~~~~
*{{vk}} In scope. ~~~~
----
'''Deleted:''' per nomination. ~~~~
{{delf}}
`;
		controller.countVotesForEntirePage();
		expect( insertedHtml ).toBe( '<div id="VoteCounter"><span style="font-weight: bold;">1 Keep, 4 Delete</span> <small>(approximately)</small><br /><span style="font-weight: bold;">20% <abbr title="Keep, Stubify, TNT">Keep-ish</abbr>, 80% <abbr title="Delete, Redirect, Merge, Draftify, Userfy">Delete-ish</abbr></span></div>' );
	} );

	it( 'Should not add a delete vote or percentages for a GAR', () => {
		controller.wikicode = "=== GAR ===\n* '''Keep''' ~~~~\n* '''Delist''' ~~~~";
		controller.countVotesForEntirePage();
		expect( insertedHtml ).toBe( '<div id="VoteCounter"><span style="font-weight: bold;">1 Keep, 1 Delist</span> <small>(approximately)</small></div>' );
	} );
} );
