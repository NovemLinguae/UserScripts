import html from '../html/GANReview.html';
import css from '../css/GANReview.css';

/**
 * A heading on a WP:GA subpage, to be shown as an option in the topic combo box.
 *
 * @typedef {Object} TopicOption
 * @property {string} topic The WP:GA subpage's name. Example: "Music"
 * @property {string} heading The heading's wikicode, without spaces next to the equals signs. Example: "=====Religious figures: A{{endash}}L====="
 * @property {boolean} disabled True if the heading doesn't have its own list of articles, so it can't be chosen
 */

export class GANReviewHTMLGenerator {
	getHTML() {
		return html;
	}

	getCSS() {
		return css;
	}

	/**
	 * @copyright bjornd, CC BY-SA 4.0, https://stackoverflow.com/a/6234804/3480193
	 */
	escapeHtml( unsafe ) {
		return unsafe
			.replace( /&/g, '&amp;' )
			.replace( /</g, '&lt;' )
			.replace( />/g, '&gt;' )
			.replace( /"/g, '&quot;' )
			.replace( /'/g, '&#039;' );
	}

	getDefaultDisplayText( gaTitle ) {
		const endsWithParentheticalDisambiguator = gaTitle.match( /^.+ \(.+\)$/ );
		if ( !endsWithParentheticalDisambiguator ) {
			return gaTitle;
		}

		const suffixesThatTriggerItalics = [
			'album',
			'book',
			'comic',
			'comics',
			'film series',
			'film',
			'magazine',
			'manga',
			'novel',
			'painting',
			'poem',
			'sculpture',
			'season 1',
			'season 10',
			'season 2',
			'season 3',
			'season 4',
			'season 5',
			'season 6',
			'season 7',
			'season 8',
			'season 9',
			'series 1',
			'series 10',
			'series 2',
			'series 3',
			'series 4',
			'series 5',
			'series 6',
			'series 7',
			'series 8',
			'series 9',
			'soundtrack'
		];
		const suffixesThatTriggerDoubleQuotes = [
			'song'
		];
		const suffixesThatTriggerDoubleQuotesAndItalics = [
			'30 Rock',
			'Family Guy',
			'Fringe',
			'Glee',
			'Lost',
			'Parks and Recreation',
			'South Park',
			'Star Trek: Enterprise',
			'Star Trek: The Next Generation',
			'The Office',
			'The Simpsons',
			'The Walking Dead',
			'The X-Files'
		];

		const firstHalf = gaTitle.match( /^(.+) \((.+)\)$/ )[ 1 ];
		const secondHalf = gaTitle.match( /^(.+) \((.+)\)$/ )[ 2 ];

		for ( const suffixToCheck of suffixesThatTriggerItalics ) {
			if ( gaTitle.endsWith( suffixToCheck + ')' ) ) {
				return `''${ firstHalf }'' (${ secondHalf })`;
			}
		}

		for ( const suffixToCheck of suffixesThatTriggerDoubleQuotes ) {
			if ( gaTitle.endsWith( suffixToCheck + ')' ) ) {
				return `"${ firstHalf }" (${ secondHalf })`;
			}
		}

		for ( const suffixToCheck of suffixesThatTriggerDoubleQuotesAndItalics ) {
			if ( gaTitle.endsWith( suffixToCheck + ')' ) ) {
				return `"${ firstHalf }" (''${ secondHalf }'')`;
			}
		}

		return gaTitle;
	}

	/**
	 * @param {Object<string, string>} wikicodeOfGASubPages Keys are page titles. Example: "Wikipedia:Good articles/Music"
	 * @return {TopicOption[]}
	 */
	getTopicOptions( wikicodeOfGASubPages ) {
		const options = [];
		for ( const title in wikicodeOfGASubPages ) {
			const topic = title.replace( /^Wikipedia:Good articles\//, '' );
			options.push( ...this.getTopicOptionsFromSubpage( wikicodeOfGASubPages[ title ], topic ) );
		}
		return options;
	}

	/**
	 * @param {string} wikicode
	 * @param {string} topic
	 * @return {TopicOption[]}
	 */
	getTopicOptionsFromSubpage( wikicode, topic ) {
		// delete some stuff that throws it off
		wikicode = wikicode.replace( /\s*\[\[File:[^\]]+\]\]\s*/gi, '' );
		wikicode = wikicode.replace( /\{\{(?!#invoke)[^}]+\}\}\s*\n/gi, '' );
		wikicode = wikicode.replace( /={2,}\s*Contents\s*={2,}\s*\n/gi, '' );
		wikicode = wikicode.replace( /<!--[^>]+>\s*\n/gi, '' );

		const options = [];
		// Search for `==Heading==\n`. The second capture group is `{{#invoke` if the heading has a list of articles. Blank lines between the heading and `{{#invoke` are allowed.
		const regex = /^(={2,}[^=\n]+={2,})\n(?=\s*(\{\{#invoke)?)/gim;
		let match;
		while ( ( match = regex.exec( wikicode ) ) ) {
			// turn === Heading === into ===Heading=== (delete spaces)
			const heading = match[ 1 ].replace( /\s+=/g, '=' ).replace( /=\s+/g, '=' );
			if ( !this.isNavigationHeading( heading ) ) {
				options.push( { topic, heading, disabled: !match[ 2 ] } );
			}
		}
		return options;
	}

	/**
	 * The ==GA== and ===Back=== navigation headings appear in every WP:GA subpage, and would just clutter the combo box.
	 *
	 * @param {string} heading
	 * @return {boolean}
	 */
	isNavigationHeading( heading ) {
		return /^=+(?:GA|Back)=+$/.test( heading );
	}

	/**
	 * Make a heading more readable by replacing {{endash}} with – and removing ''italics'' markup.
	 *
	 * @param {string} heading
	 * @return {string}
	 */
	getHeadingDisplayText( heading ) {
		return heading
			.replace( /\{\{\s*endash\s*\}\}/gi, '–' )
			.replace( /'{2,}/g, '' );
	}

	/**
	 * The heading's exact wikicode is kept in a data-heading attribute if it's different than the displayed text, because GANReviewController needs it to find the heading on the WP:GA subpage.
	 *
	 * @param {TopicOption[]} options
	 * @return {string}
	 */
	makeTopicOptionsHTML( options ) {
		return options.map( ( { topic, heading, disabled } ) => {
			const displayText = this.getHeadingDisplayText( heading );
			const disabledAttribute = disabled ? ' disabled' : '';
			const headingAttribute = displayText === heading ? '' : ` data-heading="${ this.escapeHtml( heading ) }"`;
			return `<option value="${ this.escapeHtml( topic ) }"${ disabledAttribute }${ headingAttribute }>${ this.escapeHtml( displayText ) }</option>`;
		} ).join( '\n' );
	}
}
