import { TemplateFinder } from './TemplateFinder.js';

/**
 * Code that is shared between GANReviewWikicodeGenerator and GARCloserWikicodeGenerator. If both wikicode generators need the same function, put it here instead of duplicating it.
 */
export class WikicodeUtils {
	/**
	 * @copyright coolaj86, CC BY-SA 4.0, https://stackoverflow.com/a/6969486/3480193
	 */
	regExEscape( string ) {
		return string.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' ); // $& means the whole matched string
	}

	removeTemplate( templateName, wikicode ) {
		const templateFinder = new TemplateFinder( wikicode );
		templateFinder.deleteTemplate( templateName );
		return templateFinder.getWikitext();
	}

	/**
	 * @param {string} wikicode
	 * @param {string|Array} templateNameRegExOrArrayCaseInsensitive
	 * @param {string} codeToInsert
	 */
	firstTemplateInsertCode( wikicode, templateNameRegExOrArrayCaseInsensitive, codeToInsert ) {
		const templateFinder = new TemplateFinder( wikicode );
		templateFinder.firstTemplateInsertCode( templateNameRegExOrArrayCaseInsensitive, codeToInsert );
		return templateFinder.getWikitext();
	}

	firstTemplateGetParameterValue( wikicode, templateNameRegExOrArrayCaseInsensitive, parameter ) {
		const templateFinder = new TemplateFinder( wikicode );
		return templateFinder.firstTemplateGetParameterValue( templateNameRegExOrArrayCaseInsensitive, parameter );
	}

	firstTemplateDeleteParameter( wikicode, templateNameRegExOrArrayCaseInsensitive, parameter ) {
		const templateFinder = new TemplateFinder( wikicode );
		templateFinder.firstTemplateDeleteParameter( templateNameRegExOrArrayCaseInsensitive, parameter );
		return templateFinder.getWikitext();
	}

	/**
	 * Determine next |action= number in {{Article history}} template. This is so we can insert an action.
	 */
	determineNextActionNumber( wikicode ) {
		let i = 1;
		while ( true ) {
			const regex = new RegExp( `\\|\\s*action${ i }\\s*=`, 'i' );
			const hasAction = wikicode.match( regex );
			if ( !hasAction ) {
				return i;
			}
			i++;
		}
	}

	/**
	 * @return {string} Wikicode for the wiki logs. Blank if there's no error.
	 */
	getLogErrorWikicode( error ) {
		if ( !error ) {
			return '';
		}
		// The error can quote text from a wiki page. Don't let it close the <syntaxhighlight> tag, or the rest of it would become live wikitext.
		const safeError = String( error ).replace( /<\/(?=syntaxhighlight)/gi, '< /' );
		return `<span style="color: red; font-weight: bold;">ERROR:</span> <syntaxhighlight inline>${ safeError }</syntaxhighlight>. `;
	}

	/**
	 * @param {number|undefined} revisionID
	 * @param {string} label Example: "Talk"
	 * @return {string} Wikicode for the wiki logs. Blank if there's no revision ID, which means that the edit wasn't made.
	 */
	getLogDiffWikicode( revisionID, label ) {
		return revisionID ? `[[Special:Diff/${ revisionID }|[${ label }]]]` : '';
	}
}
