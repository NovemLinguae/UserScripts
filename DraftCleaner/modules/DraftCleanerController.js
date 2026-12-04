import { DraftCleanerTasks } from './DraftCleanerTasks.js';
import { DraftCleanerUtils, SyntaxHighlightProtectionError } from './DraftCleanerUtils.js';

export class DraftCleanerController {
	execute() {
		// don't run when not viewing articles
		const action = mw.config.get( 'wgAction' );
		const isNotViewing = action != 'view';
		if ( isNotViewing ) {
			return;
		}

		// don't run when viewing diffs
		const isDiff = mw.config.get( 'wgDiffNewId' );
		if ( isDiff ) {
			return;
		}

		// Don't run in virtual namespaces
		const isVirtualNamespace = mw.config.get( 'wgNamespaceNumber' ) < 0;
		if ( isVirtualNamespace ) {
			return;
		}

		// Don't run if we can't edit the page due to page protection + insufficient user rights.
		const isProtected = mw.config.get( 'wgIsProbablyEditable' ) === false;
		if ( isProtected ) {
			return;
		}

		let menuID = 'p-navigation';
		if ( window.draftCleanerPutInToolsMenu ) {
			menuID = 'p-tb';
		} else if ( window.draftCleanerPutInMoreMenu ) {
			menuID = 'p-cactions';
		}

		const titleWithNamespaceAndUnderscores = this.getArticleName();
		const namespaceNumber = mw.config.get( 'wgNamespaceNumber' );
		let running = false;

		// Add DraftCleaner to the toolbar
		mw.util.addPortletLink( menuID, '#', 'Run DraftCleaner', 'DraftCleanerLink' );

		$( '#DraftCleanerLink' ).on( 'click', async () => {
			// prevent running the script while script is already in progress
			if ( running ) {
				return;
			}
			running = true;
			await this.runDraftCleaner( titleWithNamespaceAndUnderscores, namespaceNumber );
		} );
	}

	async runDraftCleaner( titleWithNamespaceAndUnderscores, namespaceNumber ) {
		mw.notify( 'DraftCleaner: Parsing page content...' );

		// get page wikicode
		const titleWithNamespaceAndSpaces = titleWithNamespaceAndUnderscores.replace( /_/g, ' ' );
		const originalWikicode = await this.getWikicode( titleWithNamespaceAndUnderscores );
		let wikicode = originalWikicode;

		try {
			wikicode = this.cleanDraft( wikicode, namespaceNumber, titleWithNamespaceAndSpaces );
		} catch ( error ) {
			if ( !( error instanceof SyntaxHighlightProtectionError ) ) {
				throw error;
			}
			mw.notify( `DraftCleaner stopped: ${ error.message }`, { type: 'error' } );
			return;
		}

		const needsChanges = wikicode != originalWikicode;
		if ( needsChanges ) {
			const summary = 'clean up ([[User:Novem Linguae/Scripts/DraftCleaner.js|DraftCleaner]])';
			await this.goToShowChangesScreen( titleWithNamespaceAndUnderscores, wikicode, summary );
		} else {
			mw.notify( 'No changes needed!' );
		}
	}

	cleanDraft( wikicode, namespaceNumber, titleWithNamespaceAndSpaces ) {
		const utils = new DraftCleanerUtils();
		const masked = utils.maskSyntaxHighlightBlocks( wikicode );
		wikicode = masked.wikicode;
		const tasks = new DraftCleanerTasks();
		// run before other stuff
		wikicode = tasks.deleteSomeHTMLTags( wikicode );
		wikicode = tasks.deleteNonAFCDraftTags( wikicode );
		wikicode = tasks.deleteAFCDraftTagsIfMainspace( wikicode, mw.config.get( 'wgNamespaceNumber' ) );

		wikicode = tasks.fixWikilinksContainingURL( wikicode );
		wikicode = tasks.fixExternalLinksToWikipediaArticles( wikicode );
		wikicode = tasks.convertForeignWikipediaLinksToIll( wikicode );
		wikicode = tasks.deleteWeirdUnicodeCharacters( wikicode );
		wikicode = tasks.trimEveryLine( wikicode );
		wikicode = tasks.convertH1ToH2( wikicode );
		wikicode = tasks.convertVeryLongHeadingToParagraph( wikicode );
		wikicode = tasks.deleteHeadingsWithTitle( wikicode, titleWithNamespaceAndSpaces );
		wikicode = tasks.unlinkWikilinksToThisTitle( wikicode, titleWithNamespaceAndSpaces );
		wikicode = tasks.capitalizeCOVID19( wikicode );
		wikicode = tasks.removeBoldFromHeadings( wikicode );
		wikicode = tasks.convertReferenceToReferences( wikicode );
		wikicode = tasks.deleteMultipleReferenceTags( wikicode );
		wikicode = tasks.addReferencesSectionIfMissing( wikicode );
		wikicode = tasks.fixEmptyReferencesSection( wikicode );
		wikicode = tasks.deleteWhitespaceAtEndOfLines( wikicode );
		wikicode = tasks.convertSmartQuotesToRegularQuotes( wikicode );
		// wikicode = tasks.fixWordEmphasizedWithSingleQuotes(wikicode); // most of these appear in citations as names of newspaper articles, arguably should keep these single quotes
		wikicode = tasks.convertDoubleSpacesToSingleSpaces( wikicode );
		wikicode = tasks.deleteBlankHeadings( wikicode );
		wikicode = tasks.changeYearRangeDashToNDash( wikicode );
		wikicode = tasks.disableCategoriesInDraftspace( wikicode, namespaceNumber );
		// wikicode = tasks.deleteBRTagsOutsideInfoboxes(wikicode, namespaceNumber); // edge case in image captions, and probably other places
		// wikicode = tasks.rightAlignImages(wikicode); // commenting out, too many false positives in featured articles
		wikicode = tasks.correctCapitalizationOfEndMatterHeaders( wikicode );
		wikicode = tasks.ifNoLeadSectionDeleteFirstHeading( wikicode );
		wikicode = tasks.deleteCopyPastedEditAndEditSource( wikicode );
		wikicode = tasks.replaceUnicodeBulletsWithAsterisks( wikicode );
		wikicode = tasks.deleteEmptySections( wikicode );
		wikicode = tasks.fixHeadingsInAllCaps( wikicode );
		wikicode = tasks.deleteDuplicateReferencesSection( wikicode );
		wikicode = tasks.deleteBlankLinesBetweenBullets( wikicode );
		wikicode = tasks.removeUnderscoresFromWikilinks( wikicode );
		wikicode = tasks.fixPipedWikilinksWithIdenticalParameters( wikicode );
		wikicode = tasks.removeBorderFromImagesInInfoboxes( wikicode );
		wikicode = tasks.removeExtraAFCSubmissionTemplates( wikicode );
		wikicode = tasks.moveAFCSubmissionTemplatesToTop( wikicode );

		/* eslint-disable indent */
		// all ==sections== should start with a capital letter
		// after swap, if citation has no spaces on either side, and is not touching two other citations, add a space on the right
		// strip [[File: from infobox's image field
			// example 1: | image               = [[File:SAMIR 1626.png|thumb|Samir Mohanty]]
			// example 2: | image               = [[File:SAMIR 1626.png]]
		// trim whitespace inside refs, e.g. <ref> abc </ref>
		// replace unreliable sources with {{cn}}.
			// if adjacent to other sources, just delete
			// if ref is used multiple times, account for that
		// duplicate citation fixer
		// move refs that are below {{Reflist}}, to above {{Reflist}}
		// move refs out of headings
		// delete AFC submission templates located mid-article, they end up self-hiding then appear as inexplicable whitespace. example: {{AfC submission|t||ts=20211212134609|u=Doezdemir|ns=118|demo=}}<!-- Important, do not remove this line before article has been created. -->
		// fix redundant wikilinks, e.g. [[Spotify|Spotify]]
		// change youtu.be to youtube.com, to avoid the blacklist. test: https://youtu.be/bnWHeRNIPiA
		// delete ©®™
		// convert all <references /> to {{Reflist}}. <references /> doesn't use two column format and looks weird with a large # of references
		// remove px from images, should use default
		/* eslint-enable indent */

		// convert refs toward the end. we want deleteSomeHTMLTags() to run first, to get rid of <nowiki> tags around URLs
		wikicode = tasks.bareURLToRef( wikicode );
		wikicode = tasks.refShortLinkToLongLink( wikicode );
		wikicode = tasks.inlineExternalLinksToRefs( wikicode );
		wikicode = tasks.moveRefsOutsideOfItalics( wikicode );
		wikicode = tasks.deleteSpacesInFrontOfRefs( wikicode );
		wikicode = tasks.deleteNewLinesBetweenRefs( wikicode );
		wikicode = tasks.swapRefPeriodWithPeriodRef( wikicode );
		wikicode = tasks.swapRefCommaWithCommaRef( wikicode );

		// stuff we want to run at the end
		wikicode = tasks.fixDoublePeriod( wikicode ); // need test cases. I've seen this one not work.
		wikicode = tasks.boldArticleTitle( wikicode, titleWithNamespaceAndSpaces );
		wikicode = tasks.trimEmptyLines( wikicode );
		wikicode = tasks.deleteMoreThanTwoEntersInARow( wikicode );
		return utils.unmaskSyntaxHighlightBlocks( wikicode, masked.protectedBlocks );
	}

	async getWikicode( title ) {
		if ( !mw.config.get( 'wgCurRevisionId' ) ) {
			return '';
		} // if page is deleted, return blank
		const api = new mw.Api();
		const response = await api.get( {
			action: 'parse',
			page: title,
			prop: 'wikitext',
			formatversion: '2',
			format: 'json'
		} );
		return response.parse.wikitext;
	}

	async isWatched( title ) {
		const api = new mw.Api();
		const response = await api.get( {
			action: 'query',
			titles: title,
			prop: 'info',
			inprop: 'watched',
			formatversion: '2',
			format: 'json'
		} );
		return response.query.pages[ 0 ].watched === true;
	}

	async goToShowChangesScreen( titleWithNamespaceAndUnderscores, wikicode, editSummary ) {
		const titleEncoded = encodeURIComponent( titleWithNamespaceAndUnderscores );
		const wgServer = mw.config.get( 'wgServer' );
		const wgScriptPath = mw.config.get( 'wgScriptPath' );
		const baseURL = wgServer + wgScriptPath + '/';
		// The edit form unwatches the page if wpWatchthis is missing, so preserve the current watch status.
		const isWatched = await this.isWatched( titleWithNamespaceAndUnderscores );
		// @copyright devside, CC BY-SA 4.0, https://stackoverflow.com/a/12464290/3480193
		const $form = $( `<form action="${ baseURL }index.php?title=${ titleEncoded }&action=submit" method="POST"/>` );
		if ( isWatched ) {
			$form.append( $( '<input type="hidden" name="wpWatchthis">' ).val( '1' ) );
		}
		$form
			.append( $( '<input type="hidden" name="wpTextbox1">' ).val( wikicode ) )
			.append( $( '<input type="hidden" name="wpSummary">' ).val( editSummary ) )
			.append( $( '<input type="hidden" name="mode">' ).val( 'preview' ) )
			.append( $( '<input type="hidden" name="wpDiff">' ).val( 'Show changes' ) )
			.append( $( '<input type="hidden" name="wpUltimateParam">' ).val( '1' ) )
			.appendTo( $( document.body ) ) // it has to be added somewhere into the <body>
			.trigger( 'submit' );
	}

	/** returns the pagename, including the namespace name, but with spaces replaced by underscores */
	getArticleName() {
		return mw.config.get( 'wgPageName' );
	}
}
