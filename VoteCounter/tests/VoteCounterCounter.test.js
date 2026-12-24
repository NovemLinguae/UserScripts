const { VoteCounterCounter } = require( '../modules/VoteCounterCounter.js' );

// Babel is required to use ES6 module syntax
// Copy package.json and .babelrc from a project that already has this working
// Babel tutorial: https://www.sitepoint.com/babel-beginners-guide/
// Don't forget to change all your classes to "export class"

describe( 'convertWikicodeHeadingToHTMLSectionID(lineOfWikicode)', () => {
	const vcc = new VoteCounterCounter( '', [] );

	it.each( Object.entries( {
		'Should handle heading level 2': {
			lineOfWikicode: '==Test==',
			expected: 'Test'
		},
		'Should handle heading level 4': {
			lineOfWikicode: '====Test====',
			expected: 'Test'
		},
		'Should delete spaces touching == internally': {
			lineOfWikicode: '== Test ==',
			expected: 'Test'
		},
		'Should delete spaces touching == externally': {
			lineOfWikicode: '==Test== ',
			expected: 'Test'
		},
		'Should change spaces to underscores': {
			lineOfWikicode: '==Test test==',
			expected: 'Test_test'
		},
		'Should delete wikilink brackets': {
			lineOfWikicode: '==[[Test]]==',
			expected: 'Test'
		},
		'Should delete bold': {
			lineOfWikicode: '==\'\'\'Test\'\'\'==',
			expected: 'Test'
		},
		'Should delete italic': {
			lineOfWikicode: '==\'\'Test\'\'==',
			expected: 'Test'
		},
		'Should handle {{tlx}}': {
			lineOfWikicode: '=== Proposal 22: Add short description and shorten {{tlx|GANentry}} ===',
			expected: 'Proposal_22:_Add_short_description_and_shorten_{{GANentry}}'
		},
		'Should handle {{u}}': {
			lineOfWikicode: '== {{U|Pvmoutside}} autopatrolled rights ==',
			expected: 'Pvmoutside_autopatrolled_rights'
		},
		'Should handle piped wikilinks, e.g. [[User:abc|abc]]': {
			lineOfWikicode: '== Requesting lift of Topic Ban on Sports Articles from [[User:NicholasHui|NicholasHui]] ==',
			expected: 'Requesting_lift_of_Topic_Ban_on_Sports_Articles_from_NicholasHui'
		},
		'Should convert multiple spaces to one space': {
			lineOfWikicode: '====Proposal A:  IBAN Between [[User:BrownHairedGirl]] and [[User:Laurel Lodged]]==== ',
			expected: 'Proposal_A:_IBAN_Between_User:BrownHairedGirl_and_User:Laurel_Lodged'
		},
		'Should handle HTML tags': {
			lineOfWikicode: '== Survey_<small>(tagline)</small> ==',
			expected: 'Survey_(tagline)'
		},
		'Should handle HTML tags with invisible whitespace': {
			lineOfWikicode: '=== <span class="anchor" id="Survey (page mover-specific move protection)"></span> Survey (mover protection)===',
			expected: 'Survey_(mover_protection)'
		},
		'Should handle greater-than signs inside single-quoted attributes': {
			lineOfWikicode: "== <span title='A > B'></span> Heading ==",
			expected: 'Heading'
		},
		'Should delete {{anchor}} templates': {
			lineOfWikicode: '=== {{anchor|Google test}}Search test ===',
			expected: 'Search_test'
		},
		'Should delete {{Anchor}} templates with spaces': {
			lineOfWikicode: '=== {{Anchor|Google test}} Search test ===',
			expected: 'Search_test'
		}
	} ) )( '%s', ( description, { lineOfWikicode, expected } ) => {
		expect( vcc.convertWikicodeHeadingToHTMLSectionID( lineOfWikicode ) ).toEqual( expected );
	} );
} );

describe( 'getHeadingForJQuery()', () => {
	it( 'Should handle nowiki tags inside a quoted anchor attribute', () => {
		const lineOfWikicode = '==== <span class="anchor" id="Final <nowiki>{{AfD/dated}}</nowiki> rewrite"></span> First <nowiki>{{AfD/dated}}</nowiki> rewrite====';
		const counter = new VoteCounterCounter( lineOfWikicode, [] );
		expect( counter.getHeadingForJQuery() ).toEqual( '[id="First_{{AfD/dated}}_rewrite"]' );
	} );

	it( 'Should escape double quotes and backslashes', () => {
		const counter = new VoteCounterCounter( String.raw`== a\"b "c" ==`, [] );
		expect( counter.getHeadingForJQuery() ).toEqual( String.raw`[id="a\\\"b_\"c\""]` );
	} );
} );

describe( 'Vote templates', () => {
	const { VoteCounterController } = require( '../modules/VoteCounterController.js' );
	const votesToCount = new VoteCounterController().getListOfValidVoteStrings();

	it.each( Object.entries( {
		'Should count {{vd}} as delete': {
			wikicode: '* {{vd}} per nom. ~~~~',
			expected: { delete: 1 }
		},
		'Should count {{Vd}} with a capital letter as delete': {
			wikicode: '* {{Vd}} per nom. ~~~~',
			expected: { delete: 1 }
		},
		'Should count {{vd|Delete all}} with a parameter as delete': {
			wikicode: '* {{vd|Delete all}} - All files. ~~~~',
			expected: { delete: 1 }
		},
		'Should count {{Vote delete}} as delete': {
			wikicode: '* {{Vote delete}}, and the alts too. ~~~~',
			expected: { delete: 1 }
		},
		'Should count {{Vote_delete}} with an underscore as delete': {
			wikicode: '* {{Vote_delete}} ~~~~',
			expected: { delete: 1 }
		},
		'Should count {{Vote speedy}} and {{Weak delete}} as delete': {
			wikicode: '* {{Vote speedy}} ~~~~\n* {{Weak delete}} ~~~~',
			expected: { delete: 2 }
		},
		'Should count the same template 3 times in a row as 1 vote': {
			wikicode: ':* {{Vote delete}} {{Vote delete}} {{Vote delete}}\n:This isn\'t educational. ~~~~',
			expected: { delete: 1 }
		},
		'Should count a template followed by the same bold vote as 1 vote': {
			wikicode: '* {{vd}} \'\'\'Delete\'\'\' per nom. ~~~~',
			expected: { delete: 1 }
		},
		'Should count {{keep}}, {{vk}}, {{vsk}}, and {{Vote keep}} as keep': {
			wikicode: '* {{keep}} ~~~~\n* {{vk}} ~~~~\n* {{vsk}} ~~~~\n* {{Vote keep}} ~~~~',
			expected: { keep: 4 }
		},
		'Should count {{Vote speedykeep}}, {{Weak keep}}, {{Strong keep}}, and {{Vote keep category}} as keep': {
			wikicode: '* {{Vote speedykeep}} ~~~~\n* {{Weak keep}} ~~~~\n* {{Strong keep}} ~~~~\n* {{Vote keep category|Category:A}} ~~~~',
			expected: { keep: 4 }
		},
		'Should count support templates': {
			wikicode: '* {{Support}} ~~~~\n* {{Strong support}} ~~~~\n* {{Weak support}} ~~~~\n* {{Agree}} ~~~~',
			expected: { support: 3, '(?<!dis)agree': 1 }
		},
		'Should count oppose templates': {
			wikicode: '* {{Oppose}} ~~~~\n* {{Strong oppose}} ~~~~\n* {{Weak oppose}} ~~~~\n* {{Disagree}} ~~~~',
			expected: { oppose: 3, disagree: 1 }
		},
		'Should count {{Neutral}} and {{abstain|sitting this one out}} as neutral': {
			wikicode: '* {{Neutral}} ~~~~\n* I am {{abstain|sitting this one out}} other than to {{comment|note}}: blah ~~~~',
			expected: { neutral: 2 }
		},
		'Should count {{Vote wait}} and {{On hold}} as wait': {
			wikicode: '* {{Vote wait}} ~~~~\n* {{On hold}} ~~~~',
			expected: { wait: 2 }
		},
		'Should count move, merge, rename, redirect, and disambiguate templates': {
			wikicode: '* {{Vote move}} ~~~~\n* {{Vote merge|Category:A|Category:B}} ~~~~\n* {{Vote rename category|Category:A|Category:B}} ~~~~\n* {{Vote redirect|Category:A|Category:B}} ~~~~\n* {{Vote disambiguate category|Category:A}} ~~~~',
			expected: { merge: 1, redirect: 1, '(?<!re)move': 1, disambiguate: 1, rename: 1 }
		},
		'Should count {{Restore}} as restore': {
			wikicode: '* {{Restore}} ~~~~',
			expected: { restore: 1 }
		},
		'Should count {{Delist}} and {{Delistandreplace}} as delist': {
			wikicode: '* {{Delist}} ~~~~\n* {{Delistandreplace}} ~~~~',
			expected: { delist: 2 }
		},
		'Should count {{Withdraw}} as withdraw': {
			wikicode: '* {{Withdraw}} ~~~~',
			expected: { withdraw: 1 }
		},
		'Should not count templates that are not votes': {
			wikicode: '* {{Comment}} blah ~~~~\n* {{Info}} blah ~~~~\n* {{Question}} blah ~~~~\n* {{Request}} ~~~~\n* {{No proposal}} ~~~~\n* {{Warning sign}} ~~~~\n* {{Unsupport}} ~~~~',
			expected: {}
		},
		'Should not count {{Delete}}, which is a deletion tag, not a vote': {
			wikicode: '{{Delete|reason=Out of scope}}',
			expected: {}
		},
		'Should not count quote templates containing vote words': {
			wikicode: ':: {{tq|I vote keep}} is not a vote. {{talkquote|delete it}} ~~~~',
			expected: {}
		},
		'Should not count struck vote templates': {
			wikicode: '* <s>{{vd}}</s> {{vk}} changed my mind. ~~~~',
			expected: { keep: 1 }
		},
		'Should count templates and bold votes together': {
			wikicode: '* \'\'\'Delete:\'\'\' blah ~~~~\n* {{vd}} per nom ~~~~\n* {{keep}} ~~~~\n* \'\'\'Speedy Delete\'\'\', blah ~~~~',
			expected: { keep: 1, delete: 3 }
		}
	} ) )( '%s', ( description, { wikicode, expected } ) => {
		const vcc = new VoteCounterCounter( wikicode, votesToCount );
		expect( vcc.getVotes() ).toEqual( expected );
	} );

	it( 'Should generate a vote string', () => {
		const wikicode = '* {{vd}} ~~~~\n* {{Vote delete}} ~~~~\n* {{vk}} ~~~~';
		const vcc = new VoteCounterCounter( wikicode, votesToCount );
		expect( vcc.getVoteString() ).toEqual( '1 Keep, 2 Delete' );
		expect( vcc.getVoteSum() ).toEqual( 3 );
	} );
} );

describe( 'Bold votes', () => {
	const { VoteCounterController } = require( '../modules/VoteCounterController.js' );
	const votesToCount = new VoteCounterController().getListOfValidVoteStrings();

	it( 'Should not count disagree as agree', () => {
		const wikicode = "* '''Disagree''' ~~~~\n* '''Agree''' ~~~~";
		const vcc = new VoteCounterCounter( wikicode, votesToCount );
		expect( vcc.getVoteString() ).toEqual( '1 Agree, 1 Disagree' );
	} );
} );
