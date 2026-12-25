import html from '../html/GARCloser.html';
import missingLinkHTML from '../html/GARCloserMissingLink.html';
import css from '../css/GARCloser.css';

export class GARCloserHTMLGenerator {
	getHTML() {
		return html;
	}

	/**
	 * Shown instead of the form when the article's talk page doesn't have {{GAR/link}}. The talk page link is empty, and needs to be filled in by the caller.
	 */
	getMissingLinkHTML() {
		return missingLinkHTML;
	}

	getCSS() {
		return css;
	}
}
