/* eslint-disable quotes */

import { UnblockReviewWikitext } from '../modules/UnblockReviewWikitext.js';

// Babel is required to use ES6 module syntax
// Copy package.json and .babelrc from a project that already has this working
// Babel tutorial: https://www.sitepoint.com/babel-beginners-guide/

const unblockReview = new UnblockReviewWikitext();
const DEFAULT_DECLINE_REASON = `{{subst:Decline reason here}}`;

describe( 'processWaitForBlockingAdmin', () => {
	test.each( [
		[ '{{unblock|reason=Please reconsider [[Help:Appeal|this]] {{u|Example}}|category=}}', 'Please reconsider [[Help:Appeal|this]] {{u|Example}}', '|category=' ],
		[ '{{unblock|Please reconsider|category=}}', 'Please reconsider', '|category=' ],
		[ '{{unblock|reason=Please reconsider <nowiki>a|b=c</nowiki>}}', 'Please reconsider <nowiki>a|b=c</nowiki>', '' ]
	] )( 'Preserves the original reason from %s', ( template, reason, category ) => {
		const result = unblockReview.processWaitForBlockingAdmin( template, 'Admin', false, { index: 0, count: 1 } );
		expect( result ).toBe( `{{Unblock on hold|1=Admin|2=${ reason }|3=~~~~${ category }}}` );
	} );

	test.each( [
		'{{unblock|1=Please reconsider|reason=Other reason}}',
		'{{unblock|reason=Please reconsider|extra=keep}}'
	] )( 'Refuses a hold that would lose parameters: %s', ( template ) => {
		expect( () => unblockReview.processWaitForBlockingAdmin(
			template, 'Admin', false, { index: 0, count: 1 }
		) ).toThrow( 'without losing parameters' );
	} );

	test( 'Allows a blank administrator and an unblock request without a reason', () => {
		expect( unblockReview.processWaitForBlockingAdmin(
			'{{Unblock}}', '', false, { index: 0, count: 1 }
		) ).toBe( '{{Unblock on hold|1=|2=|3=~~~~}}' );
	} );

	test( 'Rejects unsupported username requests and unsafe administrator names', () => {
		expect( () => unblockReview.processWaitForBlockingAdmin( '{{unblock-un|Alex|Please reconsider}}', 'Admin', true ) )
			.toThrow( 'username requests' );
		expect( () => unblockReview.processWaitForBlockingAdmin( '{{unblock|Please reconsider}}', 'Admin|3=Other' ) )
			.toThrow( 'Invalid blocking administrator' );
	} );

	test( 'Selects the clicked request among identical requests', () => {
		expect( unblockReview.processWaitForBlockingAdmin(
			'{{unblock|reason=Please reconsider}}\n{{unblock|reason=Please reconsider}}',
			'Admin',
			false,
			{ index: 1, count: 2 }
		) ).toBe( '{{unblock|reason=Please reconsider}}\n{{Unblock on hold|1=Admin|2=Please reconsider|3=~~~~}}' );
	} );

	test( 'Requires a clicked request position', () => {
		expect( () => unblockReview.processWaitForBlockingAdmin(
			'{{unblock|reason=Please reconsider}}', 'Admin'
		) ).toThrow( 'Unable to identify the clicked open unblock request' );
	} );

	test( 'Does not consume a later template when a comment contains opening braces', () => {
		expect( unblockReview.processWaitForBlockingAdmin(
			'{{unblock|reason=Please reconsider <!-- {{ -->}}\n{{other}} }}',
			'Admin',
			false,
			{ index: 0, count: 1 }
		) ).toBe( '{{Unblock on hold|1=Admin|2=Please reconsider <!-- {{ -->|3=~~~~}}\n{{other}} }}' );
	} );
} );

describe( 'request positions for pausing', () => {
	test( 'Requires a clicked request position for pausing and unpausing', () => {
		expect( () => unblockReview.processWaitForUserResponse(
			'{{unblock|reason=Please reconsider}}'
		) ).toThrow( 'Unable to identify the clicked open unblock request' );
		expect( () => unblockReview.processUnpause(
			'{{unblock|reason=Please reconsider|idletimestamp=20261119104225}}'
		) ).toThrow( 'Unable to identify the clicked open unblock request' );
	} );

	test( 'Removes only top-level timestamp parameters from the selected request', () => {
		const wikitext = '{{unblock|reason={{example|idletimestamp=20250101000000}}|idletimestamp=20261119104225|category=}}';
		expect( unblockReview.processUnpause( wikitext, { index: 0, count: 1 } ) )
			.toBe( '{{unblock|reason={{example|idletimestamp=20250101000000}}|category=}}' );
	} );
} );

describe( 'processRemoveHold', () => {
	test.each( [
		[ '{{Unblock on hold|1=Admin|2=Please [[Help:Appeal|reconsider]] {{u|Example}}|3=Signature}}',
			'Please [[Help:Appeal|reconsider]] {{u|Example}}' ],
		[ '{{Unblock_on_hold|Admin|Please reconsider|Signature}}', 'Please reconsider' ],
		[ '{{Unblock on hold|1=Admin|2=|3=Signature}}', '' ],
		[ '{{Unblock on hold|1=Admin|3=Signature}}', '' ]
	] )( 'Restores the original reason from %s', ( template, reason ) => {
		expect( unblockReview.processRemoveHold( template, { index: 0, count: 1 } ) ).toBe( '{{Unblock|reason=' + reason + '}}' );
	} );

	test( 'Ignores on-hold templates in nowiki and comments', () => {
		const wikitext = '<nowiki>{{Unblock on hold|1=A|2=Please reconsider|3=X}}</nowiki>\n' +
			'<!-- {{Unblock on hold|1=B|2=Please reconsider|3=X}} -->\n' +
			'{{Unblock on hold|1=C|2=Please reconsider|3=X}}';
		expect( unblockReview.processRemoveHold( wikitext, { index: 0, count: 1 } ) ).toBe(
			'<nowiki>{{Unblock on hold|1=A|2=Please reconsider|3=X}}</nowiki>\n' +
			'<!-- {{Unblock on hold|1=B|2=Please reconsider|3=X}} -->\n{{Unblock|reason=Please reconsider}}'
		);
	} );

	test( 'Requires a position and rejects ambiguous on-hold parameters', () => {
		const wikitext = '{{Unblock on hold|1=A|2=Please reconsider|3=X}}\n{{Unblock on hold|1=B|2=Please reconsider|3=Y}}';
		expect( () => unblockReview.processRemoveHold( wikitext ) ).toThrow( 'Unable to identify' );
		expect( () => unblockReview.processRemoveHold(
			'{{Unblock on hold|2=Other|reason=Please reconsider|1=Admin}}', { index: 0, count: 1 }
		) ).toThrow( 'without losing parameters' );
	} );

	test( 'Preserves a mapped category through an admin hold and refuses unknown hold parameters', () => {
		const position = { index: 0, count: 1 };
		const original = '{{unblock|reason=Please reconsider.|category=Example}}';
		const onHold = unblockReview.processWaitForBlockingAdmin( original, 'Admin', false, position );
		expect( onHold ).toBe( '{{Unblock on hold|1=Admin|2=Please reconsider.|3=~~~~|category=Example}}' );
		expect( unblockReview.processRemoveHold( onHold, position ) )
			.toBe( '{{Unblock|reason=Please reconsider.|category=Example}}' );
		expect( () => unblockReview.processRemoveHold(
			'{{Unblock on hold|1=Admin|2=Reason|3=Reviewer|extra=keep}}', position
		) ).toThrow( 'without losing parameters' );
	} );
} );

describe( 'processAcceptOrDecline', () => {
	test( 'Preserves every original parameter and edits only the selected source range', () => {
		const source = ':{{unblock|reason=Other}}\n:{{unblock|category=|reason={{arbitrary|x=y}}|reason=Final|extra=keep}}';
		expect( unblockReview.processAcceptOrDecline(
			source, 'No.', DEFAULT_DECLINE_REASON, 'decline', { index: 1, count: 2 }
		) ).toBe(
			':{{unblock|reason=Other}}\n{{unblock reviewed|decline=No. ~~~~|category=|reason={{arbitrary|x=y}}|reason=Final|extra=keep}}'
		);
	} );

	test( 'Escapes top-level pipes in the review response without changing nested markup', () => {
		expect( unblockReview.processAcceptOrDecline(
			'{{unblock|reason=Appeal}}', 'No | reason=other; see [[Help:Contents|guide]].',
			DEFAULT_DECLINE_REASON, 'decline', { index: 0, count: 1 }
		) ).toBe(
			'{{unblock reviewed|decline=No {{!}} reason=other; see [[Help:Contents|guide]]. ~~~~|reason=Appeal}}'
		);
	} );

	test.each( [
		'{{unblock|reason=Appeal|accept=Existing}}',
		'{{unblock|reason=Appeal|decline=Existing}}',
		'{{unblock|reason=Appeal|{{example}}=Existing}}',
		'{{unblock|reason=Appeal|decl<!-- comment -->ine=Existing}}',
		'{{unblock|reason=Appeal|2=Existing}}',
		'{{unblock|Appeal|Existing}}',
		'{{unblock-un|Alex|Appeal|Existing}}',
		'{{unblock-un|Alex|2=Different|reason=Appeal}}',
		'{{unblock-spamun|Alex|Appeal|user=Other}}',
		'{{unblock-spamun|Alex|Appeal|reason=Other}}'
	] )( 'Refuses a potentially conflicting review parameter: %s', ( source ) => {
		expect( () => unblockReview.processAcceptOrDecline(
			source, 'No.', DEFAULT_DECLINE_REASON, 'decline', { index: 0, count: 1 }
		) ).toThrow( 'Refusing to edit' );
	} );

	test( 'Does not mistake literal closing braces in a reference for the end of the request', () => {
		const source = '{{unblock|reason=Please reconsider <ref>}}</ref>.}}\n{{unblock|reason=Other}}';
		expect( unblockReview.processAcceptOrDecline(
			source, 'No.', DEFAULT_DECLINE_REASON, 'decline', { index: 0, count: 2 }
		) ).toBe( '{{unblock reviewed|decline=No. ~~~~|reason=Please reconsider <ref>}}</ref>.}}\n{{unblock|reason=Other}}' );
	} );

	test( 'Requires a valid clicked request position', () => {
		for ( const position of [ undefined, null ] ) {
			expect( () => unblockReview.processAcceptOrDecline(
				'{{unblock|reason=Please reconsider.}}', 'No.', DEFAULT_DECLINE_REASON, 'decline', position
			) ).toThrow( 'Unable to identify the clicked open unblock request' );
		}
	} );

	test( 'Declines a long selected request and preserves its entire reason', () => {
		const text = 'Please reconsider this request. '.repeat( 600 );
		const reason = '<small>Introduction.</small>{{pb}}\n' + text + '[[User:Example|Example]]';
		const wikitext = '{{unblock|reason=' + reason + '}}';
		const position = { index: 0, count: 1 };
		expect( unblockReview.processAcceptOrDecline(
			wikitext, 'No.', DEFAULT_DECLINE_REASON, 'decline', position
		) ).toBe( '{{unblock reviewed|decline=No. ~~~~|reason=' + reason + '}}' );
	} );

	test( 'Declines a long selected request without word characters', () => {
		const reason = '!'.repeat( 18000 );
		expect( unblockReview.processAcceptOrDecline(
			'{{unblock|reason=' + reason + '}}', 'No.', DEFAULT_DECLINE_REASON, 'decline', { index: 0, count: 1 }
		) ).toBe( '{{unblock reviewed|decline=No. ~~~~|reason=' + reason + '}}' );
	} );

	test( 'Preserves nested templates in a long request', () => {
		const text = 'Please reconsider this request. '.repeat( 20 );
		const reason = text + '{{ping|Example}} and {{tl|request edit}}.';
		expect( unblockReview.processAcceptOrDecline(
			'{{unblock|reason=' + reason + '}}', 'No.', DEFAULT_DECLINE_REASON, 'decline', { index: 0, count: 1 }
		) ).toBe( '{{unblock reviewed|decline=No. ~~~~|reason=' + reason + '}}' );
	} );

	test.each( [ 'syntaxhighlight', 'source' ] )(
		'Ignores %s examples and preserves their indentation', ( tag ) => {
			const example = `<${ tag } lang="wikitext">\n:{{unblock|reason=Please reconsider.}}\n</${ tag }>`;
			const wikitext = `${ example }\n{{unblock|reason=Please reconsider.}}`;
			expect( unblockReview.processAcceptOrDecline(
				wikitext, 'No.', DEFAULT_DECLINE_REASON, 'decline', { index: 0, count: 1 }
			) ).toBe( `${ example }\n{{unblock reviewed|decline=No. ~~~~|reason=Please reconsider.}}` );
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
			wikitext, 'No.', DEFAULT_DECLINE_REASON, 'decline', { index: 1, count: 2 }
		) ).toBe( wikitext.replace( '{{unblock|reason=Second.}}', '{{unblock reviewed|decline=No. ~~~~|reason=Second.}}' ) );
		expect( () => unblockReview.processAcceptOrDecline(
			wikitext, 'No.', DEFAULT_DECLINE_REASON, 'decline', { index: 0, count: 1 }
		) ).toThrow( 'Open unblock request count mismatch' );
	} );

	test( 'Preserves multiline whitespace in the selected username request', () => {
		const reason = 'First sentence.\n\n "Second sentence.\nThird sentence."';
		const first = '{{unblock-un|1=Alex|reason=Different.}}';
		const second = '{{unblock-un|1=Alex|reason=' + reason + '}}';
		const position = { index: 1, count: 2 };
		expect( unblockReview.processAcceptOrDecline(
			first + '\n' + second, 'No.', DEFAULT_DECLINE_REASON, 'decline', position
		) ).toBe( first + '\n{{unblock-un reviewed|decline=No. ~~~~|1=Alex|reason=' + reason + '}}' );
	} );

	test( 'Preserves pings in the selected request', () => {
		const first = '{{unblock|reason=Please review {{ping|Other user}}.}}';
		const second = '{{unblock|reason=Please review {{ping|Example user}} {{ping|نوفاك اتشمان}}.}}';
		const position = { index: 1, count: 2 };
		expect( unblockReview.processAcceptOrDecline(
			first + '\n' + second, 'No.', DEFAULT_DECLINE_REASON, 'decline', position
		) ).toBe(
			first + '\n{{unblock reviewed|decline=No. ~~~~|reason=Please review {{ping|Example user}} {{ping|نوفاك اتشمان}}.}}'
		);
	} );

	test( 'Preserves pings alongside multiline links and a signature', () => {
		const reason = 'See https://example.org/?title=Article&oldid=123.\n' +
			'{{ping|Example}} see [[Article#Section| the article]]. ' +
			'[[User:Editor|Editor]] ([[User talk:Editor#top|talk]]) 22:14, 29 November 2026 (UTC)';
		const original = '{{unblock|reason= ' + reason + '}}';
		const reviewed = '{{unblock reviewed|decline=No. ~~~~|reason= ' + reason + '}}';
		expect( unblockReview.processAcceptOrDecline(
			original, 'No.', DEFAULT_DECLINE_REASON, 'decline', { index: 0, count: 1 }
		) ).toBe( reviewed );
	} );

	test( 'Preserves the external link in the selected request', () => {
		const wikitext = `{{unblock|reason=See [https://example.org/other other].}}\n{{unblock|reason=See [https://example.org/path?x=1&y=2 the discussion].}}`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = `{{unblock|reason=See [https://example.org/other other].}}\n{{unblock reviewed|decline=Insufficient. ~~~~|reason=See [https://example.org/path?x=1&y=2 the discussion].}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 1, count: 2 } ) ).toBe( expected );
	} );

	test( 'Declines a request with numeric entities in its signature', () => {
		const reason = 'Please review [[Draft:HSTX-I]]. [[User:H&#38;M collab|H&#38;M collab]] ([[User talk:H&#38;M collab#top|talk]]) 23:19, 25 November 2026 (UTC)';
		const decline = 'Please create individual accounts and see [[User_talk:H%26M_collab|this talk page]].';
		const original = '{{unblock|reason=' + reason + '}}';
		expect( unblockReview.processAcceptOrDecline(
			original, decline, DEFAULT_DECLINE_REASON, 'decline', { index: 0, count: 1 }
		) ).toBe( '{{unblock reviewed|decline=' + decline + ' ~~~~|reason=' + reason + '}}' );
	} );

	test.each( [ '&#38;', '&#00038;', '&#x26;', '&#X0026;', '&amp;' ] )(
		'Preserves the %s entity', ( entity ) => {
			const original = '{{unblock|reason=H' + entity + 'M}}';
			expect( unblockReview.processAcceptOrDecline(
				original, 'No', DEFAULT_DECLINE_REASON, 'decline', { index: 0, count: 1 }
			) ).toBe( '{{unblock reviewed|decline=No ~~~~|reason=H' + entity + 'M}}' );
		}
	);

	test( 'Preserves encoded ampersands in the selected request', () => {
		const original = '{{unblock|reason=H&#38;M}}';
		const reviewed = '{{unblock reviewed|decline=No ~~~~|reason=H&#38;M}}';
		expect( unblockReview.processAcceptOrDecline(
			original, 'No', DEFAULT_DECLINE_REASON, 'decline', { index: 0, count: 1 }
		) ).toBe( reviewed );
		expect( unblockReview.processAcceptOrDecline(
			original + '\n' + original, 'No', DEFAULT_DECLINE_REASON, 'decline', { index: 1, count: 2 }
		) ).toBe( original + '\n' + reviewed );
	} );

	test( 'Preserves a template link', () => {
		const position = { index: 0, count: 1 };
		const original = '{{unblock|reason=See {{tl|request edit}}}}';
		expect( unblockReview.processAcceptOrDecline(
			original, 'No', DEFAULT_DECLINE_REASON, 'decline', position
		) ).toBe( '{{unblock reviewed|decline=No ~~~~|reason=See {{tl|request edit}}}}' );
	} );

	test( 'Preserves template links when declining and when pausing', () => {
		const original = '{{unblock|reason=See {{tl|request edit}} and {{tl|another}}}}';
		expect( unblockReview.processAcceptOrDecline(
			original, 'No', DEFAULT_DECLINE_REASON, 'decline', { index: 0, count: 1 }
		) ).toBe( '{{unblock reviewed|decline=No ~~~~|reason=See {{tl|request edit}} and {{tl|another}}}}' );
		expect( unblockReview.processWaitForUserResponse(
			original, { index: 0, count: 1 }
		) ).toBe( '{{unblock|reason=See {{tl|request edit}} and {{tl|another}}|idletimestamp={{subst:CURRENTTIMESTAMP}}}}' );
	} );

	test( 'Selects the requested position among similar requests', () => {
		const original = '{{unblock|reason=Blocked :(}}';
		const other = '{{unblock|reason=Blocked :)}}';
		const reviewed = '{{unblock reviewed|decline=Insufficient. ~~~~|reason=Blocked :(}}';
		expect( unblockReview.processAcceptOrDecline(
			other + '\n' + original, 'Insufficient.', DEFAULT_DECLINE_REASON, 'decline', { index: 1, count: 2 }
		) ).toBe( other + '\n' + reviewed );
		expect( unblockReview.processAcceptOrDecline(
			original + '\n' + original, 'Insufficient.', DEFAULT_DECLINE_REASON, 'decline', { index: 1, count: 2 }
		) ).toBe( original + '\n' + reviewed );
	} );

	test( 'Declines a request with colon-prefixed wikilinks', () => {
		const wikitext = `{{unblock|reason=See [[:fr:Example]] and [[:Category:Example|the category]].}}`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = `{{unblock reviewed|decline=Insufficient. ~~~~|reason=See [[:fr:Example]] and [[:Category:Example|the category]].}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Normal', () => {
		const wikitext = `Test {{unblock|reason=Your reason here [[User:Filipe46|Filipe46]] ([[User talk:Filipe46#top|talk]]) 21:54, 25 November 2021 (UTC)}} Test`;
		const acceptDeclineReason = `Insufficient. ~~~~`;
		const acceptOrDecline = `decline`;
		const expected = `Test {{unblock reviewed|decline=Insufficient. ~~~~|reason=Your reason here [[User:Filipe46|Filipe46]] ([[User talk:Filipe46#top|talk]]) 21:54, 25 November 2021 (UTC)}} Test`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Colon in front of {{Unblock}}', () => {
		const wikitext = `:{{unblock|reason=Your reason here [[User:Filipe46|Filipe46]] ([[User talk:Filipe46#top|talk]]) 21:54, 25 November 2021 (UTC)}}`;
		const acceptDeclineReason = `Insufficient. ~~~~`;
		const acceptOrDecline = `decline`;
		const expected = `{{unblock reviewed|decline=Insufficient. ~~~~|reason=Your reason here [[User:Filipe46|Filipe46]] ([[User talk:Filipe46#top|talk]]) 21:54, 25 November 2021 (UTC)}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Colons in front of 2 {{Unblock}}', () => {
		const wikitext =
`:{{unblock|reason=Test1}}
:{{unblock|reason=Test2}}`;
		const acceptDeclineReason = `Insufficient. ~~~~`;
		const acceptOrDecline = `decline`;
		const expected =
`:{{unblock|reason=Test1}}
{{unblock reviewed|decline=Insufficient. ~~~~|reason=Test2}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 1, count: 2 } ) ).toBe( expected );
	} );

	test( 'Bulleted list and colon in front of {{Unblock}}', () => {
		const wikitext = `*:{{unblock|reason=Your reason here [[User:Filipe46|Filipe46]] ([[User talk:Filipe46#top|talk]]) 21:54, 25 November 2021 (UTC)}}`;
		const acceptDeclineReason = `Insufficient. ~~~~`;
		const acceptOrDecline = `decline`;
		const expected = `{{unblock reviewed|decline=Insufficient. ~~~~|reason=Your reason here [[User:Filipe46|Filipe46]] ([[User talk:Filipe46#top|talk]]) 21:54, 25 November 2021 (UTC)}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Preserves a line break in the request reason', () => {
		const wikitext =
`==Unblock request==

{{unblock|"Clearly not here to build an encyclopedia"

I would somewhat disagree with you there sir. [[User:Jean Zboncak|Jean Zboncak]] ([[User talk:Jean Zboncak#top|talk]]) 22:54, 30 October 2024 (UTC)}}
Seem’st thou thrive if he did banish thee, arm against thy quarrel.`;
		const acceptDeclineReason = `Insufficient. ~~~~`;
		const acceptOrDecline = `decline`;
		const expected =
`==Unblock request==

{{unblock reviewed|decline=Insufficient. ~~~~|"Clearly not here to build an encyclopedia"

I would somewhat disagree with you there sir. [[User:Jean Zboncak|Jean Zboncak]] ([[User talk:Jean Zboncak#top|talk]]) 22:54, 30 October 2024 (UTC)}}
Seem’st thou thrive if he did banish thee, arm against thy quarrel.`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Skip <nowiki>{{unblock}}', () => {
		const wikitext =
`<div class="user-block" style="padding: 5px; margin-bottom: 0.5em; border: 1px solid var(--border-color-base, #a2ab91); background-color: var(--background-color-warning-subtle, #fef6e7); color:inherit; min-height: 40px">[[File:Stop x nuvola.svg|40px|left|alt=Stop icon]]<div style="margin-left:45px">You have been '''[[WP:Blocking policy|blocked]]''' '''[[Wikipedia:Blocking_policy#Indefinite_blocks|indefinitely]]''' from editing for [[Wikipedia:Sockpuppetry|abusing multiple accounts]]. Note that multiple accounts are [[Wikipedia:Sockpuppetry#Legitimate uses|allowed]], but '''not for ''[[Wikipedia:Sockpuppetry#Inappropriate uses of alternative accounts|illegitimate]]'' reasons''', and any contributions made while evading blocks or bans  may be [[Wikipedia:Banning policy#Edits by and on behalf of banned editors|reverted]] or [[Wikipedia:Criteria for speedy deletion#G5|deleted]].   </div><div style="margin-left:45px">If you think there are good reasons for being unblocked, please review Wikipedia's [[WP:Guide to appealing blocks|guide to appealing blocks]], then add the following text to the bottom of your talk page: <!-- Copy the text as it appears on your page, not as it appears in this edit area. --><code><nowiki>{{unblock|reason=Your reason here ~~~~}}</nowiki></code>. &nbsp;[[User:Ponyo|<span style="color: Navy;">'''Ponyo'''</span>]]<sup>[[User talk:Ponyo|<span style="color: Navy;">''bons mots''</span>]]</sup> 18:18, 25 October 2024 (UTC)</div></div><!-- Template:uw-sockblock -->

{{unblock|reason=Your reason here [[User:Rathoremohanrathore|Rathoremohanrathore]] ([[User talk:Rathoremohanrathore#top|talk]]) 12:12, 30 October 2024 (UTC)}}
`;
		const acceptDeclineReason = `Insufficient. ~~~~`;
		const acceptOrDecline = `decline`;
		const expected =
`<div class="user-block" style="padding: 5px; margin-bottom: 0.5em; border: 1px solid var(--border-color-base, #a2ab91); background-color: var(--background-color-warning-subtle, #fef6e7); color:inherit; min-height: 40px">[[File:Stop x nuvola.svg|40px|left|alt=Stop icon]]<div style="margin-left:45px">You have been '''[[WP:Blocking policy|blocked]]''' '''[[Wikipedia:Blocking_policy#Indefinite_blocks|indefinitely]]''' from editing for [[Wikipedia:Sockpuppetry|abusing multiple accounts]]. Note that multiple accounts are [[Wikipedia:Sockpuppetry#Legitimate uses|allowed]], but '''not for ''[[Wikipedia:Sockpuppetry#Inappropriate uses of alternative accounts|illegitimate]]'' reasons''', and any contributions made while evading blocks or bans  may be [[Wikipedia:Banning policy#Edits by and on behalf of banned editors|reverted]] or [[Wikipedia:Criteria for speedy deletion#G5|deleted]].   </div><div style="margin-left:45px">If you think there are good reasons for being unblocked, please review Wikipedia's [[WP:Guide to appealing blocks|guide to appealing blocks]], then add the following text to the bottom of your talk page: <!-- Copy the text as it appears on your page, not as it appears in this edit area. --><code><nowiki>{{unblock|reason=Your reason here ~~~~}}</nowiki></code>. &nbsp;[[User:Ponyo|<span style="color: Navy;">'''Ponyo'''</span>]]<sup>[[User talk:Ponyo|<span style="color: Navy;">''bons mots''</span>]]</sup> 18:18, 25 October 2024 (UTC)</div></div><!-- Template:uw-sockblock -->

{{unblock reviewed|decline=Insufficient. ~~~~|reason=Your reason here [[User:Rathoremohanrathore|Rathoremohanrathore]] ([[User talk:Rathoremohanrathore#top|talk]]) 12:12, 30 October 2024 (UTC)}}
`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Skip {{unblock reviewed}}', () => {
		const wikitext =
`{{unblock reviewed |1=Your reason here [[User:Rathoremohanrathore|Rathoremohanrathore]] ([[User talk:Rathoremohanrathore#top|talk]]) 12:06, 30 October 2024 (UTC) |decline = One open unblock request at a time, please. {{confirmed}} sockpuppetry to {{np|Lalmohanlal}}. You are now considered [[WP:CBAN|banned by the community]] under [[WP:3X]] due to your chronic [[WP:EVADE|block evasion]]. [[User:Yamla|Yamla]] ([[User talk:Yamla|talk]]) 12:10, 30 October 2024 (UTC)}}

{{unblock|reason=Your reason here [[User:Rathoremohanrathore|Rathoremohanrathore]] ([[User talk:Rathoremohanrathore#top|talk]]) 12:12, 30 October 2024 (UTC)}}
`;
		const acceptDeclineReason = `Insufficient. ~~~~`;
		const acceptOrDecline = `decline`;
		const expected =
`{{unblock reviewed |1=Your reason here [[User:Rathoremohanrathore|Rathoremohanrathore]] ([[User talk:Rathoremohanrathore#top|talk]]) 12:06, 30 October 2024 (UTC) |decline = One open unblock request at a time, please. {{confirmed}} sockpuppetry to {{np|Lalmohanlal}}. You are now considered [[WP:CBAN|banned by the community]] under [[WP:3X]] due to your chronic [[WP:EVADE|block evasion]]. [[User:Yamla|Yamla]] ([[User talk:Yamla|talk]]) 12:10, 30 October 2024 (UTC)}}

{{unblock reviewed|decline=Insufficient. ~~~~|reason=Your reason here [[User:Rathoremohanrathore|Rathoremohanrathore]] ([[User talk:Rathoremohanrathore#top|talk]]) 12:12, 30 October 2024 (UTC)}}
`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Handle {{Unblock}} with no parameters', () => {
		const wikitext =
`{{unblock}} why
`;
		const acceptDeclineReason = `Insufficient. ~~~~`;
		const acceptOrDecline = `decline`;
		const expected =
`{{unblock reviewed|decline=Insufficient. ~~~~}} why
`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Handle {{Unblock-spamun}} without changing it to {{Unblock}}, and without erasing its NewUsername parameter', () => {
		const wikitext =
`{{unblock-spamun|AlexWhisker|Test}}
`;
		const acceptDeclineReason = `I accept. ~~~~`;
		const acceptOrDecline = `accept`;
		const expected =
`{{unblock-spamun reviewed|accept=I accept. ~~~~|AlexWhisker|Test}}
`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Preserve a space after the spam-unblock username', () => {
		const wikitext = `{{unblock-spamun|Alex| Test}}`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = `{{unblock-spamun reviewed|decline=Insufficient. ~~~~|Alex| Test}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Preserve a newline and tab after the spam-unblock username', () => {
		const wikitext = `{{unblock-spamun|Alex|\r\n\tTest}}`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = `{{unblock-spamun reviewed|decline=Insufficient. ~~~~|Alex|\r\n\tTest}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Selects a spam-unblock request with different whitespace', () => {
		const wikitext = `{{unblock-spamun|Alex|Test}}\n{{unblock-spamun|Alex|\nTest}}`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = '{{unblock-spamun|Alex|Test}}\n{{unblock-spamun reviewed|decline=Insufficient. ~~~~|Alex|\nTest}}';
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 1, count: 2 } ) )
			.toBe( expected );
	} );

	test( 'Preserve explicitly numbered parameters in an unblock-un request', () => {
		const wikitext = `{{Unblock-un|1=AleahP|2=Test}}`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = `{{Unblock-un reviewed|decline=Insufficient. ~~~~|1=AleahP|2=Test}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Preserves a named username when reviewing, pausing and unpausing', () => {
		const wikitext = '{{Unblock-un|user = King Turold|reason=Please reconsider.}}';
		const position = { index: 0, count: 1 };
		expect( unblockReview.processAcceptOrDecline(
			wikitext, 'No.', DEFAULT_DECLINE_REASON, 'decline', position
		) ).toBe( '{{Unblock-un reviewed|decline=No. ~~~~|user = King Turold|reason=Please reconsider.}}' );
		expect( unblockReview.processWaitForUserResponse(
			wikitext, position
		) ).toBe( '{{Unblock-un|user = King Turold|reason=Please reconsider.|idletimestamp={{subst:CURRENTTIMESTAMP}}}}' );
		expect( unblockReview.processUnpause(
			'{{Unblock-un|user = King Turold|idletimestamp=20261119104225|reason=Please reconsider.}}',
			position
		) ).toBe( wikitext );
	} );

	test( 'Skip nowiki examples and preserve spaced named parameters', () => {
		const wikitext = `<nowiki>{{unblock-un|1=AleahP|reason=Test}}</nowiki>\n{{Unblock-un|1 = AleahP | reason = Test}}`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = `<nowiki>{{unblock-un|1=AleahP|reason=Test}}</nowiki>\n{{Unblock-un reviewed|decline=Insufficient. ~~~~|1 = AleahP | reason = Test}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Selects a username request across both template types', () => {
		const wikitext = `{{unblock-un|1=AleahP|reason=Test}}\n{{unblock-spamun|AleahP|Test}}`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = '{{unblock-un|1=AleahP|reason=Test}}\n{{unblock-spamun reviewed|decline=Insufficient. ~~~~|AleahP|Test}}';
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 1, count: 2 } ) )
			.toBe( expected );
	} );

	test( 'Preserve a decline reason containing a template parameter', () => {
		const wikitext = `{{unblock-un|1=AleahP|reason=Test}}`;
		const acceptDeclineReason = `{{subst:Decline reason|1=Example}}`;
		const acceptOrDecline = `decline`;
		const expected = `{{unblock-un reviewed|decline={{subst:Decline reason|1=Example}} ~~~~|1=AleahP|reason=Test}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Escape unbalanced template-closing braces in the reviewer reason by adding <nowiki/>', () => {
		const wikitext = `{{unblock|reason=I do not understand what instruction I am not following.}}`;
		const acceptDeclineReason = `Does it say to use {<nowiki/>{unblock'''-auto'''}} instead of {<nowiki/>{unblock}} (please note carefully the emphasis)?`;
		const expected = `{{unblock reviewed|decline=Does it say to use {<nowiki/>{unblock'''-auto'''}<nowiki/>} instead of {<nowiki/>{unblock}<nowiki/>} (please note carefully the emphasis)? ~~~~|reason=I do not understand what instruction I am not following.}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, `decline`, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Handle an unescaped equals sign (handle by making sure the parameter starts with 1= or 2=)', () => {
		const wikitext =
`{{unblock|1=I was blocked a few days ago for... <span style="font-family:'Courier New', monospace;">[[User:Test]]</span>}}`;
		const acceptDeclineReason = `Please use your other account.`;
		const acceptOrDecline = `decline`;
		const expected =
`{{unblock reviewed|decline=Please use your other account. ~~~~|1=I was blocked a few days ago for... <span style="font-family:'Courier New', monospace;">[[User:Test]]</span>}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Add {{subst:Decline reason here}} when declining with a blank reason', () => {
		const wikitext =
`{{unblock|1=I was blocked a few days ago for... <span style="font-family:'Courier New', monospace;">[[User:Test]]</span>}}`;
		const acceptDeclineReason = ``;
		const acceptOrDecline = `decline`;
		const expected =
`{{unblock reviewed|decline={{subst:Decline reason here}} ~~~~|1=I was blocked a few days ago for... <span style="font-family:'Courier New', monospace;">[[User:Test]]</span>}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( `Don't add {{subst:Decline reason here}} when accepting with a blank reason`, () => {
		const wikitext =
`{{unblock|1=I was blocked a few days ago for... <span style="font-family:'Courier New', monospace;">[[User:Test]]</span>}}`;
		const acceptDeclineReason = ``;
		const acceptOrDecline = `accept`;
		const expected =
`{{unblock reviewed|accept=~~~~|1=I was blocked a few days ago for... <span style="font-family:'Courier New', monospace;">[[User:Test]]</span>}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Preserve <tags> and piped links in the reviewed reason', () => {
		const wikitext = `{{unblock|reason=<small>The [[Wikipedia:Unblock wizard|unblock wizard]].</small>}}`;
		const expected = `{{unblock reviewed|decline=Insufficient. ~~~~|reason=<small>The [[Wikipedia:Unblock wizard|unblock wizard]].</small>}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, `Insufficient.`, DEFAULT_DECLINE_REASON, `decline`, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Preserve <tags> in the reviewed reason, and handle > and < characters by themselves', () => {
		const wikitext = `{{unblock|reason=<span title="1 > 0">Please <b>review</b> my appeal</span>}}`;
		const expected = `{{unblock reviewed|decline=Insufficient. ~~~~|reason=<span title="1 > 0">Please <b>review</b> my appeal</span>}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, `Insufficient.`, DEFAULT_DECLINE_REASON, `decline`, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( '<nowiki> in front of {{Unblock}}', () => {
		const wikitext =
`<nowiki>{{unblock|reason=Test1}}</nowiki>
{{unblock|reason=Test1}}`;
		const acceptDeclineReason = `Insufficient. ~~~~`;
		const acceptOrDecline = `decline`;
		const expected =
`<nowiki>{{unblock|reason=Test1}}</nowiki>
{{unblock reviewed|decline=Insufficient. ~~~~|reason=Test1}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( '<nowiki>: in front of {{Unblock}}', () => {
		const wikitext =
`<nowiki>:{{unblock|reason=Test1}}</nowiki>
{{unblock|reason=Test1}}`;
		const acceptDeclineReason = `Insufficient. ~~~~`;
		const acceptOrDecline = `decline`;
		const expected =
`<nowiki>:{{unblock|reason=Test1}}</nowiki>
{{unblock reviewed|decline=Insufficient. ~~~~|reason=Test1}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Preserve indentation inside multiline nowiki while reviewing a request', () => {
		const wikitext = `<nowiki>\n:{{unblock|reason=Test1}}</nowiki>\n:{{unblock|reason=Test1}}`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = `<nowiki>\n:{{unblock|reason=Test1}}</nowiki>\n{{unblock reviewed|decline=Insufficient. ~~~~|reason=Test1}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Preserve nowiki text within a real unblock reason', () => {
		const wikitext = `{{unblock|reason=<nowiki>Test1</nowiki>}}`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = `{{unblock reviewed|decline=Insufficient. ~~~~|reason=<nowiki>Test1</nowiki>}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Skip nowiki examples when the real request has no reason', () => {
		const wikitext = `<nowiki>:{{UNBLOCK}}</nowiki>\n{{Unblock}}`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = `<nowiki>:{{UNBLOCK}}</nowiki>\n{{Unblock reviewed|decline=Insufficient. ~~~~}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Selects among multiple real requests despite a nowiki example', () => {
		const wikitext = `<nowiki>:{{unblock|reason=Test1}}</nowiki>\n{{unblock|reason=Test1}}\n{{unblock|reason=Test1}}`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = '<nowiki>:{{unblock|reason=Test1}}</nowiki>\n{{unblock|reason=Test1}}\n{{unblock reviewed|decline=Insufficient. ~~~~|reason=Test1}}';
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 1, count: 2 } ) ).toBe( expected );
	} );

	test( `Handle reason starting with '''`, () => {
		const wikitext =
`{{unblock|1='''Hello, Wikipedia'''.
<br>
I was blocked a few days ago for... [[User:Test]]}}`;
		const acceptDeclineReason = `Please use your other account.`;
		const acceptOrDecline = `decline`;
		const expected =
`{{unblock reviewed|decline=Please use your other account. ~~~~|1='''Hello, Wikipedia'''.
<br>
I was blocked a few days ago for... [[User:Test]]}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Preserve emphasis and literal apostrophes inside the reason', () => {
		const wikitext = `{{unblock|reason=I can't ''edit'' and '''need''' help}}`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = `{{unblock reviewed|decline=Insufficient. ~~~~|reason=I can't ''edit'' and '''need''' help}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Accept with {{u|user}} link in reason', () => {
		const wikitext = `{{unblock|reason={{u|331dot}} I am requesting a reconsideration of this block.}}`;
		const acceptDeclineReason = `Looks good. ~~~~`;
		const acceptOrDecline = `accept`;
		const expected = '{{unblock reviewed|accept=Looks good. ~~~~|reason={{u|331dot}} I am requesting a reconsideration of this block.}}';
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Decline with {{u|user}} link in reason', () => {
		const wikitext = `{{unblock|reason={{u|331dot}} I am requesting a reconsideration of this block.}}`;
		const acceptDeclineReason = DEFAULT_DECLINE_REASON;
		const acceptOrDecline = `decline`;
		const expected = '{{unblock reviewed|decline={{subst:Decline reason here}} ~~~~|reason={{u|331dot}} I am requesting a reconsideration of this block.}}';
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Preserves the reason after a user link', () => {
		const wikitext = `{{unblock|reason={{u|331dot}} and more text.}}`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = `{{unblock reviewed|decline=Insufficient. ~~~~|reason={{u|331dot}} and more text.}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Declines a positional reason beginning with a user link', () => {
		const wikitext = `{{unblock|{{u|331dot}} Please reconsider.}}`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = `{{unblock reviewed|decline=Insufficient. ~~~~|{{u|331dot}} Please reconsider.}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Preserve a user template in the middle of an appeal reason', () => {
		const wikitext = `{{unblock|reason=Please {{u|331dot}} reconsider.}}`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = `{{unblock reviewed|decline=Insufficient. ~~~~|reason=Please {{u|331dot}} reconsider.}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Preserves an arbitrary nested template', () => {
		const wikitext = `{{unblock|reason={{other|331dot}} I am requesting reconsideration.}}`;
		const acceptDeclineReason = `Insufficient.`;
		const acceptOrDecline = `decline`;
		const expected = '{{unblock reviewed|decline=Insufficient. ~~~~|reason={{other|331dot}} I am requesting reconsideration.}}';
		expect( unblockReview.processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, { index: 0, count: 1 } ) ).toBe( expected );
	} );

	test( 'Does not count {{Unblock link}} helper templates as open requests', () => {
		const wikitext = `Appeal via [{{Unblock link|type=un|NEW NAME}} this] or [{{Unblock link}} that].\n{{unblock-un|1=NewName|reason=Bot in name.}}`;
		const expected = `Appeal via [{{Unblock link|type=un|NEW NAME}} this] or [{{Unblock link}} that].\n{{unblock-un reviewed|accept=Account renamed ~~~~|1=NewName|reason=Bot in name.}}`;
		expect( unblockReview.processAcceptOrDecline( wikitext, 'Account renamed', DEFAULT_DECLINE_REASON, 'accept', { index: 0, count: 1 } ) ).toBe( expected );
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
