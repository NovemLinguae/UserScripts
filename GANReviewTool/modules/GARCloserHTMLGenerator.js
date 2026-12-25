import html from '../html/GARCloser.html';
import missingHeadingHTML from '../html/GARCloserMissingHeading.html';
import missingLinkHTML from '../html/GARCloserMissingLink.html';
import css from '../css/GARCloser.css';

export class GARCloserHTMLGenerator {
	getHTML() {
		return html;
	}

	/**
	 * Shown instead of the form when the article's talk page doesn't have {{GAR/link}}. The {{GAR/link}} wikicode and the talk page link are empty, and need to be filled in by the caller.
	 */
	getMissingLinkHTML() {
		return missingLinkHTML;
	}

	/**
	 * Shown instead of the form when an individual reassessment doesn't have the ==GA Reassessment== heading
	 */
	getMissingHeadingHTML() {
		return missingHeadingHTML;
	}

	getCSS() {
		return css;
	}
}
