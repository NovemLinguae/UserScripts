export class VoteCounterCounter {
	/** Count the votes in this constructor. Then use a couple public methods (below) to retrieve the vote counts in whatever format the user desires. */
	constructor( wikicode, votesToCount ) {
		/**
		 * Vote templates used on Wikimedia Commons (and some other wikis), mapped to the vote string they should be counted as. Keys are template names, lowercase, with spaces instead of underscores. A value of null means the template isn't a vote, and is ignored.
		 *
		 * Source: https://commons.wikimedia.org/wiki/Template:Polling_template/see_also
		 */
		this.commonsVoteTemplates = {
			// Support
			support: 'support',
			'strong support': 'support',
			'weak support': 'support',
			agree: 'agree',
			unsupport: null, // "I withdraw my support"
			withdraw: 'withdraw', // "I withdraw my nomination"

			// Oppose
			oppose: 'oppose',
			'strong oppose': 'oppose',
			'weak oppose': 'oppose',
			disagree: 'disagree',

			// Neutral
			neutral: 'neutral',
			abstain: 'neutral',
			'no proposal': null,
			info: null,
			comment: null,
			'warning sign': null,

			// Wait
			'vote wait': 'wait',
			'on hold': 'wait',
			question: null,
			request: null,

			// Keep
			keep: 'keep',
			vk: 'keep',
			'vote keep': 'keep',
			vsk: 'keep',
			'vote speedykeep': 'keep',
			'weak keep': 'keep',
			'strong keep': 'keep',
			'vote keep category': 'keep',

			// Move, merge, rename, etc.
			'vote move': 'move',
			'vote merge': 'merge',
			'vote rename category': 'rename',
			'vote redirect': 'redirect',
			'vote disambiguate category': 'disambiguate',

			// Restore
			restore: 'restore',

			// Delist
			delist: 'delist',
			delistandreplace: 'delist',

			// Delete. Don't add {{Delete}}. On Commons that is the template that tags a file for deletion, not a vote.
			vd: 'delete',
			'vote delete': 'delete',
			'vote speedy': 'delete',
			'weak delete': 'delete'
		};

		this.originalWikicode = wikicode;
		this.modifiedWikicode = wikicode;
		this.votesToCount = votesToCount;
		this.voteSum = 0;

		this.countVotes();

		if ( !this.votes ) {
			return;
		}

		// if yes or no votes are not present in wikitext, but are present in the votes array, they are likely false positives, delete them from the votes array
		const yesNoVotesForSurePresent = this.modifiedWikicode.match( /('''yes'''|'''no''')/gi );
		if ( !yesNoVotesForSurePresent ) {
			delete this.votes.yes;
			delete this.votes.no;
		}

		for ( const count of Object.entries( this.votes ) ) {
			this.voteSum += count[ 1 ];
		}

		this.voteString = '';
		for ( const key in this.votes ) {
			let humanReadable = key;
			humanReadable = humanReadable.replace( /\(\?<!.+\)/, '' ); // remove regex lookbehind
			humanReadable = this.capitalizeFirstLetter( humanReadable );
			this.voteString += this.votes[ key ] + ' ' + humanReadable + ', ';
		}
		this.voteString = this.voteString.slice( 0, -2 ); // trim extra comma at end

		this.voteString = this.htmlEscape( this.voteString );
	}

	getHeadingForJQuery() {
		const firstLine = this.originalWikicode.split( '\n' )[ 0 ];
		const htmlHeadingID = this.convertWikicodeHeadingToHTMLSectionID( firstLine );
		// Must use [id=""] instead of # here, because the ID may have characters not allowed in a normal ID. A normal ID can only have [a-zA-Z0-9_-], and some other restrictions.
		const jQuerySearchString = '[id="' + this.doubleQuoteEscape( htmlHeadingID ) + '"]';
		return jQuerySearchString;
	}

	getVotes() {
		return this.votes;
	}

	getVoteSum() {
		return this.voteSum;
	}

	/* HTML escaped */
	getVoteString() {
		return this.voteString;
	}

	countRegExMatches( matches ) {
		return ( matches || [] ).length;
	}

	capitalizeFirstLetter( str ) {
		return str.charAt( 0 ).toUpperCase() + str.slice( 1 );
	}

	countVotes() {
		// delete all strikethroughs
		this.modifiedWikicode = this.modifiedWikicode.replace( /<strike>[^<]*<\/strike>/gmi, '' );
		this.modifiedWikicode = this.modifiedWikicode.replace( /<s>[^<]*<\/s>/gmi, '' );
		this.modifiedWikicode = this.modifiedWikicode.replace( /{{S\|[^}]*}}/gmi, '' );
		this.modifiedWikicode = this.modifiedWikicode.replace( /{{Strike\|[^}]*}}/gmi, '' );
		this.modifiedWikicode = this.modifiedWikicode.replace( /{{Strikeout\|[^}]*}}/gmi, '' );
		this.modifiedWikicode = this.modifiedWikicode.replace( /{{Strikethrough\|[^}]*}}/gmi, '' );

		this.modifiedWikicode = this.convertVoteTemplatesToBold( this.modifiedWikicode );

		this.votes = {};
		for ( const voteToCount of this.votesToCount ) {
			const regex = new RegExp( "'''[^']{0,30}" + voteToCount + "(?!ing comment)[^']{0,30}'''", 'gmi' ); // limit to 30 chars to reduce false positives. sometimes you can have '''bold''' bunchOfRandomTextIncludingKeep '''bold''', and the in between gets detected as a keep vote
			const matches = this.modifiedWikicode.match( regex );
			const count = this.countRegExMatches( matches );
			if ( !count ) {
				continue;
			} // only log it if there's votes for it
			this.votes[ voteToCount ] = count;
		}
	}

	/** Convert vote templates such as {{vd}} and {{Vote keep}} to bold votes such as '''delete''' and '''keep''', so that they get counted the same way as bold votes. */
	convertVoteTemplatesToBold( wikicode ) {
		wikicode = wikicode.replace( /\{\{\s*([^{}|]+?)\s*(?:\|[^{}]*)?\}\}/g, ( match, templateName ) => {
			const normalizedName = templateName.replace( /_/g, ' ' ).replace( / {2,}/g, ' ' ).toLowerCase();
			// hasOwnProperty check prevents matching things like {{constructor}}
			const isVoteTemplate = Object.prototype.hasOwnProperty.call( this.commonsVoteTemplates, normalizedName );
			const vote = isVoteTemplate ? this.commonsVoteTemplates[ normalizedName ] : null;
			if ( !vote ) {
				return match;
			}
			return "'''" + vote + "'''";
		} );

		// Collapse a vote that is repeated back to back into one vote. For example, {{Vote delete}} {{Vote delete}} {{Vote delete}}, or {{vd}} '''Delete'''
		for ( const vote of new Set( Object.values( this.commonsVoteTemplates ) ) ) {
			if ( !vote ) {
				continue;
			}
			const regex = new RegExp( "'''" + vote + "'''(?:\\s*'''" + vote + "''')+", 'gi' );
			wikicode = wikicode.replace( regex, "'''" + vote + "'''" );
		}

		return wikicode;
	}

	convertWikicodeHeadingToHTMLSectionID( lineOfWikicode ) {
		// remove == == from headings
		lineOfWikicode = lineOfWikicode.replace( /^=+\s*/, '' );
		lineOfWikicode = lineOfWikicode.replace( /\s*=+\s*$/, '' );

		// handle piped wikilinks, e.g. [[User:abc|abc]]
		lineOfWikicode = lineOfWikicode.replace( /\[\[[^[|]+\|([^[|]+)\]\]/gi, '$1' );
		// remove wikilinks
		lineOfWikicode = lineOfWikicode.replace( /\[\[:?/g, '' );
		lineOfWikicode = lineOfWikicode.replace( /\]\]/g, '' );
		// remove bold and italic
		lineOfWikicode = lineOfWikicode.replace( /'{2,5}/g, '' );
		// remove HTML tags
		lineOfWikicode = lineOfWikicode.replace( /<(?:[^>"']|"[^"]*"|'[^']*')+>/g, '' );
		// remove {{anchor}} templates, which render as an invisible <span>
		lineOfWikicode = lineOfWikicode.replace( /\{\{anchor\|[^}]*\}\}/gi, '' );
		lineOfWikicode = lineOfWikicode.trim();
		// handle {{t}} and {{tlx}}
		lineOfWikicode = lineOfWikicode.replace( /\{\{t\|/gi, '{{' );
		lineOfWikicode = lineOfWikicode.replace( /\{\{tlx\|/gi, '{{' );
		// handle {{u}}
		lineOfWikicode = lineOfWikicode.replace( /\{\{u\|([^}]+)\}\}/gi, '$1' );
		// convert multiple spaces to one space
		lineOfWikicode = lineOfWikicode.replace( / {2,}/gi, ' ' );

		// convert spaces to _
		lineOfWikicode = lineOfWikicode.replace( / /g, '_' );

		return lineOfWikicode;
	}

	jQueryEscape( str ) {
		return str.replace( /(:|\.|\[|\]|,|=|@)/g, '\\$1' );
	}

	/** Escape text that goes inside a double quoted string in a CSS selector. Backslashes need to be escaped too, or else a heading containing \" would end the string early, and jQuery would throw a syntax error. */
	doubleQuoteEscape( str ) {
		return str.replace( /["\\]/g, '\\$&' );
	}

	htmlEscape( unsafe ) {
		return unsafe
			.replace( /&/g, '&amp;' )
			.replace( /</g, '&lt;' )
			.replace( />/g, '&gt;' )
			.replace( /"/g, '&quot;' )
			.replace( /'/g, '&#039;' );
	}
}
