/* eslint-disable quotes */

import { UnblockReviewWikitext } from '../modules/UnblockReviewWikitext.js';

// Babel is required to use ES6 module syntax
// Copy package.json and .babelrc from a project that already has this working
// Babel tutorial: https://www.sitepoint.com/babel-beginners-guide/

const unblockReview = new UnblockReviewWikitext();
const DEFAULT_DECLINE_REASON = `{{subst:Decline reason here}}`;

describe( 'splitRenderedReason', () => {
	test( 'Separates displayed template links without splitting templates with parameters', () => {
		expect( unblockReview.splitRenderedReason( 'See {{request edit}} and {{other|value}}.' ) )
			.toEqual( [ 'See ', '{{request edit}}', ' and {{other|value}}.' ] );
	} );
} );

describe( 'processWaitForBlockingAdmin', () => {
	test.each( [
		[ '{{unblock|reason=Please reconsider [[Help:Appeal|this]] {{u|Example}}|category=}}', 'Please reconsider [[Help:Appeal|this]] {{u|Example}}' ],
		[ '{{unblock|1=Please reconsider|reason=Other reason}}', 'Please reconsider' ],
		[ '{{unblock|Please reconsider|category=}}', 'Please reconsider' ],
		[ '{{unblock|reason=Please reconsider <nowiki>a|b=c</nowiki>}}', 'Please reconsider <nowiki>a|b=c</nowiki>' ]
	] )( 'Preserves the original reason from %s', ( template, reason ) => {
		const result = unblockReview.processWaitForBlockingAdmin( template, 'Please reconsider', 'Admin', false, { index: 0, count: 1 } );
		expect( result ).toBe( `{{Unblock on hold|1=Admin|2=${ reason }|3=~~~~}}` );
	} );

	test( 'Allows a blank administrator and an unblock request without a reason', () => {
		expect( unblockReview.processWaitForBlockingAdmin(
			'{{Unblock}}', 'Please provide a reason as to why you should be unblocked', '', false, { index: 0, count: 1 }
		) ).toBe( '{{Unblock on hold|1=|2=|3=~~~~}}' );
	} );

	test( 'Rejects unsupported username requests and unsafe administrator names', () => {
		expect( () => unblockReview.processWaitForBlockingAdmin( '{{unblock-un|Alex|Please reconsider}}', 'Alex|Please reconsider', 'Admin', true ) )
			.toThrow( 'username requests' );
		expect( () => unblockReview.processWaitForBlockingAdmin( '{{unblock|Please reconsider}}', 'Please reconsider', 'Admin|3=Other' ) )
			.toThrow( 'Invalid blocking administrator' );
	} );

	test( 'Selects the clicked request among identical requests', () => {
		expect( unblockReview.processWaitForBlockingAdmin(
			'{{unblock|reason=Please reconsider}}\n{{unblock|reason=Please reconsider}}',
			'Please reconsider', 'Admin', false, { index: 1, count: 2 }
		) ).toBe( '{{unblock|reason=Please reconsider}}\n{{Unblock on hold|1=Admin|2=Please reconsider|3=~~~~}}' );
	} );

	test( 'Requires a clicked request position', () => {
		expect( () => unblockReview.processWaitForBlockingAdmin(
			'{{unblock|reason=Please reconsider}}', 'Please reconsider', 'Admin'
		) ).toThrow( 'Unable to identify the clicked open unblock request' );
	} );

	test( 'Does not consume a later template when a comment contains opening braces', () => {
		expect( unblockReview.processWaitForBlockingAdmin(
			'{{unblock|reason=Please reconsider <!-- {{ -->}}\n{{other}} }}',
			'Please reconsider', 'Admin', false, { index: 0, count: 1 }
		) ).toBe( '{{Unblock on hold|1=Admin|2=Please reconsider <!-- {{ -->|3=~~~~}}\n{{other}} }}' );
	} );
} );

describe( 'request positions for pausing', () => {
	test( 'Requires a clicked request position for pausing and unpausing', () => {
		expect( () => unblockReview.processWaitForUserResponse(
			'{{unblock|reason=Please reconsider}}', 'Please reconsider', false
		) ).toThrow( 'Unable to identify the clicked open unblock request' );
		expect( () => unblockReview.processUnpause(
			'{{unblock|reason=Please reconsider|idletimestamp=20261119104225}}', 'Please reconsider', false
		) ).toThrow( 'Unable to identify the clicked open unblock request' );
	} );
} );

describe( 'processRemoveHold', () => {
	test.each( [
		[ '{{Unblock on hold|1=Admin|2=Please [[Help:Appeal|reconsider]] {{u|Example}}|3=Signature}}',
			'Please reconsider Example', 'Please [[Help:Appeal|reconsider]] {{u|Example}}' ],
		[ '{{Unblock_on_hold|Admin|Please reconsider|Signature}}', 'Please reconsider', 'Please reconsider' ],
		[ '{{Unblock on hold|2=Other|reason=Please reconsider|1=Admin}}', 'Please reconsider', 'Please reconsider' ],
		[ '{{Unblock on hold|1=Admin|2=|3=Signature}}', '', '' ],
		[ '{{Unblock on hold|1=Admin|3=Signature}}', 'Please include the original unblock request.', '' ]
	] )( 'Restores the original reason from %s', ( template, rendered, reason ) => {
		expect( unblockReview.processRemoveHold( template, rendered ) ).toBe( '{{Unblock|reason=' + reason + '}}' );
	} );

	test( 'Ignores on-hold templates in nowiki and comments', () => {
		const wikitext = '<nowiki>{{Unblock on hold|1=A|2=Please reconsider|3=X}}</nowiki>\n' +
			'<!-- {{Unblock on hold|1=B|2=Please reconsider|3=X}} -->\n' +
			'{{Unblock on hold|1=C|2=Please reconsider|3=X}}';
		expect( unblockReview.processRemoveHold( wikitext, 'Please reconsider' ) ).toBe(
			'<nowiki>{{Unblock on hold|1=A|2=Please reconsider|3=X}}</nowiki>\n' +
			'<!-- {{Unblock on hold|1=B|2=Please reconsider|3=X}} -->\n{{Unblock|reason=Please reconsider}}'
		);
	} );

	test( 'Rejects ambiguous or missing matches', () => {
		const wikitext = '{{Unblock on hold|1=A|2=Please reconsider|3=X}}\n{{Unblock on hold|1=B|2=Please reconsider|3=Y}}';
		expect( () => unblockReview.processRemoveHold( wikitext, 'Please reconsider' ) ).toThrow( 'Too many matching' );
		expect( () => unblockReview.processRemoveHold( wikitext, 'Another reason' ) ).toThrow( 'Unable to find' );
		expect( () => unblockReview.processRemoveHold(
			'{{Unblock on hold|1=A|2=Please reconsider something else|3=X}}', 'Please reconsider'
		) ).toThrow( 'Unable to find' );
	} );
} );

describe( 'processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline )', () => {
	test( 'Requires a valid clicked request position', () => {
		for ( const position of [ undefined, null ] ) {
			expect( () => unblockReview.processAcceptOrDecline(
				'{{unblock|reason=Please reconsider.}}', 'Please reconsider.', 'No.', DEFAULT_DECLINE_REASON, 'decline',
				false, position
			) ).toThrow( 'Unable to identify the clicked open unblock request' );
		}
	} );

	test( 'Declines a long selected request and validates its entire reason', () => {
		const text = 'Please reconsider this request. '.repeat( 600 );
		const reason = '<small>Introduction.</small>{{pb}}\n' + text + '[[User:Example|Example]]';
		const rendered = 'Introduction.\n' + text + 'Example';
		const wikitext = '{{unblock|reason=' + reason + '}}';
		const position = { index: 0, count: 1 };
		expect( unblockReview.processAcceptOrDecline(
			wikitext, rendered, 'No.', DEFAULT_DECLINE_REASON, 'decline', false, position
		) ).toBe( '{{unblock reviewed|decline=No. ~~~~|1=' + reason + '}}' );
		expect( () => unblockReview.processAcceptOrDecline(
			wikitext, rendered.replace( /Example$/, 'Someone else' ), 'No.', DEFAULT_DECLINE_REASON, 'decline', false, position
		) ).toThrow( 'clicked request reason did not match its wikitext' );
	} );

	test( 'Declines a long selected request without word characters', () => {
		const reason = '!'.repeat( 18000 );
		expect( unblockReview.processAcceptOrDecline(
			'{{unblock|reason=' + reason + '}}', reason, 'No.', DEFAULT_DECLINE_REASON, 'decline',
			false, { index: 0, count: 1 }
		) ).toBe( '{{unblock reviewed|decline=No. ~~~~|1=' + reason + '}}' );
	} );

	test( 'Matches rendered templates and pings across long request chunks', () => {
		const text = 'Please reconsider this request. '.repeat( 20 );
		const reason = text + '{{ping|Example}} and {{tl|request edit}}.';
		const rendered = text + '@Example: and {{request edit}}.';
		expect( unblockReview.processAcceptOrDecline(
			'{{unblock|reason=' + reason + '}}', rendered, 'No.', DEFAULT_DECLINE_REASON, 'decline',
			false, { index: 0, count: 1 }
		) ).toBe( '{{unblock reviewed|decline=No. ~~~~|1=' + reason + '}}' );
	} );

	test.each( [ 'syntaxhighlight', 'source' ] )(
		'Ignores %s examples and preserves their indentation', ( tag ) => {
			const example = `<${ tag } lang="wikitext">\n:{{unblock|reason=Please reconsider.}}\n</${ tag }>`;
			const wikitext = `${ example }\n{{unblock|reason=Please reconsider.}}`;
			expect( unblockReview.processAcceptOrDecline(
				wikitext, 'Please reconsider.', 'No.', DEFAULT_DECLINE_REASON, 'decline', false, { index: 0, count: 1 }
			) ).toBe( `${ example }\n{{unblock reviewed|decline=No. ~~~~|1=Please reconsider.}}` );
		}
	);

	test( 'Does not mistake literal closing braces within a request for its end', () => {
		const wikitext = '{{unblock|reason=Please reconsider <syntaxhighlight>}}</syntaxhighlight> this.}}\n{{unblock|reason=Other.}}';
		const ranges = unblockReview.getOpenUnblockRequestRanges( wikitext );
		expect( ranges.map( ( range ) => wikitext.slice( range.start, range.end ) ) ).toEqual( [
			'{{unblock|reason=Please reconsider <syntaxhighlight>}}</syntaxhighlight> this.}}',
			'{{unblock|reason=Other.}}'
		] );
	} );

	test( 'Counts real requests around literal examples and ignores tags within comments', () => {
		const wikitext = '<!-- <nowiki> <syntaxhighlight> -->\n<source/>\n' +
			'{{unblock|reason=First.}}\n<SYNTAXHIGHLIGHT lang="WikiText">\n' +
			'<!-- <nowiki> -->{{unblock|reason=Example.}}\n</SYNTAXHIGHLIGHT>\n{{unblock|reason=Second.}}';
		expect( unblockReview.processAcceptOrDecline(
			wikitext, 'Second.', 'No.', DEFAULT_DECLINE_REASON, 'decline', false, { index: 1, count: 2 }
		) ).toBe( wikitext.replace( '{{unblock|reason=Second.}}', '{{unblock reviewed|decline=No. ~~~~|1=Second.}}' ) );
		expect( () => unblockReview.processAcceptOrDecline(
			wikitext, 'Second.', 'No.', DEFAULT_DECLINE_REASON, 'decline', false, { index: 0, count: 1 }
		) ).toThrow( 'Open unblock request count mismatch' );
	} );

	test( 'Declines the selected username request when rendered whitespace differs', () => {
		const reason = 'First sentence.\n\n "Second sentence.\nThird sentence."';
		const rendered = 'Alex|First sentence.\n\n"Second sentence.\nThird sentence."';
		const first = '{{unblock-un|1=Alex|reason=Different.}}';
		const second = '{{unblock-un|1=Alex|reason=' + reason + '}}';
		const position = { index: 1, count: 2 };
		expect( unblockReview.processAcceptOrDecline(
			first + '\n' + second, rendered, 'No.', DEFAULT_DECLINE_REASON, 'decline', true, position
		) ).toBe( first + '\n{{unblock-un reviewed|decline=No. ~~~~|1=Alex|reason=' + reason + '}}' );
		expect( () => unblockReview.processAcceptOrDecline(
			first + '\n' + second, rendered.replace( 'Third', 'Wrong' ), 'No.', DEFAULT_DECLINE_REASON, 'decline', true, position
		) ).toThrow( 'clicked request reason did not match its wikitext' );
	} );

	test( 'Declines the selected request with rendered pings while preserving their wikitext', () => {
		const first = '{{unblock|reason=Please review {{ping|Other user}}.}}';
		const second = '{{unblock|reason=Please review {{ping|Example user}} {{ping|نوفاك اتشمان}}.}}';
		const rendered = 'Please review @Example user: @نوفاك اتشمان:.';
		const position = { index: 1, count: 2 };
		expect( unblockReview.processAcceptOrDecline(
			first + '\n' + second, rendered, 'No.', DEFAULT_DECLINE_REASON, 'decline', false, position
		) ).toBe(
			first + '\n{{unblock reviewed|decline=No. ~~~~|1=Please review {{ping|Example user}} {{ping|نوفاك اتشمان}}.}}'
		);
		expect( () => unblockReview.processAcceptOrDecline(
			first + '\n' + second, 'Please review @Wrong user: @نوفاك اتشمان:.',
			'No.', DEFAULT_DECLINE_REASON, 'decline', false, position
		) ).toThrow( 'clicked request reason did not match its wikitext' );
	} );

	test( 'Matches pings alongside multiline links and a signature', () => {
		const reason = 'See https://example.org/?title=Article&oldid=123.\n' +
			'{{ping|Example}} see [[Article#Section| the article]]. ' +
			'[[User:Editor|Editor]] ([[User talk:Editor#top|talk]]) 22:14, 29 November 2026 (UTC)';
		const rendered = 'See https://example.org/?title=Article&oldid=123.\n' +
			'@Example: see  the article. Editor (talk) 22:14, 29 November 2026 (UTC)';
		const original = '{{unblock|reason= ' + reason + '}}';
		const reviewed = '{{unblock reviewed|decline=No. ~~~~|1=' + reason + '}}';
		expect( unblockReview.processAcceptOrDecline(
			original, rendered, 'No.', DEFAULT_DECLINE_REASON, 'decline', false, { index: 0, count: 1 }
		) ).toBe( reviewed );
	} );

	test( 'Selects the request with the matching external-link label', () => {
		const wikitext = `{{unblock|reason=See [https://example.org/other other].}}\n{{unblock|reason=See [https://example.org/path?x=1&y=2 the discussion].}}`;
		const appealReason = `See the discussion.`;
		const differentAppealReason = `See a different discussion.`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = `{{unblock|reason=See [https://example.org/other other].}}\n{{unblock reviewed|decline=Insufficient. ~~~~|1=See [https://example.org/path?x=1&y=2 the discussion].}}`;
		const expectedError = 'clicked request reason did not match its wikitext';
		expect( unblockReview.processAcceptOrDecline( wikitext, appealReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 1, count: 2 } ) ).toBe( expected );
		expect( () => unblockReview.processAcceptOrDecline( wikitext, differentAppealReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 1, count: 2 } ) ).toThrow( expectedError );
	} );

	test( 'Declines a request with numeric entities in its signature', () => {
		const reason = 'Please review [[Draft:HSTX-I]]. [[User:H&#38;M collab|H&#38;M collab]] ([[User talk:H&#38;M collab#top|talk]]) 23:19, 25 November 2026 (UTC)';
		const rendered = 'Please review Draft:HSTX-I. H&M collab (talk) 23:19, 25 November 2026 (UTC)';
		const decline = 'Please create individual accounts and see [[User_talk:H%26M_collab|this talk page]].';
		const original = '{{unblock|reason=' + reason + '}}';
		expect( unblockReview.processAcceptOrDecline(
			original, rendered, decline, DEFAULT_DECLINE_REASON, 'decline', false, { index: 0, count: 1 }
		) ).toBe( '{{unblock reviewed|decline=' + decline + ' ~~~~|1=' + reason + '}}' );
	} );

	test.each( [ '&#38;', '&#00038;', '&#x26;', '&#X0026;', '&amp;' ] )(
		'Matches %s only to the same rendered character', ( entity ) => {
			const original = '{{unblock|reason=H' + entity + 'M}}';
			expect( unblockReview.processAcceptOrDecline(
				original, 'H&M', 'No', DEFAULT_DECLINE_REASON, 'decline', false, { index: 0, count: 1 }
			) ).toBe( '{{unblock reviewed|decline=No ~~~~|1=H' + entity + 'M}}' );
			expect( () => unblockReview.processAcceptOrDecline(
				original, 'H#M', 'No', DEFAULT_DECLINE_REASON, 'decline', false, { index: 0, count: 1 }
			) ).toThrow( 'clicked request reason did not match its wikitext' );
		}
	);

	test( 'Matches encoded ampersands in the selected request', () => {
		const original = '{{unblock|reason=H&#38;M}}';
		const reviewed = '{{unblock reviewed|decline=No ~~~~|1=H&#38;M}}';
		expect( unblockReview.processAcceptOrDecline(
			original, 'H&M', 'No', DEFAULT_DECLINE_REASON, 'decline', false, { index: 0, count: 1 }
		) ).toBe( reviewed );
		expect( unblockReview.processAcceptOrDecline(
			original + '\n' + original, 'H&M', 'No', DEFAULT_DECLINE_REASON, 'decline', false, { index: 1, count: 2 }
		) ).toBe( original + '\n' + reviewed );
	} );

	test( 'Matches template links without accepting a different displayed template name', () => {
		const position = { index: 0, count: 1 };
		const reason = 'See {{request edit}}';
		const original = '{{unblock|reason=See {{tl|request edit}}}}';
		expect( unblockReview.processAcceptOrDecline(
			original, reason, 'No', DEFAULT_DECLINE_REASON, 'decline', false, position
		) ).toBe( '{{unblock reviewed|decline=No ~~~~|1=See {{tl|request edit}}}}' );
		expect( () => unblockReview.processAcceptOrDecline(
			'{{unblock|reason=See {{tl|different}}}}', reason, 'No', DEFAULT_DECLINE_REASON, 'decline', false, position
		) ).toThrow( 'clicked request reason did not match its wikitext' );
	} );

	test( 'Matches template links when declining and when pausing', () => {
		const original = '{{unblock|reason=See {{tl|request edit}} and {{tl|another}}}}';
		const reason = 'See {{request edit}} and {{another}}';
		expect( unblockReview.processAcceptOrDecline(
			original, reason, 'No', DEFAULT_DECLINE_REASON, 'decline', false, { index: 0, count: 1 }
		) ).toBe( '{{unblock reviewed|decline=No ~~~~|1=See {{tl|request edit}} and {{tl|another}}}}' );
		expect( unblockReview.processWaitForUserResponse(
			original, reason, false, { index: 0, count: 1 }
		) ).toBe( '{{unblock|reason=See {{tl|request edit}} and {{tl|another}}|idletimestamp={{subst:CURRENTTIMESTAMP}}}}' );
	} );

	test( 'Matches rendered non-breaking spaces in the selected request', () => {
		const appealReason = 'Blocked\u00a0:(';
		const original = '{{unblock|reason=Blocked :(}}';
		const other = '{{unblock|reason=Blocked :)}}';
		const reviewed = '{{unblock reviewed|decline=Insufficient. ~~~~|1=Blocked :(}}';
		expect( unblockReview.processAcceptOrDecline(
			other + '\n' + original, appealReason, 'Insufficient.', DEFAULT_DECLINE_REASON, 'decline', false, { index: 1, count: 2 }
		) ).toBe( other + '\n' + reviewed );
		expect( unblockReview.processAcceptOrDecline(
			original + '\n' + original, appealReason, 'Insufficient.', DEFAULT_DECLINE_REASON, 'decline', false, { index: 1, count: 2 }
		) ).toBe( original + '\n' + reviewed );
		expect( () => unblockReview.processAcceptOrDecline(
			other, appealReason, 'Insufficient.', DEFAULT_DECLINE_REASON, 'decline', false, { index: 0, count: 1 }
		) ).toThrow( 'clicked request reason did not match its wikitext' );
	} );

	test( 'Declines a request with colon-prefixed wikilinks', () => {
		const wikitext = `{{unblock|reason=See [[:fr:Example]] and [[:Category:Example|the category]].}}`;
		const appealReason = `See fr:Example and the category.`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = `{{unblock reviewed|decline=Insufficient. ~~~~|1=See [[:fr:Example]] and [[:Category:Example|the category]].}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, appealReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Normal', () => {
		const wikitext = `Test {{unblock|reason=Your reason here [[User:Filipe46|Filipe46]] ([[User talk:Filipe46#top|talk]]) 21:54, 25 November 2021 (UTC)}} Test`;
		const paramsAndReason = `Your reason here `;
		const acceptDeclineReason = `Insufficient. ~~~~`;
		const acceptOrDecline = `decline`;
		const expected = `Test {{unblock reviewed|decline=Insufficient. ~~~~|1=Your reason here [[User:Filipe46|Filipe46]] ([[User talk:Filipe46#top|talk]]) 21:54, 25 November 2021 (UTC)}} Test`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Colon in front of {{Unblock}}', () => {
		const wikitext = `:{{unblock|reason=Your reason here [[User:Filipe46|Filipe46]] ([[User talk:Filipe46#top|talk]]) 21:54, 25 November 2021 (UTC)}}`;
		const paramsAndReason = `Your reason here `;
		const acceptDeclineReason = `Insufficient. ~~~~`;
		const acceptOrDecline = `decline`;
		const expected = `{{unblock reviewed|decline=Insufficient. ~~~~|1=Your reason here [[User:Filipe46|Filipe46]] ([[User talk:Filipe46#top|talk]]) 21:54, 25 November 2021 (UTC)}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Colons in front of 2 {{Unblock}}', () => {
		const wikitext =
`:{{unblock|reason=Test1}}
:{{unblock|reason=Test2}}`;
		const paramsAndReason = `Test2`;
		const acceptDeclineReason = `Insufficient. ~~~~`;
		const acceptOrDecline = `decline`;
		const expected =
`{{unblock|reason=Test1}}
{{unblock reviewed|decline=Insufficient. ~~~~|1=Test2}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 1, count: 2 } ) ).toBe( expected );
	} );

	test( 'Bulleted list and colon in front of {{Unblock}}', () => {
		const wikitext = `*:{{unblock|reason=Your reason here [[User:Filipe46|Filipe46]] ([[User talk:Filipe46#top|talk]]) 21:54, 25 November 2021 (UTC)}}`;
		const paramsAndReason = `Your reason here `;
		const acceptDeclineReason = `Insufficient. ~~~~`;
		const acceptOrDecline = `decline`;
		const expected = `{{unblock reviewed|decline=Insufficient. ~~~~|1=Your reason here [[User:Filipe46|Filipe46]] ([[User talk:Filipe46#top|talk]]) 21:54, 25 November 2021 (UTC)}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'paramsAndReason contains a line break', () => {
		const wikitext =
`==Unblock request==

{{unblock|"Clearly not here to build an encyclopedia"

I would somewhat disagree with you there sir. [[User:Jean Zboncak|Jean Zboncak]] ([[User talk:Jean Zboncak#top|talk]]) 22:54, 30 October 2024 (UTC)}}
Seem’st thou thrive if he did banish thee, arm against thy quarrel.`;
		const paramsAndReason =
`"Clearly not here to build an encyclopedia"
I would somewhat disagree with you there sir. `;
		const acceptDeclineReason = `Insufficient. ~~~~`;
		const acceptOrDecline = `decline`;
		const expected =
`==Unblock request==

{{unblock reviewed|decline=Insufficient. ~~~~|1="Clearly not here to build an encyclopedia"

I would somewhat disagree with you there sir. [[User:Jean Zboncak|Jean Zboncak]] ([[User talk:Jean Zboncak#top|talk]]) 22:54, 30 October 2024 (UTC)}}
Seem’st thou thrive if he did banish thee, arm against thy quarrel.`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Skip <nowiki>{{unblock}}', () => {
		const wikitext =
`<div class="user-block" style="padding: 5px; margin-bottom: 0.5em; border: 1px solid var(--border-color-base, #a2ab91); background-color: var(--background-color-warning-subtle, #fef6e7); color:inherit; min-height: 40px">[[File:Stop x nuvola.svg|40px|left|alt=Stop icon]]<div style="margin-left:45px">You have been '''[[WP:Blocking policy|blocked]]''' '''[[Wikipedia:Blocking_policy#Indefinite_blocks|indefinitely]]''' from editing for [[Wikipedia:Sockpuppetry|abusing multiple accounts]]. Note that multiple accounts are [[Wikipedia:Sockpuppetry#Legitimate uses|allowed]], but '''not for ''[[Wikipedia:Sockpuppetry#Inappropriate uses of alternative accounts|illegitimate]]'' reasons''', and any contributions made while evading blocks or bans  may be [[Wikipedia:Banning policy#Edits by and on behalf of banned editors|reverted]] or [[Wikipedia:Criteria for speedy deletion#G5|deleted]].   </div><div style="margin-left:45px">If you think there are good reasons for being unblocked, please review Wikipedia's [[WP:Guide to appealing blocks|guide to appealing blocks]], then add the following text to the bottom of your talk page: <!-- Copy the text as it appears on your page, not as it appears in this edit area. --><code><nowiki>{{unblock|reason=Your reason here ~~~~}}</nowiki></code>. &nbsp;[[User:Ponyo|<span style="color: Navy;">'''Ponyo'''</span>]]<sup>[[User talk:Ponyo|<span style="color: Navy;">''bons mots''</span>]]</sup> 18:18, 25 October 2024 (UTC)</div></div><!-- Template:uw-sockblock -->

{{unblock|reason=Your reason here [[User:Rathoremohanrathore|Rathoremohanrathore]] ([[User talk:Rathoremohanrathore#top|talk]]) 12:12, 30 October 2024 (UTC)}}
`;
		const paramsAndReason = `Your reason here `;
		const acceptDeclineReason = `Insufficient. ~~~~`;
		const acceptOrDecline = `decline`;
		const expected =
`<div class="user-block" style="padding: 5px; margin-bottom: 0.5em; border: 1px solid var(--border-color-base, #a2ab91); background-color: var(--background-color-warning-subtle, #fef6e7); color:inherit; min-height: 40px">[[File:Stop x nuvola.svg|40px|left|alt=Stop icon]]<div style="margin-left:45px">You have been '''[[WP:Blocking policy|blocked]]''' '''[[Wikipedia:Blocking_policy#Indefinite_blocks|indefinitely]]''' from editing for [[Wikipedia:Sockpuppetry|abusing multiple accounts]]. Note that multiple accounts are [[Wikipedia:Sockpuppetry#Legitimate uses|allowed]], but '''not for ''[[Wikipedia:Sockpuppetry#Inappropriate uses of alternative accounts|illegitimate]]'' reasons''', and any contributions made while evading blocks or bans  may be [[Wikipedia:Banning policy#Edits by and on behalf of banned editors|reverted]] or [[Wikipedia:Criteria for speedy deletion#G5|deleted]].   </div><div style="margin-left:45px">If you think there are good reasons for being unblocked, please review Wikipedia's [[WP:Guide to appealing blocks|guide to appealing blocks]], then add the following text to the bottom of your talk page: <!-- Copy the text as it appears on your page, not as it appears in this edit area. --><code><nowiki>{{unblock|reason=Your reason here ~~~~}}</nowiki></code>. &nbsp;[[User:Ponyo|<span style="color: Navy;">'''Ponyo'''</span>]]<sup>[[User talk:Ponyo|<span style="color: Navy;">''bons mots''</span>]]</sup> 18:18, 25 October 2024 (UTC)</div></div><!-- Template:uw-sockblock -->

{{unblock reviewed|decline=Insufficient. ~~~~|1=Your reason here [[User:Rathoremohanrathore|Rathoremohanrathore]] ([[User talk:Rathoremohanrathore#top|talk]]) 12:12, 30 October 2024 (UTC)}}
`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Skip {{unblock reviewed}}', () => {
		const wikitext =
`{{unblock reviewed |1=Your reason here [[User:Rathoremohanrathore|Rathoremohanrathore]] ([[User talk:Rathoremohanrathore#top|talk]]) 12:06, 30 October 2024 (UTC) |decline = One open unblock request at a time, please. {{confirmed}} sockpuppetry to {{np|Lalmohanlal}}. You are now considered [[WP:CBAN|banned by the community]] under [[WP:3X]] due to your chronic [[WP:EVADE|block evasion]]. [[User:Yamla|Yamla]] ([[User talk:Yamla|talk]]) 12:10, 30 October 2024 (UTC)}}

{{unblock|reason=Your reason here [[User:Rathoremohanrathore|Rathoremohanrathore]] ([[User talk:Rathoremohanrathore#top|talk]]) 12:12, 30 October 2024 (UTC)}}
`;
		const paramsAndReason = `Your reason here `;
		const acceptDeclineReason = `Insufficient. ~~~~`;
		const acceptOrDecline = `decline`;
		const expected =
`{{unblock reviewed |1=Your reason here [[User:Rathoremohanrathore|Rathoremohanrathore]] ([[User talk:Rathoremohanrathore#top|talk]]) 12:06, 30 October 2024 (UTC) |decline = One open unblock request at a time, please. {{confirmed}} sockpuppetry to {{np|Lalmohanlal}}. You are now considered [[WP:CBAN|banned by the community]] under [[WP:3X]] due to your chronic [[WP:EVADE|block evasion]]. [[User:Yamla|Yamla]] ([[User talk:Yamla|talk]]) 12:10, 30 October 2024 (UTC)}}

{{unblock reviewed|decline=Insufficient. ~~~~|1=Your reason here [[User:Rathoremohanrathore|Rathoremohanrathore]] ([[User talk:Rathoremohanrathore#top|talk]]) 12:12, 30 October 2024 (UTC)}}
`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Handle {{Unblock}} with no parameters', () => {
		const wikitext =
`{{unblock}} why
`;
		const paramsAndReason = `Please provide a reason as to why you should be unblocked.`;
		const acceptDeclineReason = `Insufficient. ~~~~`;
		const acceptOrDecline = `decline`;
		const expected =
`{{unblock reviewed|decline=Insufficient. ~~~~|1=}} why
`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Handle {{Unblock-spamun}} without changing it to {{Unblock}}, and without erasing its NewUsername parameter', () => {
		const wikitext =
`{{unblock-spamun|AlexWhisker|Test}}
`;
		const paramsAndReason = `AlexWhisker|Test`;
		const acceptDeclineReason = `I accept. ~~~~`;
		const acceptOrDecline = `accept`;
		const expected =
`{{unblock-spamun reviewed|accept=I accept. ~~~~|AlexWhisker|2=Test}}
`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Preserve a space after the spam-unblock username', () => {
		const wikitext = `{{unblock-spamun|Alex| Test}}`;
		const paramsAndReason = `Alex|Test`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const hasUsernameParameter = true;
		const expected = `{{unblock-spamun reviewed|decline=Insufficient. ~~~~|Alex|2= Test}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, hasUsernameParameter, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Preserve a newline and tab after the spam-unblock username', () => {
		const wikitext = `{{unblock-spamun|Alex|\r\n\tTest}}`;
		const paramsAndReason = `Alex|Test`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const hasUsernameParameter = true;
		const expected = `{{unblock-spamun reviewed|decline=Insufficient. ~~~~|Alex|2=\r\n\tTest}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, hasUsernameParameter, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Selects a matching spam-unblock request with different whitespace', () => {
		const wikitext = `{{unblock-spamun|Alex|Test}}\n{{unblock-spamun|Alex|\nTest}}`;
		const paramsAndReason = `Alex|Test`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const hasUsernameParameter = true;
		const expected = '{{unblock-spamun|Alex|Test}}\n{{unblock-spamun reviewed|decline=Insufficient. ~~~~|Alex|2=\nTest}}';
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, hasUsernameParameter, { index: 1, count: 2 } ) )
			.toBe( expected );
	} );

	test( 'Preserve explicitly numbered parameters in an unblock-un request', () => {
		const wikitext = `{{Unblock-un|1=AleahP|2=Test}}`;
		const paramsAndReason = `AleahP|Test`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const hasUsernameParameter = true;
		const expected = `{{Unblock-un reviewed|decline=Insufficient. ~~~~|1=AleahP|2=Test}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, hasUsernameParameter, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Matches the named username without accepting a different username or reason', () => {
		const wikitext = '{{Unblock-un|user = King Turold|reason=Please reconsider.}}';
		const position = { index: 0, count: 1 };
		expect( unblockReview.processAcceptOrDecline(
			wikitext, 'King Turold|Please reconsider.', 'No.', DEFAULT_DECLINE_REASON, 'decline', true, position
		) ).toBe( '{{Unblock-un reviewed|decline=No. ~~~~|user = King Turold|reason=Please reconsider.}}' );
		for ( const rendered of [ 'Another user|Please reconsider.', 'King Turold|Another reason.' ] ) {
			expect( () => unblockReview.processAcceptOrDecline(
				wikitext, rendered, 'No.', DEFAULT_DECLINE_REASON, 'decline', true, position
			) ).toThrow( 'clicked request reason did not match its wikitext' );
		}
		expect( unblockReview.processWaitForUserResponse(
			wikitext, 'King Turold|Please reconsider.', true, position
		) ).toBe( '{{Unblock-un|user = King Turold|reason=Please reconsider.|idletimestamp={{subst:CURRENTTIMESTAMP}}}}' );
		expect( unblockReview.processUnpause(
			'{{Unblock-un|user = King Turold|idletimestamp=20261119104225|reason=Please reconsider.}}',
			'King Turold|Please reconsider.', true, position
		) ).toBe( wikitext );
	} );

	test( 'Skip nowiki examples and preserve spaced named parameters', () => {
		const wikitext = `<nowiki>{{unblock-un|1=AleahP|reason=Test}}</nowiki>\n{{Unblock-un|1 = AleahP | reason = Test}}`;
		const paramsAndReason = `AleahP|Test`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const hasUsernameParameter = true;
		const expected = `<nowiki>{{unblock-un|1=AleahP|reason=Test}}</nowiki>\n{{Unblock-un reviewed|decline=Insufficient. ~~~~|1 = AleahP | reason = Test}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, hasUsernameParameter, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Selects a matching username request across both template types', () => {
		const wikitext = `{{unblock-un|1=AleahP|reason=Test}}\n{{unblock-spamun|AleahP|Test}}`;
		const paramsAndReason = `AleahP|Test`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const hasUsernameParameter = true;
		const expected = '{{unblock-un|1=AleahP|reason=Test}}\n{{unblock-spamun reviewed|decline=Insufficient. ~~~~|AleahP|2=Test}}';
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, hasUsernameParameter, { index: 1, count: 2 } ) )
			.toBe( expected );
	} );

	test( 'Preserve a decline reason containing a template parameter', () => {
		const wikitext = `{{unblock-un|1=AleahP|reason=Test}}`;
		const paramsAndReason = `AleahP|Test`;
		const acceptDeclineReason = `{{subst:Decline reason|1=Example}}`;
		const acceptOrDecline = `decline`;
		const hasUsernameParameter = true;
		const expected = `{{unblock-un reviewed|decline={{subst:Decline reason|1=Example}} ~~~~|1=AleahP|reason=Test}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, hasUsernameParameter, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Escape unbalanced template-closing braces in the reviewer reason by adding <nowiki/>', () => {
		const wikitext = `{{unblock|reason=I do not understand what instruction I am not following.}}`;
		const paramsAndReason = `I do not understand what instruction I am not following.`;
		const acceptDeclineReason = `Does it say to use {<nowiki/>{unblock'''-auto'''}} instead of {<nowiki/>{unblock}} (please note carefully the emphasis)?`;
		const expected = `{{unblock reviewed|decline=Does it say to use {<nowiki/>{unblock'''-auto'''}<nowiki/>} instead of {<nowiki/>{unblock}<nowiki/>} (please note carefully the emphasis)? ~~~~|1=I do not understand what instruction I am not following.}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, `decline`, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Do not match text beyond the end of a username request', () => {
		const wikitext = `{{unblock-un|1=AleahP|reason=Test}} extra`;
		const paramsAndReason = `AleahP|Test extra`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const hasUsernameParameter = true;
		const expected = 'clicked request reason did not match its wikitext';
		expect( () => unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, hasUsernameParameter, { index: 0, count: 1 } ) )
			.toThrow( expected );
	} );

	test( 'Handle an unescaped equals sign (handle by making sure the parameter starts with 1= or 2=)', () => {
		const wikitext =
`{{unblock|1=I was blocked a few days ago for... <span style="font-family:'Courier New', monospace;">[[User:Test]]</span>}}`;
		const paramsAndReason = `I was blocked a few days ago for...`;
		const acceptDeclineReason = `Please use your other account.`;
		const acceptOrDecline = `decline`;
		const expected =
`{{unblock reviewed|decline=Please use your other account. ~~~~|1=I was blocked a few days ago for... <span style="font-family:'Courier New', monospace;">[[User:Test]]</span>}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Add {{subst:Decline reason here}} when declining with a blank reason', () => {
		const wikitext =
`{{unblock|1=I was blocked a few days ago for... <span style="font-family:'Courier New', monospace;">[[User:Test]]</span>}}`;
		const paramsAndReason = `I was blocked a few days ago for...`;
		const acceptDeclineReason = ``;
		const acceptOrDecline = `decline`;
		const expected =
`{{unblock reviewed|decline={{subst:Decline reason here}} ~~~~|1=I was blocked a few days ago for... <span style="font-family:'Courier New', monospace;">[[User:Test]]</span>}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( `Don't add {{subst:Decline reason here}} when accepting with a blank reason`, () => {
		const wikitext =
`{{unblock|1=I was blocked a few days ago for... <span style="font-family:'Courier New', monospace;">[[User:Test]]</span>}}`;
		const paramsAndReason = `I was blocked a few days ago for...`;
		const acceptDeclineReason = ``;
		const acceptOrDecline = `accept`;
		const expected =
`{{unblock reviewed|accept=~~~~|1=I was blocked a few days ago for... <span style="font-family:'Courier New', monospace;">[[User:Test]]</span>}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Preserve <tags> and piped links in the reviewed reason', () => {
		const wikitext = `{{unblock|reason=<small>The [[Wikipedia:Unblock wizard|unblock wizard]].</small>}}`;
		const appealReason = `The unblock wizard.`;
		const expected = `{{unblock reviewed|decline=Insufficient. ~~~~|1=<small>The [[Wikipedia:Unblock wizard|unblock wizard]].</small>}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, appealReason, `Insufficient.`, DEFAULT_DECLINE_REASON, `decline`, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Preserve <tags> in the reviewed reason, and handle > and < characters by themselves', () => {
		const wikitext = `{{unblock|reason=<span title="1 > 0">Please <b>review</b> my appeal</span>}}`;
		const expected = `{{unblock reviewed|decline=Insufficient. ~~~~|1=<span title="1 > 0">Please <b>review</b> my appeal</span>}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, `Please review my appeal`, `Insufficient.`, DEFAULT_DECLINE_REASON, `decline`, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( '<nowiki> in front of {{Unblock}}', () => {
		const wikitext =
`<nowiki>{{unblock|reason=Test1}}</nowiki>
{{unblock|reason=Test1}}`;
		const paramsAndReason = `Test1`;
		const acceptDeclineReason = `Insufficient. ~~~~`;
		const acceptOrDecline = `decline`;
		const expected =
`<nowiki>{{unblock|reason=Test1}}</nowiki>
{{unblock reviewed|decline=Insufficient. ~~~~|1=Test1}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( '<nowiki>: in front of {{Unblock}}', () => {
		const wikitext =
`<nowiki>:{{unblock|reason=Test1}}</nowiki>
{{unblock|reason=Test1}}`;
		const paramsAndReason = `Test1`;
		const acceptDeclineReason = `Insufficient. ~~~~`;
		const acceptOrDecline = `decline`;
		const expected =
`<nowiki>:{{unblock|reason=Test1}}</nowiki>
{{unblock reviewed|decline=Insufficient. ~~~~|1=Test1}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Preserve indentation inside multiline nowiki while reviewing a request', () => {
		const wikitext = `<nowiki>\n:{{unblock|reason=Test1}}</nowiki>\n:{{unblock|reason=Test1}}`;
		const paramsAndReason = `Test1`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = `<nowiki>\n:{{unblock|reason=Test1}}</nowiki>\n{{unblock reviewed|decline=Insufficient. ~~~~|1=Test1}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Match nowiki text within a real unblock reason', () => {
		const wikitext = `{{unblock|reason=<nowiki>Test1</nowiki>}}`;
		const paramsAndReason = `Test1`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = `{{unblock reviewed|decline=Insufficient. ~~~~|1=<nowiki>Test1</nowiki>}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Skip nowiki examples when the real request has no reason', () => {
		const wikitext = `<nowiki>:{{UNBLOCK}}</nowiki>\n{{Unblock}}`;
		const paramsAndReason = `Please provide a reason as to why you should be unblocked`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = `<nowiki>:{{UNBLOCK}}</nowiki>\n{{Unblock reviewed|decline=Insufficient. ~~~~|1=}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Selects among multiple real requests despite a nowiki example', () => {
		const wikitext = `<nowiki>:{{unblock|reason=Test1}}</nowiki>\n{{unblock|reason=Test1}}\n{{unblock|reason=Test1}}`;
		const paramsAndReason = `Test1`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = '<nowiki>:{{unblock|reason=Test1}}</nowiki>\n{{unblock|reason=Test1}}\n{{unblock reviewed|decline=Insufficient. ~~~~|1=Test1}}';
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 1, count: 2 } ) ).toBe( expected );
	} );

	test( `Handle reason starting with '''`, () => {
		const wikitext =
`{{unblock|1='''Hello, Wikipedia'''.
<br>
I was blocked a few days ago for... [[User:Test]]}}`;
		const paramsAndReason = `Hello, Wikipedia`;
		const acceptDeclineReason = `Please use your other account.`;
		const acceptOrDecline = `decline`;
		const expected =
`{{unblock reviewed|decline=Please use your other account. ~~~~|1='''Hello, Wikipedia'''.
<br>
I was blocked a few days ago for... [[User:Test]]}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Preserve emphasis and literal apostrophes inside the reason', () => {
		const wikitext = `{{unblock|reason=I can't ''edit'' and '''need''' help}}`;
		const paramsAndReason = `I can't edit and need help`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = `{{unblock reviewed|decline=Insufficient. ~~~~|1=I can't ''edit'' and '''need''' help}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Full workflow: accept with {{u|user}} link in reason', () => {
		const wikitext = `{{unblock|reason={{u|331dot}} I am requesting a reconsideration of this block.}}`;
		const paramsAndReason = `331dot I am requesting a reconsideration of this block.`;
		const acceptDeclineReason = `Looks good. ~~~~`;
		const acceptOrDecline = `accept`;
		const expected = '{{unblock reviewed|accept=Looks good. ~~~~|1=331dot I am requesting a reconsideration of this block.}}';
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Full workflow: decline with {{u|user}} link in reason', () => {
		const wikitext = `{{unblock|reason={{u|331dot}} I am requesting a reconsideration of this block.}}`;
		const paramsAndReason = `331dot I am requesting a reconsideration of this block.`;
		const acceptDeclineReason = DEFAULT_DECLINE_REASON;
		const acceptOrDecline = `decline`;
		const expected = '{{unblock reviewed|decline={{subst:Decline reason here}} ~~~~|1=331dot I am requesting a reconsideration of this block.}}';
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'A user link at the end of the matched text keeps the remainder of the reason', () => {
		const wikitext = `{{unblock|reason={{u|331dot}} and more text.}}`;
		const paramsAndReason = `331dot`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = `{{unblock reviewed|decline=Insufficient. ~~~~|1=331dot and more text.}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Declines a positional reason beginning with a user link', () => {
		const wikitext = `{{unblock|{{u|331dot}} Please reconsider.}}`;
		const paramsAndReason = `331dot Please reconsider.`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = `{{unblock reviewed|decline=Insufficient. ~~~~|1=331dot Please reconsider.}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Preserve a user template in the middle of an appeal reason', () => {
		const wikitext = `{{unblock|reason=Please {{u|331dot}} reconsider.}}`;
		const paramsAndReason = `Please 331dot reconsider.`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = `{{unblock reviewed|decline=Insufficient. ~~~~|1=Please {{u|331dot}} reconsider.}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Does not assume another template renders its argument as a user link', () => {
		const wikitext = `{{unblock|reason={{other|331dot}} I am requesting reconsideration.}}`;
		const paramsAndReason = `331dot I am requesting reconsideration.`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expectedError = 'clicked request reason did not match its wikitext';
		expect( () => unblockReview.processAcceptOrDecline( wikitext, paramsAndReason, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, false, { index: 0, count: 1 } ) ).toThrow( expectedError );
	} );
} );

describe( 'hasSignature( text )', () => {
	test( 'No signature', () => {
		const text = `Testing 123`;
		const expected = false;
		expect( unblockReview.hasSignature( text ) ).toBe( expected );
	} );

	test( 'Signature', () => {
		const text = `Testing 123. ~~~~`;
		const expected = true;
		expect( unblockReview.hasSignature( text ) ).toBe( expected );
	} );

	test( 'Signature inside of <nowiki> tags', () => {
		const text = `Testing 123. <nowiki>~~~~</nowiki>`;
		const expected = false;
		expect( unblockReview.hasSignature( text ) ).toBe( expected );
	} );

	test( 'Signature inside of <nowiki> tags and outside of nowiki tags', () => {
		const text = `Testing 123. <nowiki>~~~~</nowiki> ~~~~`;
		const expected = true;
		expect( unblockReview.hasSignature( text ) ).toBe( expected );
	} );
} );
