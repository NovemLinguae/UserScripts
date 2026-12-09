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
} );
